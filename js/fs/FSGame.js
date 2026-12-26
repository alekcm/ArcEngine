// FSGame.js — the client of Forbidden Stars on ArcEngine.
//
// The server owns the game: the client sends the commands of the rules engine
// (FS_RULES.apply) and draws the state it gets back. The client decides
// nothing — it only shows the board, collects the clicks and turns them into
// commands.
//
// The interaction is a small state machine: `mode` says what the next click
// on the board means ('placeOrder', 'move', 'placeUnit', 'strike', 'retreat'),
// `pending` holds the data of the current action.

// The glyphs of the four order tokens: one look at the panel or at the board.
const FS_ORDER_ICONS = { advance: 'order.advance', deploy: 'order.deploy', strategize: 'order.strategize', dominate: 'order.dominate' };

// What the confirm button of a question about several dice says: the verb of the
// question («Потратить (1/2)») and what pressing it with NO die ticked means, for
// the question that lets the player stop at none.
const DICE_VERBS = {
    default: ['Выбрать', 'Не выбирать'],
    rerollDie: ['Перебросить', 'Не перебрасывать'],
    rerollStrikeDice: ['Перебросить', 'Не перебрасывать'],
    flipDie: ['Перевернуть', 'Не переворачивать'],
    spendDie: ['Потратить', 'Не тратить'],
    strikePayPick: ['Потратить', 'Не тратить'],
    loseDie: ['Потерять', 'Не терять'],
    foePayFork: ['Потратить', 'Принять эффект'],
    foeSpendOrPay: ['Потратить', 'Принять эффект'],
    destroyFoeUnlessPays: ['Потратить', 'Не платить'],
};

// The ways into the game on the lobby screen. The first one is the party
// itself; the others are test modes for a single person who plays both seats
// (and two pure viewers: the model tuner and the planet stage).
const FS_TEST_MODES = [
    { id: 'game', icon: 'ui.menu', title: 'Обычная игра', text: 'Сборка галактики с нуля и партия по сети: 2–4 игрока.' },
    { id: 'map', icon: 'ui.card', title: 'Готовая карта', text: 'Галактика уже собрана, 1 на 1: игра начинается с планирования. Вы играете за обоих.' },
    { id: 'battle', icon: 'icon.att', title: 'Тест боя', text: 'Наземный или космический бой: выберите свои отряды и карты в колоде.' },
    { id: 'models', icon: 'mark.ground', title: 'Настройка моделей', text: 'Поворот передней стороны и размер миниатюр: модели стоят друг против друга, как в бою.' },
    { id: 'planets', icon: 'mark.world', title: 'Все планеты', text: 'Каждая планета каталога крупным планом без партии: смотрите, как отрисованы миры.' },
    { id: 'icons', icon: 'ui.die', title: 'Иконки юнитов', text: 'Как стоят юниты на портретах: разворот, дистанция и рамка каждой миниатюры крупным планом — настройте и отправьте файл.' },
];

class FSGame {
    /** @param {{ location: Location3D, camera: CameraController }} app */
    constructor(app) {
        this.app = app;
        this.view = FSView.create(app);
        // Location3D may finish loading its sample terrain texture after this client starts.
        // Re-assert the game's space material once the base scene is ready.
        if (app.location.ready && typeof app.location.ready.then === 'function') app.location.ready.then(() => FSView.spaceGround(app));
        else FSView.spaceGround(app);
        this.state = null;
        this.view.onModelReady = () => {
            // The lobby tuner's stage loads the same models: a late OBJ arrival
            // rebuilds the stage too, not only the board of a running game.
            if (!this.state) {
                if (this.testMode === 'models' && !this.view.modelRefreshQueued) {
                    this.view.modelRefreshQueued = true;
                    setTimeout(() => { this.view.modelRefreshQueued = false; this.applyModelStage(); }, 0);
                }
                if (this.testMode === 'icons' && !this.view.iconRefreshQueued) {
                    this.view.iconRefreshQueued = true;
                    setTimeout(() => { this.view.iconRefreshQueued = false; this.applyModelStage(); }, 0);
                }
                return;
            }
            if (this.view.modelRefreshQueued) return;
            this.view.modelRefreshQueued = true;
            const redraw = () => {
                this.view.modelRefreshQueued = false;
                if (this.state) FSView.update(this.app, this.view, this.state);
            };
            if (typeof requestAnimationFrame === 'function') requestAnimationFrame(redraw);
            else setTimeout(redraw, 0);
        };
        this.net = null;
        this.mode = 'idle';
        /** @type {any} */
        this.pending = null;
        /** @type {any} */
        this.lastCard = null;
        this.damageTargets = [];
        // The hand of the battle at the bottom of the screen.
        /** @type {any[]} */
        this.hand = [];
        this.status = '';
        // The warning of the interface (a full area, for example) and the units
        // picked for the way back to the supply.
        /** @type {any} */ this.warn = '';
        // Марш в переполненную область ждёт подтверждения.
        /** @type {any} */ this.overflow = null;
        // The two-step choice of a requisition upgrade (Veterancy/Efficient):
        // the card picked in the first list whose pair is chosen in the second.
        this.requisitionKey = '';
        this.requisitionUpgrade = '';
        /** @type {any} */ this.deployOverflow = null;
        /** @type {string[]} */ this.trimPick = [];
        // The mouse-first play: the pieces picked on the board, the sector under
        // the pointer and the plaque that floats over the place of an action.
        /** @type {string[]} */
        this.selected = [];
        // Ships and ground troops march apart: the flow is chosen before the picking.
        /** @type {'ship' | 'ground' | null} */
        this.moveKind = null;
        /** @type {{system: string, pos: string | null} | null} */
        this.hover = null;
        this.hoverAt = 0;
        /** @type {any} */
        this.plaque = null;
        this.name = '';
        this.faction = '';
        // The army the player has just clicked, before the server's room list
        // confirms it. A stale list from another player's update still names the
        // old faction; without this the tile jumped back and the click looked
        // ignored until a reload.
        this.pendingFaction = '';
        // «Готов» in the lobby: the faction is locked until the start (or until
        // the player takes the readiness back). The server keeps the flag per seat.
        this.ready = false;
        // The public id of this seat: the room list is matched against it.
        this.publicId = '';
        this.lobby = { code: '', players: [], factions: [], started: false, host: '', start: { ok: false, msg: '' } };
        // The model tuner of the lobby: which faction/unit is being corrected.
        this.tuneSel = { faction: '', unit: '' };
        this.tuneNote = '';
        FSView.fetchTuning().then(() => this.applyModelStage());
        // The invite links reported by the server (one per LAN address); used
        // for the "for friends" link when this page was opened through localhost.
        this.invites = [];
        this.palette = null;
        // The three ways into the game: the ordinary party (the galaxy is built
        // together) and the two test modes — a ready map and a battlefield.
        this.testMode = 'game';
        this.battle = { kind: 'ground', units: {}, cards: [] };
        FSUI.mount();
        // The hand of the battle: a click on a card plays it.
        FSUI.onHandPlay = item => {
            if (!item || item.playable === false) return;
            const s = this.state;
            if (!s || !s.combat) return;
            this.net.cmd({ type: 'combat', action: 'playCard', index: item.index });
        };

        const params = new URLSearchParams(location.search);
        // The LAN server supplies its default code in the page, so a plain URL
        // can choose the right room-specific credential before the first hello.
        const meta = document.querySelector('meta[name="fs-default-room"]');
        const fallback = (meta && meta.getAttribute('content') || '').trim().toUpperCase();
        const defaultRoom = /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{4}$/.test(fallback) ? fallback : '';
        this.room = (params.get('room') || '').trim().toUpperCase() || defaultRoom;
        this.name = params.get('name') || Store.get('fs.name') || '';
        // An old unscoped id is usable only if it has the shape of a secret
        // issued by the hardened server. Older public ids like p1 are unsafe to
        // try in another room. A successful server match binds it to that room.
        const legacy = Store.get('fs.id') || '';
        this.id = (this.room && Store.get('fs.id.' + this.room))
            || (/^[A-Za-z0-9_-]{32}$/.test(legacy) ? legacy : '');

        this.setupCamera();
        this.bindPointer();
        this.bindSetupKeys();
        this.bindUndoKey();
        this.connect();
    }

    // Is this the game of the page? The sample game of the kit — with ?demo=1.
    static enabled() {
        try {
            return new URLSearchParams(location.search).get('demo') !== '1';
        } catch (e) {
            return true;
        }
    }

    /**
     * Компас на верхней плашке: где север карты, в градусах по часовой от «вверх».
     * Азимут камеры — куда она смотрит (по умолчанию −90° — на север); север
     * отстоит от взгляда на четверть оборота против часовой. Приводим к ±180°,
     * чтобы стрелка не делала лишний оборот.
     */
    compassAngle() {
        const cam = this.app && this.app.camera;
        if (!cam || typeof cam.azimuth !== 'number') return null;
        const deg = -cam.azimuth * 180 / Math.PI - 90;
        return ((deg % 360) + 540) % 360 - 180;
    }

    // --- the camera: the board from above -------------------------------------
    setupCamera() {
        const cam = this.app.camera;
        cam.azimuth = -Math.PI / 2;                       // north up
        cam.leftDragPan = true;                           // board drag is intuitive; a click still selects/acts
        cam.altWASD = true;                               // keep flying while Alt reveals the unit chips
        cam.pitch = FS_CAMERA_PITCH_DEG * Math.PI / 180;
        cam.zoom = FS_CAMERA_ZOOM;
        cam.zoomTarget = FS_CAMERA_ZOOM;
        cam.lookAt(this.app.location.width / 2, this.app.location.height / 2);
        // Азимут НЕ запираем: камеру крутят правой кнопкой (ЛКМ — панорама,
        // ПКМ — поворот), как в остальных 3D-сценах. Стороны света на карте
        // от этого не страдают: штормы и приказы подписаны словами
        // («сверху», «справа»), а не «север/юг», и поворот тайла при сборке
        // карты тоже привязан к самому тайлу, а не к экрану.
    }

    // --- the connection --------------------------------------------------------
    connect() {
        this.net = FSNet.connect({ room: this.room, name: this.name, id: this.id });
        this.net.on('joined', msg => {
            // The id is empty when the server turned this guest away (the party has
            // started) — keep the stored identity in that case.
            if (msg.id) {
                this.id = msg.id;
                const room = String(msg.room || '').trim().toUpperCase();
                const saved = room && Store.set('fs.id.' + room, msg.id);
                // Do not destroy an unbound legacy credential on refusal, on a
                // new seat in another room, or when storage is unavailable.
                if (saved && Store.get('fs.id') === msg.id) Store.remove('fs.id');
            }
            this.room = msg.room;
            if (msg.publicId) this.publicId = msg.publicId;
            this.lobby.started = !!msg.started;
            if (Array.isArray(msg.invites)) this.invites = msg.invites;
            if (!this.name) {
                this.name = 'Игрок ' + (msg.seat + 1);
                Store.set('fs.name', this.name);
            }
            this.lobby.factions = msg.factions || [];
            this.pendingFaction = '';
            this.lobby.code = msg.room;
            this.lobby.players = this.lobby.players || [];
            if (msg.palette) this.palette = msg.palette;
            // The room code in the link — the host sends this link to the friends.
            try {
                const url = new URL(location.href);
                url.searchParams.set('room', msg.room);
                history.replaceState(null, '', url.toString());
            } catch (e) { /* the link stays as it is */ }
            // The lobby is only shown while the game has not started.
            if (!this.state) this.showLobby();
        });
        this.net.on('room', msg => {
            this.lobby.code = msg.code;
            this.lobby.players = msg.players || [];
            this.lobby.host = msg.host || '';
            this.lobby.start = msg.start || { ok: false, msg: '' };
            this.lobby.rounds = Number(msg.rounds) || this.lobby.rounds || FS_RULES_CONFIG.ROUNDS;
            this.lobby.teams = !!msg.teams;
            this.lobby.party = msg.party === 'coalition' || msg.party === 'teams' ? msg.party : msg.teams ? 'teams' : 'ffa';
            this.lobby.map = msg.map === 2 ? 2 : 1;
            this.lobby.maxSeats = Number(msg.maxSeats) || 4;
            if (msg.bots) this.lobby.bots = msg.bots;
            // The server's record of this seat is the truth: after a page reload
            // the faction and the readiness come back from the list, and a
            // readiness dropped by the server (a changed faction) is reflected.
            const me = this.lobbyMe();
            if (me) {
                const serverFaction = me.faction || '';
                if (this.pendingFaction) {
                    // Our own click is newer than this snapshot. Keep showing it
                    // until the room list names it; do not roll back to the old
                    // army on an unrelated update from another seat.
                    if (serverFaction === this.pendingFaction) this.pendingFaction = '';
                } else if (serverFaction !== this.faction) {
                    this.faction = serverFaction;
                    this.resetBattle(this.battle.kind);
                }
                // A pending pick is not ready yet, whatever the stale snapshot says.
                this.ready = this.pendingFaction ? false : !!me.ready;
            }
            if (!this.state) this.showLobby();
        });
        this.net.on('state', msg => this.onState(msg.view));
        this.net.on('err', msg => {
            this.setupSubmitting = false;
            this.pendingFaction = '';
            this.status = msg.msg || 'Ошибка.';
            // The lobby shows the status line; re-render it so the message is visible.
            if (!this.state) this.showLobby();
            this.refresh();
        });
        this.net.on('close', () => {
            this.setupSubmitting = false;
            this.status = 'Связи с сервером нет. Запустите сервер игры: node tools/fs-server.mjs (или fs.bat)';
            this.refresh();
        });
        // The corner «Отменить ход»: one step back on the server, whoever moved last.
        FSUI.onUndo = () => {
            this.status = 'Последний ход отменён.';
            if (this.net) this.net.undo();
            this.refresh();
        };
    }

    // The link a friend can open in this LAN. Opened through localhost (fs.bat
    // opens it that way) localhost is useless for the friends, so the invite
    // link the server reported in 'joined' is used instead. The server already
    // sorted them: real adapters first, VirtualBox/WSL/Hyper-V and link-local
    // last — so invites[0] is the address a friend is most likely to reach.
    shareLink() {
        const host = location.hostname;
        const local = host === 'localhost' || host === '127.0.0.1' || host === '[::1]';
        // The server knows the addresses of this machine; the page itself only
        // knows the one it was opened through.
        if (this.invites.length && (local || !this.reachableHost(host))) return this.invites[0];
        return location.origin + '/?room=' + this.lobby.code;
    }

    // Is this page's own address usable by another machine? A link-local address
    // (169.254.x.x) means "no DHCP answered": the host reached himself, but a
    // friend cannot use it — the invite the server reported works better.
    reachableHost(host) {
        if (/^169\.254\./.test(host)) return false;
        if (host === '0.0.0.0' || host === '::1' || host === '[::1]') return false;
        if (/^127\./.test(host)) return false;
        return true;
    }

    // This seat in the room list (null until the server has answered the hello).
    lobbyMe() {
        const players = this.lobby.players || [];
        return (this.publicId && players.find(p => p.id === this.publicId)) || null;
    }

    showLobby() {
        if (!this.battle.cards.length) this.resetBattle(this.battle.kind);
        const isHost = !!this.publicId && this.lobby.host === this.publicId;
        // The host needs no «Готов»: a guest who became the host (the first
        // player dropped out) must not stay locked by his earlier readiness.
        const ready = this.ready && !isHost;
        const info = {
            code: this.lobby.code,
            name: this.name,
            faction: this.faction,
            palette: this.palette,
            me: this.publicId,
            host: this.lobby.host,
            isHost,
            ready,
            start: this.lobby.start || { ok: false, msg: '' },
            rounds: this.lobby.rounds || FS_RULES_CONFIG.ROUNDS,
            teams: !!this.lobby.teams,
            // ONE mode of the party: 'ffa', 'teams' (2×2) or 'coalition'; the map of the coalition.
            party: this.lobby.party || (this.lobby.teams ? 'teams' : 'ffa'),
            map: this.lobby.map === 2 ? 2 : 1,
            maxSeats: this.lobby.maxSeats || 4,
            bots: this.lobby.bots || null,
            players: this.lobby.players,
            factions: this.lobby.factions,
            link: this.shareLink(),
            modes: FS_TEST_MODES,
            mode: this.testMode,
            status: this.status,
            battle: this.battleInfo(),
            tuning: this.testMode === 'models' ? this.tuningInfo() : null,
            planets: this.testMode === 'planets' ? this.planetsInfo() : null,
            icons: this.testMode === 'icons' ? this.iconInfo() : null,
            onPlanet: id => this.focusPlanet(id),
            onMode: id => { this.testMode = id; this.applyModelStage(); this.showLobby(); },
            onBattle: patch => { this.onBattle(patch); },
            onStart: () => this.startTest(),
            // «Готов» / «Я ещё не готов»: the flag lives on the server; the list
            // that comes back re-renders the lobby.
            onReady: flag => {
                if (!this.net) return;
                if (flag && !this.faction) { this.status = 'Сначала выберите фракцию.'; this.showLobby(); return; }
                this.status = '';
                this.net.ready(!!flag);
            },
            // «Начать игру»: only the host has the button; the server checks again.
            onStartGame: () => {
                if (!this.net) return;
                this.status = '';
                this.net.start();
            },
            onKick: id => { if (this.net) this.net.kick(id); },
            // The length of the party: the host's choice goes to the server, the
            // room list that comes back shows it to everybody.
            onRounds: n => {
                if (!this.net) return;
                this.status = '';
                this.net.options({ rounds: n });
            },
            // «2×2» and «Коалиция»: the host chooses the mode of the party (one of three) and
            // the map of the coalition; each player picks his team.
            onParty: party => {
                if (!this.net) return;
                this.status = '';
                this.net.options({ mode: party });
            },
            onMap: map => {
                if (!this.net) return;
                this.status = '';
                this.net.options({ map });
            },
            onTeam: team => {
                if (!this.net) return;
                this.status = '';
                this.net.team(team);
            },
            // «Добавить бота» and the menu of a bot: the server owns the seat,
            // the room list that comes back shows the result.
            onAddBot: () => { if (this.net) { this.status = ''; this.net.addBot(); } },
            onBot: (id, patch) => { if (this.net) { this.status = ''; this.net.bot(id, patch); } },
            onPalette: pal => {
                this.palette = pal;
                if (this.net) this.net.palette(pal);
            },
        };
        FSUI.lobby(info, id => {
            if (id === this.faction) return;
            // Changing the army is always allowed before the start. The server
            // drops readiness itself when the faction changes; sending a separate
            // «not ready» first made two room snapshots race, and the older one
            // put the previous army back. One message, one snapshot.
            this.ready = false;
            this.pendingFaction = id;
            this.faction = id;
            this.status = '';
            // A new faction resets the paint to that faction's default shades.
            this.palette = null;
            if (this.net) this.net.palette(null);
            this.resetBattle(this.battle.kind);
            if (this.net) this.net.faction(id);
            this.showLobby();
        }, name => {
            if (!name || name === this.name) return;
            this.name = name;
            Store.set('fs.name', name);
            if (this.net) this.net.rename(name);
        });
        // A rebuilt panel starts its live preview from the shipped portrait;
        // re-grab the standing frame into the fresh image right away, so the
        // preview never silently falls back to «Было» after a rebuild.
        if (this.testMode === 'icons') this.captureIconPreview();
    }

    // --- the test modes -------------------------------------------------------
    // The ordinary party is started by the host once everybody is ready. The
    // two test modes are opened by one person who plays both seats: the ready
    // map (the game after the construction) and the battlefield.

    // --- the model tuner (lobby mode «models») --------------------------------
    //
    // The OBJ miniatures ship in arbitrary poses: the code turns a model so
    // that its +Z looks at the enemy — which side of a model that is, the data
    // never said. This tuner shows every unit of a faction twice, in two rows
    // facing each other like a battle, and lets the player turn and scale any
    // model by hand. The corrections layer: FSView.MODEL_TUNING in the repo <
    // js/fs/FSModelTuning.json (the dev server saves it locally) < the unsaved
    // draft of this browser.

    /** The faction the tuner corrects right now; the sentinel lines up all of them. */
    tuneFaction() {
        const factions = FS_CATALOG.factions.map(f => f.id);
        if (!this.tuneSel) this.tuneSel = { faction: '', unit: '' };
        if (this.tuneSel.faction !== '__all__' && !factions.includes(this.tuneSel.faction)) {
            this.tuneSel.faction = this.faction && factions.includes(this.faction) ? this.faction : factions[0];
            this.tuneSel.unit = '';
        }
        return this.tuneSel.faction;
    }

    /** The unit under the sliders; the all-factions lineup takes none. */
    tuneUnit() {
        const factionId = this.tuneFaction();
        if (factionId === '__all__') { this.tuneSel.unit = ''; return null; }
        const faction = FS_CATALOG.faction(factionId);
        const units = faction ? (faction.units || []) : [];
        if (!units.some(u => u.id === this.tuneSel.unit)) this.tuneSel.unit = units[0] ? units[0].id : '';
        return units.find(u => u.id === this.tuneSel.unit) || units[0] || null;
    }

    /** The payload of the lobby tuner panel. */
    tuningInfo() {
        const factionId = this.tuneFaction();
        const allFactions = factionId === '__all__';
        const def = this.tuneUnit();
        const key = def ? FSView.tuningKey(factionId, def.type, def.id) : '';
        const cur = def ? FSView.tuneFor(factionId, def.type, def.id) : { yaw: 0, scale: 1 };
        const layers = (typeof FSView.tuneLayers === 'function' && key) ? FSView.tuneLayers(key) : {};
        const source = layers.local ? 'черновик этого браузера' : layers.file ? 'файл FSModelTuning.json' : layers.code ? 'таблица в коде' : 'по умолчанию';
        const all = FSView.tuneAll();
        const entries = Object.keys(all).sort().map(k => {
            const [fId, kind] = k.split('/');
            const f = FS_CATALOG.faction(fId);
            let label = (f ? f.name : fId) + ' · ';
            if (kind && kind.startsWith('*')) label += kind === '*ship' ? 'общий корабль' : 'общий наземный';
            else if (f) {
                const u = (f.units || []).find(u => u.id === kind);
                label += u ? u.name : kind;
            } else label += kind;
            return { key: k, label, yaw: all[k].yaw || 0, scale: all[k].scale || 1,
                shared: !!(kind && kind.startsWith('*')) };
        });
        const write = (patch, announce) => {
            // Every drag tick writes the draft: localStorage IS the working
            // copy, the stage reads it live. «Сохранить в файл» bakes it.
            if (key) FSView.setTuneLocal(key, patch);
            if (announce) this.tuneNote = 'Сохранено в черновик браузера.';
            this.applyModelStage();
        };
        return {
            // The sentinel leads the list: the stage of every faction at once,
            // to weigh the height of the miniatures against each other.
            factions: [{ id: '__all__', name: 'Все фракции' }, ...FS_CATALOG.factions.map(f => ({ id: f.id, name: f.name }))],
            faction: factionId,
            allFactions,
            units: (!allFactions && factionId) ? (FS_CATALOG.faction(factionId).units || []).map(u => ({
                id: u.id, name: u.name, type: u.type,
                shared: !((FSView.FACTION_UNIT_MODELS[factionId] || {})[u.id]),
            })) : [],
            unit: def ? def.id : '',
            key,
            yaw: cur.yaw,
            scale: cur.scale,
            shared: !!(def && key && key.endsWith('*' + def.type)),
            source,
            note: this.tuneNote,
            entries,
            onFaction: id => { this.tuneSel.faction = id; this.tuneSel.unit = ''; this.applyModelStage(); this.showLobby(); },
            onUnit: id => { this.tuneSel.unit = id; this.showLobby(); },
            // Dragging a slider updates only the stage; releasing it refreshes
            // the panel (rebuilding a slider under the pointer swallows clicks).
            onPreview: patch => write(patch, false),
            onChange: patch => { write(patch, true); this.showLobby(); },
            onReset: k => { FSView.setTuneLocal(k || key, null); this.tuneNote = ''; this.applyModelStage(); this.showLobby(); },
            onExport: () => this.tuneExport(),
            onSaveFile: () => this.tuneSaveFile(),
        };
    }

    // --- the icon tuner (test mode «icons»): stance of the unit portraits ---

    iconFaction() {
        if (!this.iconSel) this.iconSel = { faction: '', unit: '' };
        const factions = FS_CATALOG.factions.map(f => f.id);
        if (!factions.includes(this.iconSel.faction)) {
            this.iconSel.faction = this.faction && factions.includes(this.faction) ? this.faction : factions[0];
            this.iconSel.unit = '';
        }
        return this.iconSel.faction;
    }

    /** The units that have a painted portrait — the tuner's roster. */
    iconUnits(factionId) {
        const faction = FS_CATALOG.faction(factionId);
        const painted = (typeof FS_UNIT_ICON_DATA !== 'undefined' && FS_UNIT_ICON_DATA) || null;
        return ((faction && faction.units) || []).filter(u => {
            const key = factionId + '/' + u.id;
            return painted ? !!painted[key] : !!((FSView.FACTION_UNIT_MODELS[factionId] || {})[u.id]);
        }).map(u => ({
            id: u.id, name: u.name, type: u.type, kl: u.kl,
            img: painted && painted[factionId + '/' + u.id] ? painted[factionId + '/' + u.id].img : '',
        }));
    }

    iconUnit() {
        const units = this.iconUnits(this.iconFaction());
        if (!units.some(u => u.id === this.iconSel.unit)) this.iconSel.unit = units[0] ? units[0].id : '';
        return units.find(u => u.id === this.iconSel.unit) || units[0] || null;
    }

    iconSelKey() {
        const def = this.iconUnit();
        return def ? this.iconFaction() + '/' + def.id : '';
    }

    /** One rebuild of the icon stage: the miniature under the draft stance. */
    applyIconStage() {
        if (!this.view || this.state || this.testMode !== 'icons') return;
        FSView.buildIconStage(this.app, this.view, this.iconSelKey());
        FSView.frameIconStage(this.view);
        this.ensureIconPreviewWatch();
        this.captureIconPreview();
        // A rebuilt stage (slider, unit switch, late model arrival) is a new
        // stance too: the standing final must follow it, not only free flight.
        this._iconFinalMaybeRefresh();
    }

    /** The tuner owns the camera (portrait elevations sit below the game's
     * pitch floor): free while the mode stands, restored on the way out. */
    iconCamFree(on) {
        const cam = this.app && this.app.camera;
        if (!cam) return;
        if (on) {
            if (typeof cam.setFree === 'function' && !cam.free) cam.setFree(true);
            // The portrait distance at stage scale solves to zooms far past
            // the game's wheel clamp; while the tuner stands, the clamp
            // goes with it (and is restored on the way out).
            if (cam.c && this._iconZoomMaxPrev === undefined) {
                this._iconZoomMaxPrev = cam.c.zoomMax;
                cam.c.zoomMax = Math.max(cam.c.zoomMax || 0, 24);
            }
        } else {
            this.captureIconCamera();
            if (typeof cam.setFree === 'function' && cam.free) cam.setFree(false);
            if (cam.c && this._iconZoomMaxPrev !== undefined) {
                cam.c.zoomMax = this._iconZoomMaxPrev;
                delete this._iconZoomMaxPrev;
            }
        }
    }

    /** Fold the free camera's current pose into the selected unit's draft
     * (FSView.captureIconCamera) — called before every draft write, unit
     * switch, export and final render, so no flown viewpoint is ever lost
     * and every unit keeps its own stored pose side by side. */
    captureIconCamera() {
        if (!this.iconSel || !this.view || !this.view.iconStage) return;
        const key = this.iconSelKey();
        if (key && FSView.captureIconCamera) FSView.captureIconCamera(this.view, key);
    }

    /** The honest final: the portrait painted on this machine by the browser
     * port of the generator (FSIconRender), shown in the panel. */
    renderFinalIcon() {
        const key = this.iconSelKey();
        const def = this.iconUnit();
        if (!key || !def || typeof FSIconRender === 'undefined' || !FSIconRender.renderFinalIcon) return;
        const slash = key.indexOf('/');
        const spec = FSView.FACTION_UNIT_MODELS[key.slice(0, slash)]
            && FSView.FACTION_UNIT_MODELS[key.slice(0, slash)][key.slice(slash + 1)];
        if (!spec) return;
        if (this._iconFinalBusy) return;
        this.captureIconCamera();
        const eff = FSView.iconTuneFor(key);
        this.iconNote = 'Считаю честную иконку на вашей машине…';
        const done = url => {
            this._iconFinalBusy = false;
            if (url) {
                this._iconFinalUrl = url; this._iconFinalKey = key; this._iconFinalSig = this._iconCamSigNow();
                this._iconFinalPose = { zoom: eff.zoom, tilt: eff.tilt, azim: eff.azim || 0, panX: eff.panX || 0, panY: eff.panY || 0 };
            }
            this.iconNote = url
                ? 'Финал отрисован на вашей машине — так иконка и будет выглядеть в игре.'
                : 'Не удалось отрисовать финал для этой модели.';
            // Patch the standing panel in place instead of rebuilding it: a
            // rebuild would tear down a slider drag in flight, reset the
            // live-preview image to the shipped portrait and steal focus —
            // any of which reads as «the final did not follow the camera».
            let patched = false;
            if (url && typeof document !== 'undefined' && document.querySelector) {
                try {
                    const imgEl = document.querySelector('.fs-icon-final');
                    if (imgEl && this.testMode === 'icons' && this.iconSelKey() === key) {
                        imgEl.src = url;
                        const infoEl = document.querySelector('.fs-icon-final-info');
                        if (infoEl) infoEl.textContent = this._iconFinalInfoText(key);
                        const noteEl = document.querySelector('.fs-tune-note');
                        if (noteEl) noteEl.textContent = this.iconNote;
                        patched = true;
                    }
                } catch (e) { patched = false; }
            }
            if (!patched) this.showLobby();
            // The camera kept flying while the painter worked: the pose on
            // screen is newer than this render — queue the next one.
            if (this._iconCamSigNow() !== this._iconFinalSig) this._iconFinalMaybeRefresh();
        };
        this._iconFinalBusy = true;
        try {
            const p = FSIconRender.renderFinalIcon(spec, {
                ship: def.type === 'ship',
                tier: eff.tier,
                yawAdd: (eff.baseYaw + eff.yaw + (eff.azim || 0)) * Math.PI / 180,
                framing: eff.framing,
                zoom: eff.zoom,
                tilt: eff.tilt,
                panY: eff.panY || 0,
                panX: eff.panX || 0,
            });
            if (p && typeof p.then === 'function') p.then(done, () => done(null));
            else done(p || null);
        } catch (e) { done(null); }
    }

    /** The live portrait crop: after the stage's next render, photograph the
     * canvas centre square into the panel's preview image. A courtesy only —
     * any failure leaves the previous frame standing. */
    /** The centre-square crop of the canvas into the panel's live preview. */
    _grabIconPreview() {
        try {
            const view = this.view;
            const canvas = view && view.app && view.app.location && view.app.location.view
                && view.app.location.view.world && view.app.location.view.world.canvas;
            if (canvas && canvas.width && canvas.height) {
                const img = /** @type {HTMLImageElement | null} */ ((typeof document !== 'undefined' && document.querySelector)
                    ? document.querySelector('.fs-icon-preview') : null);
                if (img) {
                    const side = Math.min(canvas.width, canvas.height);
                    const sx = Math.floor((canvas.width - side) / 2), sy = Math.floor((canvas.height - side) / 2);
                    const off = document.createElement('canvas');
                    off.width = 256; off.height = 256;
                    const ctx2d = off.getContext && off.getContext('2d');
                    if (ctx2d && typeof ctx2d.drawImage === 'function') {
                        ctx2d.drawImage(canvas, sx, sy, side, side, 0, 0, 256, 256);
                        img.src = off.toDataURL('image/png');
                    }
                }
            }
        } catch (e) { /* the preview is a courtesy, never a failure */ }
        this._noteIconCamSig();
    }

    captureIconPreview() {
        if (this._iconGrabPending) return;
        const grab = () => {
            this._iconGrabPending = false;
            this._grabIconPreview();
        };
        try {
            const scene = this.view && this.view.scene;
            this._iconGrabPending = true;
            if (scene && scene.onAfterRenderObservable && typeof scene.onAfterRenderObservable.addOnce === 'function') {
                scene.onAfterRenderObservable.addOnce(grab);
            } else if (typeof requestAnimationFrame === 'function') {
                requestAnimationFrame(() => requestAnimationFrame(grab));
            } else {
                this._iconGrabPending = false;
            }
        } catch (e) { this._iconGrabPending = false; }
    }

    /** The camera pose as a comparable string — the live preview follows
     * the flight whenever this changes while the tuner stands. */
    _iconCamSigNow() {
        const cam = this.app && this.app.camera;
        if (!cam) return '';
        const t = /** @type {any} */ (cam.target || {});
        return [cam.azimuth, cam.pitch, cam.zoomTarget || cam.zoom, t.x, t.y, t.h]
            .map(v => Math.round((Number(v) || 0) * 1000) / 1000).join('|');
    }

    _noteIconCamSig() {
        this._iconCamSig = this._iconCamSigNow();
        this._iconGrabAt = (typeof performance !== 'undefined' && performance.now)
            ? performance.now() : Date.now();
    }

    /** Per-frame watcher: the owner flies the free camera himself, so the
     * «Кадр иконки сейчас» preview must follow the flight and not only
     * rebuilds — re-grab the centre crop whenever the pose moved. */
    _watchIconPreview() {
        if (this.testMode !== 'icons' || !this.view || !this.view.iconStage) return;
        const sig = this._iconCamSigNow();
        if (!sig || sig === this._iconCamSig) return;
        const now = (typeof performance !== 'undefined' && performance.now)
            ? performance.now() : Date.now();
        if (now - (this._iconGrabAt || 0) < 100) return;
        this._grabIconPreview();
        this._iconCaptureSoon();
        this._iconFinalMaybeRefresh();
    }

    /** The flown pose lands in the draft continuously (throttled), not only
     * on writes and switches — a zoomed-out camera is in the stance from
     * the moment it moves, so the export and the final render read the
     * same pose the live preview is showing. */
    _iconCaptureSoon() {
        const now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
        if (now - (this._iconCaptureAt || 0) < 200) return;
        this._iconCaptureAt = now;
        this.captureIconCamera();
    }

    /** The final portrait goes stale the moment the camera moves (and a
     * never-rendered final is just the shipped portrait in disguise): when
     * the flight settles (no pose change for a beat), render it from the
     * pose on screen, so «Финал» and the live frame never disagree. */
    _iconFinalMaybeRefresh() {
        if (!this.iconSel) return;
        const key = this.iconSelKey();
        if (!key) return;
        if (this._iconCamSigNow() === this._iconFinalSig) return;
        if (typeof setTimeout !== 'function') return;
        if (this._iconFinalTimer) clearTimeout(this._iconFinalTimer);
        this._iconFinalTimer = setTimeout(() => {
            this._iconFinalTimer = null;
            if (this.testMode === 'icons' && this.iconSel && this.iconSelKey() === key) this.renderFinalIcon();
        }, 700);
    }

    /** What the standing final was rendered from — printed under the images
     * so a live/final disagreement is diagnosable at a glance: the exact
     * pose the painter saw, not a promise that it followed the camera. */
    _iconFinalInfoText(key) {
        const k = key || (this.iconSel ? this.iconSelKey() : '');
        const p = this._iconFinalPose;
        if (!p || this._iconFinalKey !== k) return 'Финал подхватит позу камеры, как только вы остановите полёт.';
        const num = (v, d) => {
            const s = Number(v).toFixed(d).replace(/\.?0+$/, '');
            return s === '-0' ? '0' : s;
        };
        let s = 'Финал с вашей камеры: дистанция ×' + num(p.zoom, 2)
            + ' · наклон ' + (p.tilt > 0 ? '+' : '') + num(p.tilt, 1) + '°'
            + ' · орбита ' + (p.azim > 0 ? '+' : '') + num(p.azim, 1) + '°';
        if (Math.abs(p.panY) > 0.004) s += ' · вверх/вниз ' + Math.round(p.panY * 100) + '%';
        if (Math.abs(p.panX) > 0.004) s += ' · сдвиг ↔ ' + Math.round(p.panX * 100) + '%';
        return s;
    }

    ensureIconPreviewWatch() {
        const scene = this.view && this.view.scene;
        if (!scene || !scene.onAfterRenderObservable
            || typeof scene.onAfterRenderObservable.add !== 'function') return;
        if (this._iconWatchScene === scene && this._iconWatchObs) return;
        this._iconWatchScene = scene;
        this._iconWatchObs = scene.onAfterRenderObservable.add(() => this._watchIconPreview());
    }

    /** The payload of the lobby icon-tuner panel. */
    iconInfo() {
        if (!this.iconSel) this.iconSel = { faction: '', unit: '' };
        const factionId = this.iconFaction();
        const def = this.iconUnit();
        const key = def ? factionId + '/' + def.id : '';
        const eff = key ? FSView.iconTuneFor(key) : { baseYaw: 0, baseFraming: 'auto', tier: 1, yaw: 0, framing: 'auto', zoom: 1, tilt: 0, panY: 0, panX: 0, azim: 0 };
        const draft = FSView.iconDraftAll();
        const entries = Object.keys(draft).sort().map(k => {
            const slash = k.indexOf('/');
            const fId = k.slice(0, slash), uid = k.slice(slash + 1);
            const f = FS_CATALOG.faction(fId);
            const u = f && (f.units || []).find(x => x.id === uid);
            const d = draft[k] || {};
            const vals = [
                d.yaw ? (d.yaw > 0 ? '+' : '') + d.yaw + '°' : '',
                d.framing && d.framing !== 'auto' ? d.framing : '',
                d.zoom && d.zoom !== 1 ? '×' + d.zoom : '',
                d.tilt ? 'наклон ' + (d.tilt > 0 ? '+' : '') + d.tilt + '°' : '',
                d.azim ? 'камера ' + (d.azim > 0 ? '+' : '') + d.azim + '°' : '',
                d.panX ? 'сдвиг ↔ ' + Math.round(d.panX * 100) + '%' : '',
                d.panY ? 'сдвиг ↕ ' + Math.round(d.panY * 100) + '%' : '',
            ].filter(Boolean).join(' · ');
            return { key: k, label: (f ? f.name : fId) + ' · ' + (u ? u.name : uid), vals };
        });
        const write = (patch, announce) => {
            this.captureIconCamera();
            if (key) FSView.setIconTuneLocal(key, patch);
            if (announce) this.iconNote = 'Черновик обновлён.';
            this.applyIconStage();
        };
        return {
            factions: FS_CATALOG.factions.map(f => ({ id: f.id, name: f.name })),
            faction: factionId,
            units: this.iconUnits(factionId),
            unit: def ? def.id : '',
            key,
            img: def ? def.img : '',
            shape: eff.shape || '',
            finalImg: (this._iconFinalKey === key ? (this._iconFinalUrl || '') : ''),
            finalInfo: this._iconFinalInfoText(key),
            eff: { yaw: eff.yaw, framing: eff.framing, zoom: eff.zoom, tilt: eff.tilt, panY: eff.panY || 0, panX: eff.panX || 0, azim: eff.azim || 0 },
            base: { yaw: eff.baseYaw, framing: eff.baseFraming },
            note: this.iconNote || '',
            jsonText: JSON.stringify(FSView.iconTuneExport(), null, 1),
            entries,
            onFaction: id => { this.captureIconCamera(); this.iconSel.faction = id; this.iconSel.unit = ''; this.applyIconStage(); this.showLobby(); },
            onUnit: id => { this.captureIconCamera(); this.iconSel.unit = id; this.applyIconStage(); this.showLobby(); },
            onPreview: patch => write(patch, false),
            onChange: patch => { write(patch, true); this.showLobby(); },
            onReset: k => { FSView.setIconTuneLocal(k || key, null); this.iconNote = ''; this.applyIconStage(); this.showLobby(); },
            onFinalIcon: () => this.renderFinalIcon(),
            onImportFile: f => this.iconImportFile(f),
            onExport: () => this.iconExport(),
        };
    }

    /** The export: the draft deltas as a downloadable JSON file (and the
     * clipboard, for the plain-HTTP page where downloads sulk). */
    iconExport() {
        this.captureIconCamera();
        const json = JSON.stringify(FSView.iconTuneExport(), null, 1);
        this.iconNote = 'Файл настроек скачан — пришлите его мне, и я пересниму портреты по нему.';
        try {
            const blob = new Blob([json], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = 'nastroiki-ikonok.json';
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => { try { URL.revokeObjectURL(url); } catch (e) { /* gone */ } }, 2000);
        } catch (e) { /* the clipboard below still carries it */ }
        if (typeof fsCopyText === 'function') fsCopyText(json).catch(() => {});
        else if (typeof navigator !== 'undefined' && navigator.clipboard) navigator.clipboard.writeText(json).catch(() => {});
        this.showLobby();
    }

    /** The way back in: a previously downloaded settings file merges into
     * the draft (its units replace their stored poses; the rest stays), so
     * tuning can continue in any browser from the same poses. */
    iconImportFile(file) {
        const fail = () => { this.iconNote = 'Не удалось прочитать файл настроек.'; this.showLobby(); };
        if (!file || typeof FileReader === 'undefined') { fail(); return; }
        const reader = new FileReader();
        reader.onload = () => {
            let count = 0;
            try {
                const data = JSON.parse(String(reader.result || ''));
                count = FSView.importIconTuning(data && data.units);
            } catch (e) { count = 0; }
            this.iconNote = count
                ? 'Загружено из файла настроек: ' + count + ' юнит(а). Можно продолжать с них.'
                : 'Не удалось прочитать файл настроек.';
            this.applyIconStage();
            this.showLobby();
        };
        reader.onerror = fail;
        try { reader.readAsText(file); } catch (e) { fail(); }
    }

    /** The stage reads the tuning layers live — a single rebuild is the preview. */
    applyModelStage() {
        if (!this.view || typeof FSView.buildModelStage !== 'function') return;
        if (this.state || (this.testMode !== 'models' && this.testMode !== 'planets' && this.testMode !== 'icons')) {
            this.captureIconCamera();
            FSView.clearModelStage(this.view);
            FSView.clearPlanetStage(this.view);
            FSView.clearIconStage(this.view);
            this.iconCamFree(false);
            return;
        }
        if (this.testMode === 'planets') {
            this.captureIconCamera();
            // buildPlanetStage clears the model tuner stage itself.
            FSView.buildPlanetStage(this.app, this.view);
            this.framePlanetStage();
            this.iconCamFree(false);
            return;
        }
        if (this.testMode === 'icons') {
            FSView.clearPlanetStage(this.view);
            this.iconCamFree(true);
            this.applyIconStage();
            return;
        }
        this.captureIconCamera();
        FSView.clearPlanetStage(this.view);
        FSView.clearIconStage(this.view);
        this.iconCamFree(false);
        FSView.buildModelStage(this.app, this.view, this.tuneFaction());
    }

    // The worlds of the catalogue with their places on the planet stage:
    // the lobby list names them, and a click flies the camera there.
    planetsInfo() {
        const stage = this.view && this.view.planetStage;
        if (stage) return stage;
        return FSView.allWorlds().map(w => ({
            id: w.id, tile: w.tile, name: w.name,
            type: FSView.worldType(w.name, w.world, w.tile),
            capacity: w.world.capacity, materiel: w.world.materiel,
            assets: (w.world.assets || []).slice(),
        }));
    }

    // The whole planet grid at the widest zoom: every world on the stage is
    // in view at once, and the list flies the camera to a single one.
    framePlanetStage() {
        const cam = this.app.camera;
        if (!cam || typeof cam.lookAt !== 'function') return;
        cam.lookAt(this.app.location.width / 2, this.app.location.height / 2);
        cam.zoomTarget = 0.5; cam.zoom = 0.5;
    }

    focusPlanet(id) {
        const p = ((this.view && this.view.planetStage) || []).find(w => w.id === id);
        if (!p || !this.app.camera || typeof this.app.camera.lookAt !== 'function') return;
        this.app.camera.lookAt(p.x, p.z);
        // Close enough to read the painting: the widest zoom the camera allows.
        this.app.camera.zoomTarget = 3; this.app.camera.zoom = 3;
    }

    /** The export: the whole merged tuning as the file's JSON, into the clipboard. */
    tuneExport() {
        const json = JSON.stringify(FSView.tuneAll(), null, 1);
        this.tuneNote = 'JSON скопирован в буфер обмена — вставьте его в js/fs/FSModelTuning.json и закоммитьте.';
        if (typeof fsCopyText === 'function') fsCopyText(json).catch(() => {});
        else if (navigator.clipboard) navigator.clipboard.writeText(json).catch(() => {});
        this.showLobby();
    }

    /** Save straight into the repo through the local dev server. */
    tuneSaveFile() {
        const json = JSON.stringify(FSView.tuneAll(), null, 1);
        fetch('js/fs/FSModelTuning.json', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: json,
        }).then(r => {
            if (!r.ok) throw new Error('HTTP ' + r.status);
            // The file is the new base: the browser draft of the same keys is spent.
            if (typeof Store !== 'undefined') Store.remove(FSView.TUNE_STORE);
            return FSView.fetchTuning();
        }).then(() => {
            this.tuneNote = 'Сохранено в js/fs/FSModelTuning.json — закоммитьте файл в репозиторий.';
        }).catch(() => {
            this.tuneNote = 'Сервер не принял файл (нужен локальный запуск): используйте «Скопировать JSON» и вставьте вручную.';
        }).finally(() => { this.applyModelStage(); this.showLobby(); });
    }

    battleFaction() {
        return FS_CATALOG.faction(this.faction) || FS_CATALOG.factions[0];
    }

    // The troops that may enter this kind of battle: the ground ones stand on a
    // world, the ships fight over the system.
    battleUnits(kind) {
        return this.battleFaction().units.filter(u => (u.type === 'ship') === (kind === 'space'));
    }

    battleCards() {
        return FS_CATALOG.baseCombatCards(this.battleFaction().id);
    }

    // A fresh choice: the first troops of the kind and the whole base deck.
    resetBattle(kind) {
        if (kind) this.battle.kind = kind === 'space' ? 'space' : 'ground';
        const units = this.battleUnits(this.battle.kind);
        this.battle.units = {};
        if (units[0]) this.battle.units[units[0].id] = 2;
        this.battle.cards = this.battleCards().map(c => c.name);
    }

    // What the lobby shows: the troops with their counts and the cards with
    // their icons, so the deck is chosen by reading, not by guessing.
    battleInfo() {
        const units = this.battleUnits(this.battle.kind).map(u => ({
            id: u.id, name: u.name, combat: u.combat,
            count: this.battle.units[u.id] || 0,
        }));
        const cards = this.battleCards().map(c => ({
            name: c.name, icons: c.icons, kl: c.kl,
            selected: this.battle.cards.includes(c.name),
        }));
        return {
            kind: this.battle.kind,
            units,
            total: units.reduce((n, u) => n + u.count, 0),
            cards,
            deck: cards.filter(c => c.selected).length * 2,
            foe: FS_CATALOG.factions.find(f => f.id !== this.battleFaction().id),
        };
    }

    onBattle(patch) {
        if (patch && patch.kind) this.resetBattle(patch.kind);
        if (patch && patch.toggleUnit) {
            const id = patch.toggleUnit;
            const total = Object.values(this.battle.units).reduce((n, v) => n + v, 0);
            const next = ((this.battle.units[id] || 0) + 1) % 4;
            if (this.battle.units[id]) delete this.battle.units[id];
            if (next && total + next <= 5) this.battle.units[id] = next;
        }
        if (patch && patch.toggleCard) {
            const name = patch.toggleCard;
            const i = this.battle.cards.indexOf(name);
            if (i >= 0) this.battle.cards.splice(i, 1);
            else this.battle.cards.push(name);
        }
        this.showLobby();
    }

    // The test party of the chosen mode: the server builds the board.
    startTest() {
        if (!this.net || !this.net.connected) { this.status = 'Нет связи с сервером.'; this.showLobby(); return; }
        if (this.testMode === 'map') {
            this.net.test({ mode: 'map' });
            return;
        }
        if (this.testMode === 'battle') {
            if (!this.battleInfo().total) { this.status = 'Выберите хотя бы один отряд.'; this.showLobby(); return; }
            this.net.test({
                mode: 'battle',
                battle: { kind: this.battle.kind, units: this.battle.units, cards: this.battle.cards },
            });
        }
    }

    // --- the state -------------------------------------------------------------
    onState(view) {
        // A state arriving ends the lobby: the tuner stage of the modes
        // «models» and «planets» must not stand behind a running board.
        this.captureIconCamera();
        FSView.clearModelStage(this.view);
        FSView.clearPlanetStage(this.view);
        FSView.clearIconStage(this.view);
        this.iconCamFree(false);
        const setupKey = view.setup ? [view.setup.stage, view.setup.turn, view.setup.currentSystem].join(':') : '';
        this.setupSubmitting = false;
        if (this.setupKey !== setupKey) {
            FSView.clearSetupPreview(this.view);
            FSView.clearGhost(this.view);
            this.mode = 'idle'; this.pending = null;
            FSView.clearHighlights(this.view);
            this.setupKey = setupKey;
        }
        this.state = view;
        // In a solo test the chair changes with every step of the combat or with
        // every order token: the action of the previous seat must not leak into
        // the next one.
        const seatOfView = Seat.of(view).me;
        if (this.lastSeat !== seatOfView) {
            if (this.lastSeat !== undefined) {
                this.mode = 'idle';
                this.pending = null;
                this.damageTargets = [];
                FSView.clearHighlights(this.view);
            }
            this.lastSeat = seatOfView;
        }
        // A test party is played by one person: the server sends the view of the
        // seat whose turn it is, and the interface says so.
        this.solo = !!view.solo;
        this.testMode = view.mode || this.testMode;
        FSUI.show('fsLobby', false);
        // The ghost storms of the pending move: where the storm may go now.
        this.updateStormGhosts();
        this.updateSetupStormSlots();
        FSView.update(this.app, this.view, view);
        // The camera never moves on its own between state refreshes — not on an
        // order, not on a purchase, not on a refund. It stays where the player left it.
        // A new round or a new phase — the pending action is dropped.
        if (this.lastPhase !== view.phase || this.lastRound !== view.round) {
            this.mode = 'idle';
            this.pending = null;
            this.damageTargets = [];
            this.lastPhase = view.phase;
            this.lastRound = view.round;
        }
        this.status = '';
        if (view.phase === 'setup' && view.setup && this.pending && view.setup.myTurn) {
            const initial = view.players[seatOfView].initialForces;
            const exhausted = (this.mode === 'setupUnit' && !(initial.units[this.pending.unit] > 0))
                || (this.mode === 'setupStructure' && !(initial.structures[this.pending.structure] > 0));
            if (exhausted) { this.mode = 'idle'; this.pending = null; FSView.clearHighlights(this.view); }
            if (this.mode === 'placeTile') {
                const inHand = (view.setup.hand || []).some(id => id === this.pending.handTile
                    && FS_RULES.tileFaces(id).some(face => face.id === this.pending.tile));
                if (!inHand) {
                    this.mode = 'idle'; this.pending = null;
                    FSView.clearSetupPreview(this.view); FSView.clearHighlights(this.view);
                } else if (this.pending.cell && !(view.setup.legalCells || []).some(c => c.row === this.pending.cell.row && c.col === this.pending.cell.col)) {
                    this.pending.cell = null; FSView.clearSetupPreview(this.view);
                }
            }
            if (this.mode === 'setupObjective') {
                const option = this.objectiveOption(view.setup.objectiveOptions, this.pending);
                if (!option) {
                    this.mode = 'idle'; this.pending = null;
                    FSView.clearHighlights(this.view); FSView.clearGhost(this.view);
                } else if (this.pending.pos && !option.areas.includes(this.pending.pos)) {
                    this.pending.pos = null; FSView.clearGhost(this.view);
                }
            }
            if (this.mode === 'setupStorm' && this.pending && this.pending.key) {
                const free = FS_RULES.setupStormEdges(view).some(e => e.key === this.pending.key);
                if (!free) { this.mode = 'idle'; this.pending = null; this.updateSetupStormSlots(); }
            }
        }
        if (view.phase === 'setup' && this.mode === 'placeTile') this.highlightSetupCells();
        else if (view.phase === 'setup' && this.mode.startsWith('setup')) this.highlightSetupTargets();
        // The picked pieces may have moved or died — the rings follow the survivors.
        this.selected = this.selected.filter(id => view.units.some(u => u.id === id));
        // A picked miniature remains picked while the player inspects the
        // board in idle; only a different action mode takes the selection away.
        if (this.mode === 'move') this.updateSelection();
        else if (this.mode === 'idle' && ((this.selected && this.selected.length)
            || (this.view && this.view.selectedUnitIds && this.view.selectedUnitIds.length))) this.updateSelection();
        else this.clearSelection();
        this.refresh();
    }

    // The side panel of the current situation.
    refresh() {
        const s = this.state;
        if (!s) {
            FSUI.set('fsStatus', this.status || 'Соединение с сервером…');
            return;
        }
        const me = Seat.of(s).me;
        // The camera belongs to the player — it never moves, not even for the battle.
        this.hand = [];
        // The question of the last effect is closed: the rings it lit go out.
        if (!s.pending && this.questionMarkersActive) {
            this.questionMarkersActive = false;
            FSView.showSelection(this.app, this.view, []);
            FSView.clearHighlights(this.view);
        }
        const ctx = { title: '', text: '', status: this.status || '', warn: this.warn || '', actions: [], mode: this.mode, setupCellSelected: false, panelClass: '',
            // Компас: на сколько градусов повёрнут север карты на экране. Угол
            // камеры считается от востока и растёт против часовой, а на экране
            // ноль — «вверх», поэтому север — это −azimuth − 90°.
            compass: this.compassAngle() };
        // A new order (or a new step of it) — the pending action is dropped.
        const orderKey = s.order ? OrderContext.of(s.order).kind + ':' + PhasePlan.of(s.order).name : '';
        if (this.orderKey !== orderKey) {
            this.orderKey = orderKey;
            this.mode = 'idle';
            this.pending = null;
            this.damageTargets = [];
            this.warn = '';
            this.overflow = null;
            this.deployOverflow = null;
            this.strikeTargets = null;
            this.reinforcePick = 0;
            this.reinforceStep = null;
            this.autoReinforced = null;
            FSView.clearHighlights(this.view);
        }
        if (this.mode !== 'move' && this.mode !== 'idle' && this.selected && this.selected.length) this.clearSelection();
        // Never leave the previous player's action rings on the table. An idle
        // board is an inspection mode, not a reason to keep old move/order
        // targets; a pending question or retreat draws its own rings below.
        if (!this.canActNow() || (this.mode === 'idle' && !s.pending && !this.retreatMarked)) {
            this.clearActionHighlights();
        }
        // A NEW question from the server is a new choice: the picks of the old
        // one do not carry over. A local refresh triggered by our own clicks
        // keeps the same question object, so the accumulated picks survive.
        if (Question.of(s).waiting && this.pendingQuestionRef !== Question.of(s).question) {
            this.pendingQuestionRef = Question.of(s).question;
            this.effectPick = [];
            this.effectDie = null;
        }
        if (s.pending) this.questionMarkersActive = true;
        // A new reinforcement step is a fresh count: the counter starts at 0.
        const turn0 = CombatTurn.of(s.combat);
        const reinforceKey = turn0 ? BattleField.of(s.combat).system + ':' + turn0.round + ':' + turn0.step : null;
        if (this.reinforceStep !== reinforceKey) {
            this.reinforceStep = reinforceKey;
            this.reinforcePick = 0;
            // A legacy save can still need the client fallback for an empty
            // reinforcement step. Re-entering that step after undo must be a
            // fresh attempt, not the remembered auto-pass from the future.
            this.autoReinforced = null;
        }
        // The server blocks this player's other commands until the excess is
        // removed, even if a later effect is already waiting for an answer.
        if (FS_RULES.trimQueue(s).blocked(me)) {
            this.panelTrim(s, ctx);
            ctx.mode = this.mode;
            this.refreshPlaque();
            FSUI.update(s, ctx);
            return;
        }
        if (s.orderTrimPending || s.eventTrimPending || s.quickResponseTrimPending
            || s.effectCombatTrimOwner !== undefined) {
            ctx.panelClass = 'is-trim';
            ctx.title = 'Сверх вместимости';
            ctx.text = this.trimWaitText(s);
            this.mode = 'idle';
            this.trimPick = [];
            ctx.mode = this.mode;
            this.refreshPlaque();
            FSUI.update(s, ctx);
            return;
        }
        // The question of the effect of a card: the player chooses.
        if (s.pending) {
            // Keep the combat HUD, but never expose the interrupted step's
            // actions or board-click mode while an effect needs an answer.
            this.mode = 'idle';
            if (s.combat) this.panelCombat(s, ctx, { summaryOnly: true });
            this.panelQuestion(s, ctx);
            if (s.combat) { ctx.battleHand = this.hand || []; if (!ctx.battle) ctx.battle = null; }
            this.updateQuestionMarkers();
            ctx.mode = this.mode;
            this.refreshPlaque();
            FSUI.update(s, ctx);
            return;
        }
        // The damage of an orbital strike: the defender picks the units.
        if (StrikeDamage.of(s).pending) {
            if (StrikeDamage.of(s).waiting(me)) this.panelStrikeDamage(s, ctx);
            else { ctx.title = 'Орбитальный удар'; ctx.text = 'Защитник распределяет урон.'; }
            ctx.mode = this.mode;
            this.refreshPlaque();
            FSUI.update(s, ctx);
            return;
        }
        if (GameOutcome.of(s).over) {
            ctx.title = 'Игра окончена';
            ctx.text = GameOutcome.of(s).headline(seat => (s.players[seat] ? s.players[seat].name : '—'));
            ctx.status = '';
        } else if (BattleTest.of(s).active && !s.combat) {
            this.panelTestBattle(s, ctx);
        } else if (BattleTest.of(s).active) {
            // The fight is on: the combat panel below is the whole interface.
        } else if (s.phase === 'setup') {
            this.panelSetup(s, ctx);
        } else if (s.phase === 'planning') {
            this.panelPlanning(s, ctx);
        } else if (s.phase === 'operations') {
            this.panelOperations(s, ctx);
        } else if (s.phase === 'refresh') {
            this.panelRefresh(s, ctx);
        }
        // The order that is being resolved. A test battle has no order of its own:
        // its whole interface is the combat below.
        // In the coalition the teammate of the owner works under the order as well, in the steps
        // both players take part in (the owner alone ends the order).
        const orderContext = s.order ? OrderContext.of(s.order) : null;
        const worksHere = !!orderContext && (orderContext.isSeat(me) || (orderContext.acts(me) && FS_RULES.teammateWorks(s, me)));
        if (worksHere && !BattleTest.of(s).active) {
            if (OrderContext.of(s.order).isKind('advance')) this.panelAdvance(s, ctx);
            if (PhasePlan.of(s.order).is('guardDeploy')) this.panelGuardDeploy(s, ctx);
            else if (OrderContext.of(s.order).isKind('deploy')) this.panelDeploy(s, ctx);
            else if (OrderContext.of(s.order).isKind('strategize')) this.panelStrategize(s, ctx);
            else if (OrderContext.of(s.order).isKind('dominate')) this.panelDominate(s, ctx);
        }
        // The upgrades of the player: once per round.
        if (s.phase === 'operations' && s.players[me]) {
            for (const u of (s.players[me].upgrades || []).filter(x => !x.used)) {
                // An order upgrade belongs to one order: it is offered only
                // while that order is being resolved.
                const c = FS_CATALOG.card('orders', s.players[me].faction, u.name);
                const kind = u.order || (c && c.order);
                // An orbital upgrade is played during the strike of an advance,
                // any other one during the order printed on the card.
                const right = !kind || (s.order && OrderContext.of(s.order).acts(me)
                    && (kind === 'orbital' ? PhasePlan.of(s.order).is('strike') : OrderContext.of(s.order).isKind(kind)));
                if (!right || u.name === 'Рейд корсаров'
                    || (u.name === 'Святой трубопровод' && !FS_RULES.pipelineReady(s, me))) continue;
                ctx.actions.push({
                    label: 'Применить улучшение: ' + u.name,
                    onClick: () => this.net.cmd({ type: 'useUpgrade', card: u.name }),
                });
            }
        }
        // The combat.
        // The picking of the damage is a mode of its own: it is set again by the panel
        // of the battle below and it never outlives the step that asked for it.
        if (this.mode === 'damage') this.mode = 'idle';
        if (this.mode === 'retreat' && !(CombatTurn.of(s.combat) && CombatTurn.of(s.combat).is('retreat'))) this.mode = 'idle';
        this.syncRetreatRings(s);
        const trimQueue = FS_RULES.trimQueue(s);
        if (this.mode === 'trim' && !trimQueue.blocked(me)) this.mode = 'idle';
        if (!trimQueue.blocked(me)) this.trimPick = [];
        if (this.mode === 'strike-damage' && !StrikeDamage.of(s).pending) this.mode = 'idle';
        if (s.combat) this.panelCombat(s, ctx);
        ctx.battleHand = this.hand || [];
        if (!s.combat) ctx.battle = null;
        ctx.mode = this.mode;
        this.refreshPlaque();
        FSUI.update(s, ctx);
    }

    // --- compose the galaxy ---------------------------------------------------
    //
    // The panel only offers the systems of the hand: the place is chosen on the
    // board, Q/E/F turn the preview, and the confirmation is the plaque that
    // floats above the chosen cell.

    panelSetup(s, ctx) {
        const me = Seat.of(s).me;
        const board = BoardSetup.of(s);
        const setup = board.record || {};
        const turnPlayer = s.players[board.turn];
        ctx.title = board.is(BoardSetup.DRAFT_SUIT, BoardSetup.DRAFT_CARD) ? 'Драфт реквизиций'
            : board.is(BoardSetup.REQUISITION, BoardSetup.REQUISITION_EFFECT) ? 'Реквизиция'
                : board.is(BoardSetup.STORMS) ? 'Варп-штормы' : 'Сборка карты';
        if (!setup.myTurn) {
            ctx.text = 'Ход игрока ' + (turnPlayer ? turnPlayer.name : '—') + '.';
            ctx.status = this.status || 'Ждём.';
            return;
        }
        // The starting assets of the player's own choice (the Inquisition
        // begins with two tokens of any kind).
        const left = s.players[me].startChoice || 0;
        if (left) {
            ctx.status = 'Выберите стартовые ресурсы: осталось ' + left + '.';
            for (const asset of ['forge', 'cache', 'reinforcement']) {
                ctx.actions.push({
                    kind: 'chip', label: 'Старт: ' + FS_RULES.assetName(asset),
                    onClick: () => this.net.cmd({ type: 'startAsset', asset }),
                });
            }
            return;
        }
        if (board.is(BoardSetup.DRAFT_SUIT)) {
            const draft = setup.blitzDraft || {};
            ctx.text = 'Первый игрок выбирает масть; затем все игроки по очереди берут по одной закрытой карте.';
            ctx.status = this.status || 'Выберите ещё не использованную масть.';
            for (const suitId of draft.availableSuits || []) {
                const suit = FS_REQUISITIONS.suit(suitId);
                if (!suit) continue;
                ctx.actions.push({
                    kind: 'pick', icon: 'ui.card', label: suit.name + ' · ' + suit.translation,
                    hint: suit.description,
                    onClick: () => this.net.cmd({ type: 'chooseRequisitionSuit', suit: suit.id }),
                });
            }
            return;
        }
        if (board.is(BoardSetup.DRAFT_CARD)) {
            const draft = setup.blitzDraft || {};
            const suit = FS_REQUISITIONS.suit(draft.currentSuit);
            const cards = (draft.cardHand || []).map((id, index) => ({ card: FS_REQUISITIONS.card(id), index }))
                .filter(choice => choice.card);
            ctx.text = 'Выберите одну карту масти ' + (suit ? suit.name : '')
                + '. Остальные карты будут переданы следующему игроку.';
            ctx.status = this.status || 'Карты видите только вы; выбранные реквизиции остаются закрытыми до выкладки тайла.';
            ctx.cardChoices = {
                title: (suit ? suit.name + ' · ' + suit.translation : 'Карты масти') + ' — выберите одну',
                choices: cards.map(({ card, index }) => ({
                    name: card.name,
                    detail: { kind: 'Реквизиция · ' + (suit ? suit.translation : ''), name: card.name, text: card.text },
                    onClick: () => this.net.cmd({ type: 'chooseRequisitionCard', index }),
                })),
            };
            return;
        }
        if (board.is(BoardSetup.REQUISITION)) {
            const cards = (s.players[me].requisitions || []).map(id => FS_REQUISITIONS.card(id)).filter(Boolean);
            // The board tells the player whether a card has anything to do right
            // now: a card without a target is discarded without effect.
            const hints = new Map((setup.requisitionHints || []).map(hint => [hint.card, hint.resolvable]));
            ctx.text = 'Откройте и разрешите одну из своих реквизиций до размещения начальных сил.';
            ctx.status = this.status || 'Выбранная карта станет открытой для всех игроков.';
            ctx.cardChoices = {
                title: 'Ваши закрытые реквизиции',
                choices: cards.map(card => ({
                    name: card.name,
                    detail: { kind: 'Реквизиция · ' + (FS_REQUISITIONS.suit(card.suit) || {}).translation, name: card.name, text: card.text },
                    note: hints.has(card.id)
                        ? (hints.get(card.id) ? 'Разыграется сразу после выбора.' : 'Сейчас разыграть нечем — карта будет сброшена без эффекта.')
                        : '',
                    noteWarn: hints.has(card.id) && !hints.get(card.id),
                    onClick: () => this.net.cmd({ type: 'selectRequisition', card: card.id }),
                })),
            };
            return;
        }
        if (board.is(BoardSetup.REQUISITION_EFFECT)) {
            const pending = setup.pendingRequisition;
            const card = pending && FS_REQUISITIONS.card(pending.card);
            const options = setup.requisitionOptions || [];
            const faction = s.players[me].faction;
            // A new card is a new choice: the upgrade picked for the old one
            // must not leak into this one.
            const key = pending ? pending.card + '@' + pending.system : '';
            if (this.requisitionKey !== key) {
                this.requisitionKey = key;
                this.requisitionUpgrade = '';
            }
            if (card) ctx.previewCard = { kind: 'Реквизиция', name: card.name, text: card.text, okLabel: 'Открыта' };
            // Every requisition is resolved from the same vertical list of full
            // cards; a purchase is two lists — the upgrade, then the pair it
            // replaces — instead of a wall of «card (replace pair «card»)»
            // buttons squeezed into the pick grid.
            const upgradeKinds = ['efficient', 'combat-upgrade'];
            if (card && upgradeKinds.includes(card.effect) && options.some(option => option.card)) {
                const groups = new Map();
                options.forEach((option, index) => {
                    if (!option.card) return;
                    if (!groups.has(option.card)) groups.set(option.card, []);
                    groups.get(option.card).push({ option, index });
                });
                const deck = card.effect === 'combat-upgrade' ? 'combat' : 'orders';
                const kindLabel = deck === 'combat' ? 'Боевое улучшение' : 'Улучшение приказа';
                if (this.requisitionUpgrade && groups.has(this.requisitionUpgrade)) {
                    const picked = this.requisitionUpgrade;
                    const pickedCard = FS_CATALOG.card(deck, faction, picked);
                    const pairOptions = groups.get(picked).filter(entry => entry.option.remove);
                    if (pairOptions.length) {
                        ctx.text = '«' + picked + '» заменит в боевой колоде пару одинаковых карт. Выберите, какую пару убрать.';
                        ctx.status = this.status || 'Новая карта входит в колоду двумя копиями, убранная пара уходит в стопку улучшений.';
                        if (pickedCard) ctx.previewCard = Object.assign(FS_CARDS.detail(picked, faction, deck), { okLabel: 'Бесплатно' });
                        ctx.cardChoices = {
                            title: 'Что заменит «' + picked + '»',
                            choices: pairOptions.map(({ option, index }) => ({
                                name: option.remove,
                                detail: FS_CARDS.detail(option.remove, faction, 'combat'),
                                note: 'Уйдёт из колоды — пара уступает место «' + picked + '».',
                                onClick: () => this.net.cmd({ type: 'resolveRequisition', choice: index }),
                            })),
                        };
                        ctx.actions.push({ kind: 'chip', icon: 'ui.undo', label: 'Выбрать другое улучшение',
                            onClick: () => { this.requisitionUpgrade = ''; this.refresh(); } });
                        return;
                    }
                    // The list changed underneath (an older view): back to the cards.
                    this.requisitionUpgrade = '';
                }
                ctx.text = card.effect === 'combat-upgrade'
                    ? 'Выберите боевое улучшение, которое получите бесплатно.'
                    : 'Выберите улучшение приказа, которое получите бесплатно; жетон приказа ляжет на колоду событий.';
                ctx.status = this.status || (card.effect === 'combat-upgrade'
                    ? 'Затем выберите пару одинаковых карт, которую заменит улучшение.'
                    : 'Улучшение встанет рядом с планшетом, жетон приказа — на колоду событий.');
                const ordered = [...groups.keys()].sort((a, b) => {
                    const ca = FS_CATALOG.card(deck, faction, a);
                    const cb = FS_CATALOG.card(deck, faction, b);
                    return (Number((ca && ca.kl) || 0) - Number((cb && cb.kl) || 0))
                        || (Number((ca && ca.cost) || 0) - Number((cb && cb.cost) || 0))
                        || String(a).localeCompare(String(b), 'ru');
                });
                ctx.cardChoices = {
                    title: kindLabel + ' · уровень командования 0',
                    choices: ordered.map(name => {
                        const entries = groups.get(name);
                        const needsPair = entries.some(entry => entry.option.remove);
                        return {
                            name,
                            detail: FS_CARDS.detail(name, faction, deck),
                            note: needsPair ? 'Сначала выберите улучшение, потом — пару, которую оно заменит.' : '',
                            onClick: () => {
                                if (needsPair) {
                                    this.requisitionUpgrade = name;
                                    this.status = '';
                                    this.refresh();
                                    return;
                                }
                                this.net.cmd({ type: 'resolveRequisition', choice: entries[0].index });
                            },
                        };
                    }),
                };
                return;
            }
            if (card && card.effect === 'prepare') {
                ctx.text = 'Выберите карту события: она ляжет наверх колоды и придёт первой в первом раунде.';
                ctx.status = this.status || 'До разрешения событий первого раунда колода не перемешивается.';
                ctx.cardChoices = {
                    title: 'Ваши карты событий',
                    choices: options.map((option, index) => ({
                        name: option.event,
                        detail: FS_CARDS.detail(option.event, faction, 'event'),
                        onClick: () => this.net.cmd({ type: 'resolveRequisition', choice: index }),
                    })),
                };
                return;
            }
            const targetKinds = {
                structure: 'Постройка', unit: 'Отряд', 'unit-pair': 'Отряды',
                rout: 'Деморализация', swap: 'Обмен системами',
            };
            ctx.text = card ? 'Выберите, как разрешить реквизицию «' + card.name + '».'
                : 'Выберите доступный способ разрешить реквизицию.';
            ctx.status = this.status || 'Здесь только цели, доступные сейчас: карта без цели сбрасывается без эффекта.';
            ctx.cardChoices = {
                title: card ? card.name : 'Реквизиция',
                choices: options.map((option, index) => ({
                    name: option.label,
                    detail: {
                        kind: 'Цель · ' + (targetKinds[option.kind] || 'Выбор'),
                        name: option.label,
                    },
                    onClick: () => this.net.cmd({ type: 'resolveRequisition', choice: index }),
                })),
            };
            return;
        }
        if (board.is(BoardSetup.FORCES)) {
            const sys = Board.of(s).system(board.currentSystem);
            const initial = s.players[me].initialForces;
            const faction = FS_CATALOG.faction(s.players[me].faction);
            ctx.text = 'Система ' + (sys ? sys.tile : '') + ': выберите фигуру и щёлкните по сектору.';
            ctx.status = this.status || (this.mode === 'setupUnit' || this.mode === 'setupStructure'
                ? 'Щёлкните по подсвеченному сектору.' : 'Фигуры можно ставить подряд.');
            // What the reveal of the requisition just did stays on screen while
            // the forces are placed: an automatic card must not vanish silently.
            const last = setup.lastRequisition;
            if (last && last.seat === me) {
                ctx.note = 'Реквизиция «' + last.name + '»: '
                    + (last.discarded ? 'разыграть было нечем — сброшена без эффекта.' : last.text);
            }
            // The pick buttons already show the remaining count of each piece.
            const structureNames = { factory: 'Фабрика', bastion: 'Бастион', city: 'Город' };
            for (const [id, count] of Object.entries(initial.units)) {
                if (!count) continue;
                const def = faction && faction.units.find(u => u.id === id);
                ctx.actions.push({
                    kind: 'pick', icon: this.unitIcon(faction && faction.id, def), unit: this.unitRef(faction && faction.id, def), count,
                    label: def ? def.name : id,
                    selected: this.mode === 'setupUnit' && this.pending && this.pending.unit === id,
                    hint: def && def.type === 'ship' ? 'Встаёт в пустоту' : 'Встаёт на мир',
                    onClick: () => {
                        this.status = ''; this.mode = 'setupUnit'; this.pending = { unit: id };
                        this.highlightSetupTargets(); this.refresh();
                    },
                });
            }
            for (const [type, count] of Object.entries(initial.structures)) {
                if (!count) continue;
                ctx.actions.push({
                    kind: 'pick', icon: this.structureIcon(type), count, label: structureNames[type],
                    selected: this.mode === 'setupStructure' && this.pending && this.pending.structure === type,
                    hint: 'Встаёт на мир',
                    onClick: () => {
                        this.status = ''; this.mode = 'setupStructure'; this.pending = { structure: type };
                        this.highlightSetupTargets(); this.refresh();
                    },
                });
            }
            // What already stands on this tile can be taken back with one click.
            for (const unit of s.units.filter(u => u.system === (sys && sys.id) && u.seat === me)) {
                const def = faction && faction.units.find(u => u.id === unit.unit);
                ctx.actions.push({
                    kind: 'chip', icon: 'ui.undo', label: 'Убрать ' + (def ? def.name : unit.unit),
                    onClick: () => this.net.cmd({ type: 'removeSetupForce', kind: 'unit', id: unit.id }),
                });
            }
            for (const st of s.structures.filter(x => x.system === (sys && sys.id)
                && (x.placedBy === me || (x.placedBy === undefined && x.seat === me)))) {
                ctx.actions.push({
                    kind: 'chip', icon: 'ui.undo', label: 'Убрать ' + structureNames[st.type],
                    onClick: () => this.net.cmd({ type: 'removeSetupForce', kind: 'structure', id: st.id }),
                });
            }
            ctx.actions.push({ kind: 'primary', label: 'Завершить размещение сил', icon: 'ui.check', onClick: () => this.net.cmd({ type: 'finishSetupForces' }) });
            return;
        }
        if (board.is(BoardSetup.OBJECTIVES)) {
            const sys = Board.of(s).system(board.currentSystem);
            ctx.text = this.pending && this.pending.pos
                ? 'Место выбрано: подтвердите постановку табличкой на доске.'
                : 'Выберите жетон соперника, затем мир с меткой цели.';
            ctx.status = this.status || '';
            ctx.handTitle = 'Жетоны целей соперников';
            ctx.hand = (setup.objectiveOptions || []).map(option => {
                return {
                    icon: 'mark.objective',
                    count: 1,
                    label: this.objectiveLabel(option),
                    kind: 'жетон цели',
                    selected: this.mode === 'setupObjective' && this.pending && this.sameObjectiveOption(this.pending, option),
                    onClick: () => {
                        this.status = ''; this.mode = 'setupObjective';
                        this.pending = { team: option.team, seat: option.seat, faction: option.faction, pos: null };
                        FSView.clearGhost(this.view);
                        this.highlightSetupTargets(); this.refresh();
                    },
                };
            });
            void sys;
            return;
        }
        if (board.is(BoardSetup.STORMS)) {
            const picked = this.mode === 'setupStorm' && this.pending && this.pending.key ? this.pending : null;
            ctx.text = picked
                ? 'Место выбрано. Подтвердите постановку шторма.'
                : 'Щёлкните по месту на границе, где встанет шторм.';
            ctx.status = this.status || '';
            if (picked) {
                const sys = Board.of(s).system(picked.system);
                const where = sys ? 'Система ' + sys.tile + ', ' + TileGeometry.sideName(picked.side) : 'Выбранная граница';
                ctx.status = 'Шторм: ' + where + '.';
                ctx.actions.push({
                    kind: 'primary', icon: 'ui.check', label: 'Подтвердить',
                    onClick: () => {
                        this.net.cmd({ type: 'setupStorm', system: picked.system, side: picked.side });
                        this.mode = 'idle'; this.pending = null; this.updateSetupStormSlots();
                        if (this.app && this.view && this.view.tiles) FSView.update(this.app, this.view, this.state);
                        this.refresh();
                    },
                });
                ctx.actions.push({
                    kind: 'secondary', label: 'Отмена',
                    onClick: () => {
                        this.mode = 'idle'; this.pending = null;
                        this.updateSetupStormSlots();
                        if (this.app && this.view && this.view.tiles) FSView.update(this.app, this.view, this.state);
                        this.refresh();
                    },
                });
            }
            return;
        }
        // The systems of the hand: their tiles only — no buttons for turning.
        const hand = setup.hand || [];
        const selected = this.mode === 'placeTile' && this.pending;
        ctx.text = selected
            ? (selected.cell ? 'Подтвердите постановку кнопкой над системой.' : 'Щёлкните по подсвеченному месту.')
            : 'Выберите сторону системы, затем место на карте.';
        ctx.status = this.status || (selected ? 'Q/E — поворот · стороны справа' : 'Ваш ход.');
        hand.forEach(id => {
            // Both faces belong to one physical tile. They stay visible together,
            // including when a face is selected or rotated on the board.
            for (const face of FS_RULES.tileFaces(id)) {
                const active = selected && selected.handTile === id && selected.tile === face.id;
                const tile = active ? Object.assign({}, face, {
                    areas: FS_RULES.createSystemFromTile({ systems: [] }, face, me, 0, 0, selected.rotation).areas,
                }) : face;
                ctx.actions.push({
                    handTile: id, tile, selected: !!active,
                    label: 'Система ' + face.id,
                    onClick: () => {
                        if (this.setupSubmitting) return;
                        const cell = selected ? selected.cell : null;
                        // Changing sides of the same tile keeps its orientation,
                        // just like F; a different tile starts unrotated.
                        const rotation = selected && selected.handTile === id ? selected.rotation : 0;
                        this.mode = 'placeTile';
                        this.pending = { handTile: id, tile: face.id, rotation, cell };
                        this.status = '';
                        this.highlightSetupCells();
                        this.updateSetupPreview();
                        this.refresh();
                    },
                });
            }
        });
        if (selected && (selected.cell || selected.tile)) {
            ctx.actions.push({ kind: 'secondary', label: 'Снять выбор тайла', onClick: () => this.cancelSetupTile() });
        }
    }

    updateSetupPreview() {
        if (this.mode !== 'placeTile' || !this.pending || !this.pending.cell) {
            FSView.clearSetupPreview(this.view);
            return;
        }
        const tile = FS_CATALOG.tile(this.pending.tile);
        FSView.showSetupPreview(this.app, this.view, this.state, tile, this.pending.cell, this.pending.rotation);
    }

    transformSetupTile(action) {
        if (this.mode !== 'placeTile' || !this.pending || this.setupSubmitting) return;
        if (action === 'left') this.pending.rotation = (this.pending.rotation + 3) % 4;
        else if (action === 'right') this.pending.rotation = (this.pending.rotation + 1) % 4;
        else if (action === 'flip') {
            const faces = FS_RULES.tileFaces(this.pending.handTile);
            const other = faces.find(t => t.id !== this.pending.tile);
            if (other) this.pending.tile = other.id;
        }
        this.status = '';
        this.updateSetupPreview();
        this.refresh();
    }

    confirmSetupTile() {
        const s = this.state, p = this.pending;
        const board = s ? BoardSetup.of(s) : null;
        if (this.setupSubmitting || this.mode !== 'placeTile' || !p || !p.cell || !board || !board.record.myTurn || !board.is(BoardSetup.TILES)) return;
        this.setupSubmitting = true;
        const sent = this.net.cmd({ type: 'placeSystemTile', tile: p.tile, rotation: p.rotation, row: p.cell.row, col: p.cell.col });
        if (sent === false) { this.setupSubmitting = false; this.status = 'Нет связи с сервером.'; }
        else this.status = 'Подтверждаем размещение…';
        this.refresh();
    }

    cancelSetupTile() {
        if (this.setupSubmitting) return;
        this.cancelChoice();
    }

    // A local cancel also removes the uncommitted board pieces and rings.
    cancelChoice() {
        if (this.mode === 'placeTile' || this.mode.startsWith('setup')) {
            FSView.clearSetupPreview(this.view);
            FSView.clearGhost(this.view);
            FSView.clearHighlights(this.view);
        }
        this.mode = 'idle'; this.pending = null; this.status = '';
        this.refresh();
    }

    bindSetupKeys() {
        if (typeof window === 'undefined' || !window.addEventListener) return;
        // Capture first: Q/E also control the free camera outside tile placement.
        window.addEventListener('keydown', e => {
            const target = /** @type {HTMLElement | null} */ (e.target);
            if (target && (/^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) || target.isContentEditable)) return;
            if (e.ctrlKey || e.metaKey || e.altKey || this.mode !== 'placeTile' || !this.pending || !this.state || !(BoardSetup.of(this.state).record || {}).myTurn) return;
            const action = { KeyQ: 'left', KeyE: 'right', KeyF: 'flip' }[e.code];
            if (!action) return;
            // Q/E здесь — поворот тайла; камера эти клавиши не слушает вовсе.
            e.preventDefault(); e.stopImmediatePropagation();
            if (this.app.camera && this.app.camera._keys) this.app.camera._keys.delete(e.code);
            if (!e.repeat) this.transformSetupTile(action);
        }, true);
    }

    // Escape during the movement: the last march of the advance order is rolled
    // back, one march a click. Escape also closes a pending choice.
    bindUndoKey() {
        if (typeof window === 'undefined' || !window.addEventListener) return;
        window.addEventListener('keydown', e => {
            // The drawer has priority over the board's undo/cancel shortcut.
            // FSUI may have handled the same event first in a headless DOM.
            if (e.defaultPrevented) return;
            if (typeof FSUI !== 'undefined' && FSUI.closeFactionDrawerOnEscape && FSUI.closeFactionDrawerOnEscape(e)) return;
            const target = /** @type {HTMLElement | null} */ (e.target);
            if (target && (/^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) || target.isContentEditable)) return;
            if (e.key !== 'Escape' && e.code !== 'Escape') return;
            const s = this.state;
            const me = Seat.of(s).me;
            if (!s) return;
            // Отмена работает и в начале боя: пока в нём ничего не сделано.
            const mine = s.order && OrderContext.of(s.order).acts(me) && OrderContext.of(s.order).isKind('advance')
                && !(s.combat && s.combat.effectInitiated)
                && (PhasePlan.of(s.order).is('move') || PhasePlan.of(s.order).is('combat'));
            if (mine && MarchPlan.of(s.order).steps.length) {
                e.preventDefault();
                e.stopPropagation();
                this.net.cmd({ type: 'undoMove' });
                this.selected = [];
                this.moveKind = null;
                this.clearSelection();
                this.status = 'Марш отменён.';
                this.refresh();
                return;
            }
            if (this.mode !== 'idle') this.cancelChoice();
        }, true);
    }

    // A ring is an action affordance, not a decoration. In particular the
    // active seat of setup is `setup.turn`, while the ordinary phases use
    // `turn`; coalition orders additionally let a teammate act under the
    // owner's order. `canAct` already knows all three cases.
    canActNow() {
        const s = this.state;
        if (!s) return false;
        const me = Seat.of(s).me;
        if (me == null) return false;
        if (typeof FS_RULES.canAct === 'function') return !!FS_RULES.canAct(s, me);
        const phase = GamePhase.of(s);
        if (phase.is(GamePhase.SETUP)) return BoardSetup.of(s).isTurn(me);
        if (phase.isTurn(me)) return true;
        return !!(s.order && FS_RULES.teammateWorks && FS_RULES.teammateWorks(s, me));
    }

    clearActionHighlights() {
        if (!this.view) return;
        // Some headless panel tests use a tiny view double without the ring
        // collection. The real board always has it; the double must not turn a
        // UI guard into a second, unrelated exception.
        if (this.view.highlights) FSView.clearHighlights(this.view);
        FSView.hideArrow(this.view);
    }

    highlightSetupTargets() {
        const s = this.state, board = s ? BoardSetup.of(s) : null, setup = board && board.record;
        const me = s ? Seat.of(s).me : null;
        if (!setup || !setup.myTurn || !this.canActNow()) { this.clearActionHighlights(); return; }
        // The storms are picked on their own border markers (updateSetupStormSlots),
        // not by lighting the whole tile.
        if (this.mode === 'setupStorm') { FSView.clearHighlights(this.view); return; }
        const sys = Board.of(s).system((this.mode === 'setupStorm' ? this.pending.system : board.currentSystem));
        if (!sys) { this.clearActionHighlights(); return; }
        let areas = [];
        if (this.mode === 'setupUnit') {
            const faction = FS_CATALOG.faction(s.players[me].faction);
            const def = faction && faction.units.find(u => u.id === this.pending.unit);
            if (def) areas = sys.areas.filter(a => (def.type === 'ground') === !!a.world && FS_RULES.unitsAt(s, sys.id, a.pos).length < FS_RULES.capacity(s, sys.id, a.pos));
        } else if (this.mode === 'setupStructure') {
            // «A world cannot contain more than one structure» — the rule of the
            // structure answers, the panel does not count.
            areas = sys.areas.filter(a => a.world && FS_RULES.canPlaceStructure(s, me, sys.id, a.pos).ok);
        } else if (this.mode === 'setupObjective') {
            const option = this.objectiveOption(setup.objectiveOptions, this.pending);
            areas = sys.areas.filter(a => option && option.areas.includes(a.pos));
        }
        const list = this.mode === 'setupStorm' ? [FSView.tilePos(this.app, sys, this.view.metrics)] : areas.map(a => FSView.areaPos(this.app, sys, a.pos, this.view.metrics));
        FSView.highlight(this.view, list.map(p => ({ x: p.x, y: this.app.location.terrain.heightAt(p.x, p.y) + 14, z: p.y })));
    }

    highlightSetupCells() {
        const setup = this.state ? (BoardSetup.of(this.state).record || {}) : null;
        if (!setup || !setup.myTurn || !this.canActNow() || !this.view.metrics) {
            this.clearActionHighlights();
            return;
        }
        const cells = setup.legalCells || [];
        const list = cells.map(cell => {
            const p = FSView.tilePos(this.app, cell, this.view.metrics);
            return { x: p.x, y: this.app.location.terrain.heightAt(p.x, p.y) + 14, z: p.y };
        });
        FSView.highlight(this.view, list);
    }

    // The assets of the player as the rows of the panel: every kind is listed, and
    // a zero is a token as well.
    assetTokens(s, me) {
        // Панель только читает: сколько жетонов на столе, считает один объект.
        const face = PlayerEntity.of(s, me);
        return [
            { icon: 'asset.forge', label: 'Кузница', count: face ? face.assetCount('forge') : 0 },
            { icon: 'asset.cache', label: 'Тайник', count: face ? face.assetCount('cache') : 0 },
            { icon: 'order.event', label: 'Подкрепление', count: face ? face.assetCount('reinforcement') : 0 },
        ];
    }

    // --- the planning phase ---------------------------------------------------
    panelPlanning(s, ctx) {
        const me = Seat.of(s).me;
        const p = s.players[me];
        const left = FS_RULES.ordersLeft(s, me);
        ctx.title = 'Планирование';
        // The tokens go one at a time, in a circle: while it is not your turn the
        // panel only says whose turn it is.
        if (!GamePhase.of(s).isTurn(me)) {
            const who = s.players[GamePhase.of(s).turn] ? s.players[GamePhase.of(s).turn].name : '—';
            ctx.text = 'Жетон приказа выкладывает ' + who + '.';
            ctx.status = 'Осталось приказов у вас: ' + left + '.';
            ctx.tokens = [
                { icon: 'asset.materiel', label: 'Материя', count: p.materiel },
            ].concat(this.assetTokens(s, me));
            return;
        }
        ctx.text = this.mode === 'placeOrder'
            ? 'Щёлкните по системе с кольцом: приказ кладётся в свою систему или рядом со своей.'
            : 'Выберите приказ и щёлкните по системе.';
        ctx.status = this.status || (left ? 'Осталось приказов: ' + left : 'Все приказы выложены.');
        ctx.tokens = [
            { icon: 'asset.materiel', label: 'Материя', count: p.materiel },
        ].concat(this.assetTokens(s, me));
        // The names and the icons of the orders are the ones of the catalogue;
        // only the one-line hint of a panel belongs to the panel.
        const hints = {
            advance: 'Движение и бой',
            deploy: 'Покупка отрядов и построек',
            strategize: 'Улучшения',
            dominate: 'Ресурсы и способность',
        };
        const kinds = Object.keys(FS_RULES_CONFIG.ORDER_NAMES)
            .map(order => [order, fsOrderName(order, true), FS_ORDER_ICONS[order], hints[order] || '']);
        const supply = FS_RULES.ORDER_SUPPLY;
        for (const [order, name, icon, hint] of kinds) {
            const left = FS_RULES.orderLeft(s, me, order);
            // Two tokens of every order: a spent kind stays in the list, only dimmed.
            ctx.actions.push({
                kind: 'pick', icon, label: name, count: left + '×',
                hint: hint + ' · осталось ' + left + ' из ' + supply,
                enabled: left > 0,
                grid2: true,
                selected: this.mode === 'placeOrder' && this.pending && this.pending.order === order,
                onClick: () => {
                    if (left <= 0) return;
                    this.mode = 'placeOrder';
                    this.pending = { order };
                    this.highlightOrders();
                    this.refresh();
                },
            });
        }
        if (this.mode === 'placeOrder') this.highlightOrders();
    }

    // The systems where the order token may be placed.
    highlightOrders() {
        const s = this.state;
        const me = s ? Seat.of(s).me : null;
        if (!s || this.mode !== 'placeOrder' || !this.canActNow()) {
            this.clearActionHighlights();
            return;
        }
        const list = [];
        for (const sys of s.systems) {
            if (!FS_RULES.canPlaceOrder(s, me, sys.id)) continue;
            const p = FSView.tilePos(this.app, sys, this.view.metrics);
            const h = this.app.location.terrain.heightAt(p.x, p.y);
            list.push({ x: p.x, y: h + 16, z: p.y });
        }
        FSView.highlight(this.view, list);
    }

    // --- the operations phase -------------------------------------------------
    panelOperations(s, ctx) {
        const me = Seat.of(s).me;
        ctx.title = 'Операции';
        if (!GamePhase.of(s).isTurn(me)) {
            const who = s.players[GamePhase.of(s).turn] ? s.players[GamePhase.of(s).turn].name : '—';
            ctx.text = 'Ход игрока ' + who + '.';
            ctx.status = '';
            return;
        }
        if (s.order) {
            ctx.text = 'Приказ уже в игре — закончите его.';
            ctx.status = '';
            return;
        }
        ctx.text = 'Щёлкните по своему жетону на доске — или выберите его здесь.';
        ctx.status = '';
        // The tally of the corner is short: the tokens of every kind live in their
        // own window (the button at the top right), not in this column.
        ctx.tokens = [
            { icon: 'asset.materiel', label: 'Материя', count: s.players[me].materiel },
            { icon: 'order.strategize', label: 'Жетоны событий', count: s.players[me].eventTokens || 0 },
        ].concat(this.assetTokens(s, me));
        for (const o of FS_RULES.availableOrders(s, me)) {
            const sys = Board.of(s).system(o.system);
            const tok = Board.of(s).topOrder(o.system);
            if (!sys || !tok) continue;
            ctx.actions.push({
                kind: 'pick', icon: FS_ORDER_ICONS[tok.order] || 'order.event', label: sys.tile,
                hint: FS_RULES.orderName(tok.order),
                selected: this.mode === 'order' && this.pending && this.pending.system === o.system,
                onClick: () => {
                    this.mode = 'order';
                    this.pending = { system: o.system };
                    this.refresh();
                },
            });
        }
    }

    // --- the advance order: the movement --------------------------------------
    //
    // No list of units: the player clicks the miniatures on the board. The rings
    // mark the picked pieces, the arrow shows the march, the click on a sector
    // sends the group there.
    panelAdvance(s, ctx) {
        // Марш в переполненную область: игрок подтверждает его сам.
        if (this.overflow) {
            const picked = (this.overflow.units || [])
                .map(id => s.units.find(u => u.id === id))
                .filter(Boolean);
            const goal = { system: this.overflow.system, pos: this.overflow.pos };
            ctx.actions.push({
                kind: 'primary', icon: 'ui.next', label: 'Двинуть всё равно',
                hint: 'часть отрядов погибнет после приказа',
                onClick: () => {
                    this.overflow = null;
                    this.warn = '';
                    if (!picked.length) { this.status = 'Эти отряды уже не могут идти.'; this.refresh(); return; }
                    this.sendAdvance(picked, goal);
                },
            });
        }
        const me = Seat.of(s).me;
        const order = s.order;
        const sys = Board.of(s).system(OrderContext.of(order).system);
        if (PhasePlan.of(order).is('move')) {
            // The board itself is the tool of the movement: every click picks or marches.
            // A new order starts a new march: the flow and the group are empty again.
            const march = MarchPlan.of(order);
            const context = OrderContext.of(order);
            const mark = context.seat + ':' + context.system + ':' + march.moved.length;
            if (this.moveFor !== mark && !march.moved.length) {
                this.moveFor = mark;
                this.moveKind = null;
                this.selected = [];
            }
            if (this.mode !== 'move') {
                this.mode = 'move'; this.pending = null;
                // The march group holds only own troops: a foreign creature
                // picked for inspection in the calm never walks with the group.
                this.selected = (this.selected || []).filter(id => {
                    const u = s.units.find(x => x.id === id);
                    return !!u && Teams.of(s).sameTeam(u.seat, me);
                });
            }
            // Движение идёт двумя шагами: сначала корабли, затем наземные войска.
            const step = march.step;
            /** @type {'ship' | 'ground'} */
            const kindOfStep = step === 'ground' ? 'ground' : 'ship';
            this.moveKind = kindOfStep;
            ctx.title = step === 'ships' ? 'Наступление · корабли' : 'Наступление · наземные войска';
            const kind = this.moveKind;
            const all = FS_RULES.movableUnits(s, me);
            const units = kind ? all.filter(u => { const d = FS_RULES.unitOf(s, u); return d && d.type === kind; }) : all;
            const picked = this.selectedUnits();
            ctx.text = picked.length
                ? 'Клик по сектору — отряды идут туда.'
                : step === 'ships' ? 'Клик по кораблю на доске — взять его.'
                    : 'Клик по войску на доске — взять его.';
            ctx.status = this.status || (kind
                ? (kind === 'ship' ? 'Корабли' : 'Наземные войска') + ' · могут двигаться: ' + units.length + ' · выбрано: ' + picked.length
                : 'Могут двигаться: ' + all.length + ' отрядов');
            // The strike hits only the world NEXT to the void of the ships — an
            // enemy world across the corner of the tile is out of reach, and the
            // player hears it here, while he can still move the ships.
            const diagonal = this.diagonalStrikeNote(s, me);
            if (diagonal) ctx.note = diagonal;
            const names = new Map();
            for (const u of picked) {
                const def = FS_RULES.unitOf(s, u);
                const name = def ? def.name : u.id;
                names.set(name, (names.get(name) || 0) + 1);
            }
            if (picked.length) {
                ctx.selection = {
                    count: picked.length,
                    title: names.size === 1 ? [...names.keys()][0] : 'Отряды группы',
                    hint: 'Клик по сектору — идти · правый клик по отряду — убрать',
                };
            }
            // The step is not a choice any more: the rules move the ships first.
            ctx.actions.push({
                kind: 'chip', icon: step === 'ships' ? 'mark.ship' : 'mark.bastion',
                label: step === 'ships' ? 'Шаг 1 из 2 · корабли' : 'Шаг 2 из 2 · наземные войска',
                hint: step === 'ships'
                    ? 'Только пустота активной системы; путь не нужен'
                    : 'Только миры; путь через свои области',
                selected: true,
                onClick: () => this.refresh(),
            });
            if (picked.length) {
                ctx.actions.push({
                    kind: 'chip', icon: 'ui.close', label: 'Снять выделение',
                    onClick: () => { this.clearSelection(); this.refresh(); },
                });
            }
            // A coalition order is the team's: either of its two players ends a
            // step; each still marches his own pieces.
            if (OrderContext.of(order).acts(me)) {
                ctx.actions.push({
                    kind: 'primary', icon: 'ui.next',
                    label: step === 'ships' ? 'Закончить движение кораблей' : 'Закончить движение',
                    onClick: () => this.net.cmd({ type: 'endAdvance' }),
                });
            } else {
                ctx.note = 'Приказ раскрыл ' + (s.players[OrderContext.of(order).seat] || {}).name + ': вы двигаете свои отряды.';
            }
            if (march.steps.length) {
                // Отмена возвращает и шаг приказа: марш кораблей — снова шаг 1.
                const steps = march.steps;
                const last = steps[steps.length - 1] || [];
                const lastKind = last[0] && last[0].kind === 'ship' ? 'ship' : 'ground';
                ctx.actions.push({
                    kind: 'chip', icon: 'ui.close', label: 'Вернуть последний ход',
                    hint: lastKind === 'ship'
                        ? 'вернёт на шаг 1 · корабли'
                        : (step === 'ground' ? 'вернёт на шаг 2 · войска' : 'вернёт ход кораблей'),
                    onClick: () => this.net.cmd({ type: 'undoMove' }),
                });
            }
        } else if (PhasePlan.of(order).is('combat') && !(s.combat && s.combat.effectInitiated)) {
            // Бой начался, но ничего в нём ещё не сделано: ход можно вернуть.
            ctx.actions.push({
                kind: 'chip', icon: 'ui.close', label: 'Вернуть последний ход',
                hint: 'пока в бою не потрачено ни одного кубика',
                onClick: () => this.net.cmd({ type: 'undoMove' }),
            });
        } else if (PhasePlan.of(order).is('corsair')) {
            ctx.title = 'После боя';
            ctx.text = 'Вы можете применить «Рейд корсаров» и нанести орбитальный удар в активной системе.';
            ctx.actions.push({
                kind: 'primary', label: 'Применить Рейд корсаров',
                onClick: () => this.net.cmd({ type: 'useUpgrade', card: 'Рейд корсаров' }),
            });
            ctx.actions.push({
                kind: 'secondary', label: 'Без удара — закончить приказ',
                onClick: () => this.net.cmd({ type: 'finishAdvance' }),
            });
        } else if (PhasePlan.of(order).is('strike')) {
            ctx.title = 'Орбитальный удар';
            this.mode = 'strike';
            // The engine names the pairs of a void and a world: the ships shoot from one
            // void into the world next to it, and only at an enemy world.
            const targets = FS_RULES.orbitalStrikeTargets(s, me);
            this.strikeTargets = targets;
            if (targets.length) this.ringAreas(targets); else FSView.clearHighlights(this.view);
            ctx.text = targets.length ? 'Щёлкните по миру, чтобы ударить с орбиты.' : 'Цели нет.';
            ctx.status = 'Корабли в пустоте бьют по соседнему миру.';
            const diagonal = this.diagonalStrikeNote(s, me);
            if (diagonal) ctx.note = diagonal;
            for (const t of targets) {
                const sys2 = Board.of(s).system(t.system);
                const area = sys2 ? sys2.areas.find(a => a.pos === t.pos) : null;
                ctx.actions.push({
                    kind: 'pick', icon: 'mark.damage',
                    label: area && area.world ? area.world.name : t.pos,
                    hint: 'Удар из пустоты ' + t.from + ' · кораблей ' + t.ships.length,
                    onClick: () => this.net.cmd({ type: 'orbitalStrike', system: t.system, pos: t.pos, from: t.from }),
                });
            }
            ctx.actions.push({
                kind: 'secondary', label: 'Без удара — закончить приказ',
                onClick: () => { this.strikeTargets = null; this.net.cmd({ type: 'finishAdvance' }); },
            });
        }
    }
    /**
     * Why an enemy world of the active system is not a target: it lies on the
     * DIAGONAL of the tile from the void of the ships. The rule is the printed one
     * (the strike hits a world NEXT to its void); the panel only says so, instead
     * of leaving the player to wonder why no strike is offered.
     * @returns {string} '' when no such world stands in the system
     */
    diagonalStrikeNote(s, me) {
        const far = FS_RULES.orbitalStrikeDiagonals(s, me);
        if (!far.length) return '';
        const sys = Board.of(s).system(far[0].system);
        const names = far.map(t => {
            const area = sys && sys.areas.find(a => a.pos === t.pos);
            return '«' + (area && area.world ? area.world.name : t.pos) + '»';
        });
        return (far.length > 1 ? 'Миры ' : 'Мир ') + names.join(', ')
            + ' — по диагонали от ваших кораблей. По диагонали бомбардировать нельзя: '
            + 'орбитальный удар бьёт только по миру, который граничит с пустотой, где стоят корабли.';
    }

    // The answer to a click on a world that is not a target of the strike.
    strikeRefusal(s, me, target) {
        const far = target && FS_RULES.orbitalStrikeDiagonals(s, me).find(t => t.system === target.system && t.pos === target.pos);
        if (!far) return 'Удар идёт по вражескому миру в радиусе пустоты.';
        const sys = Board.of(s).system(far.system);
        const area = sys && sys.areas.find(a => a.pos === far.pos);
        return 'По диагонали бомбардировать нельзя: мир' + (area && area.world ? ' «' + area.world.name + '»' : '')
            + ' не граничит с пустотой, где стоят ваши корабли.';
    }

    // A ring around each of the given areas: the board itself says where the
    // choice has to be made.
    ringAreas(list) {
        const s = this.state;
        if (!s || !this.canActNow()) { this.clearActionHighlights(); return; }
        if (!this.view.metrics) return;
        const out = [];
        for (const it of list) {
            const sys = Board.of(s).system(it.system);
            if (!sys) continue;
            const p = FSView.areaPos(this.app, sys, it.pos, this.view.metrics);
            out.push({ x: p.x, y: this.app.location.terrain.heightAt(p.x, p.y) + 14, z: p.y });
        }
        FSView.highlight(this.view, out);
    }

    // --- the troops over the capacity of an area -------------------------------
    //
    // The rule never takes the troops of a player away behind his back: he chooses
    // which models go back to the supply. The choice is made on the board — the
    // over-full area is ringed and a click on a model sends it away. The allies of a
    // team share the capacity and settle the excess between themselves: any of them
    // may send any unit of the team away, and the others see who is asked.

    /** What the others read while the excess is settled: who is asked. */
    trimWaitText(s) {
        const queue = FS_RULES.trimQueue(s);
        const entry = queue.entries()[0];
        const names = (entry ? queue.seatsOf(entry) : []).map(seat => s.players[seat] && s.players[seat].name).filter(Boolean);
        return 'Ожидаем, пока ' + (names.length ? names.join(' или ') : 'игрок') + ' выберет лишние отряды.';
    }

    /** The panel of a player who may settle the excess of an area. */
    panelTrim(s, ctx) {
        const me = Seat.of(s).me;
        const teams = Teams.of(s);
        const entry = FS_RULES.trimQueue(s).entryOf(me);
        this.mode = 'trim';
        ctx.panelClass = 'is-trim';
        ctx.title = 'Сверх вместимости';
        ctx.text = 'Щёлкните по своему отряду на доске — он вернётся в запас.';
        const sys = entry ? Board.of(s).system(entry.system) : null;
        const area = sys && entry ? sys.areas.find(a => a.pos === entry.pos) : null;
        // The allies share the capacity of the area and settle the excess between themselves:
        // the units of the whole team count, and any of them may go.
        const mine = entry ? s.units.filter(u => teams.sameTeam(u.seat, me) && u.system === entry.system && u.area === entry.pos) : [];
        ctx.status = entry
            ? (area && area.world ? area.world.name : (sys ? sys.tile : 'область'))
                + ' · отрядов ' + mine.length + ' · вместимость ' + entry.cap
            : '';
        this.ringAreas(FS_RULES.trimQueue(s).forSeat(me));
        // The units that go back are picked first and confirmed after: the click
        // only marks them, nothing leaves the board until the player agrees.
        const excess = entry ? Math.max(0, mine.length - entry.cap) : 0;
        this.trimPick = (this.trimPick || []).filter(id => mine.some(u => u.id === id)).slice(0, excess);
        const crew = teams.active;
        ctx.text = this.trimPick.length
            ? 'Отмечено ' + this.trimPick.length + ' из ' + excess + '. Подтвердите — и они вернутся в запас.'
            : (excess > 0
                ? 'В области больше отрядов, чем она вмещает: лишние ' + excess
                    + ' погибнут. Отметьте мышью, кого отправить в запас, и подтвердите.'
                : 'Отметьте мышью отряды, которые уйдут в запас, и подтвердите.')
                + (crew ? ' Вместимость общая на команду: уйти может любой отряд союзников, свой или чужой, — выбирайте вместе.' : '');
        // One chip per kind of model and owner: a click marks one model of that kind.
        const kinds = new Map();
        for (const u of mine) {
            const def = FS_RULES.unitOf(s, u);
            const name = (def ? def.name : u.id) + (u.seat === me ? '' : ' · ' + (s.players[u.seat] ? s.players[u.seat].name : 'союзник'));
            if (!kinds.has(name)) kinds.set(name, []);
            kinds.get(name).push(u);
        }
        for (const [name, list] of kinds) {
            const picked = list.filter(u => this.trimPick.includes(u.id)).length;
            ctx.actions.push({
                kind: 'chip', icon: 'ui.down', label: name,
                hint: 'в запас · ' + list.length + (picked ? ' · отмечено ' + picked : ''),
                selected: picked > 0,
                onClick: () => {
                    const free = list.find(u => !this.trimPick.includes(u.id));
                    if (free && this.trimPick.length < excess) this.trimPick.push(free.id);
                    else if (!free) this.trimPick = this.trimPick.filter(id => !list.some(u => u.id === id));
                    this.refresh();
                },
            });
        }
        if (this.trimPick.length) {
            ctx.actions.push({
                kind: 'primary', icon: 'ui.check', label: 'Подтвердить',
                hint: this.trimPick.length + ' в запас',
                onClick: () => {
                    const picks = this.trimPick.slice();
                    this.trimPick = [];
                    for (const id of picks) {
                        this.net.cmd({ type: 'trimUnit', system: entry.system, pos: entry.pos, unit: id });
                    }
                },
            });
            ctx.actions.push({
                kind: 'chip', icon: 'ui.close', label: 'Сбросить отметки',
                onClick: () => { this.trimPick = []; this.refresh(); },
            });
        }
    }

    // --- the damage of an orbital strike --------------------------------------
    //
    // The hits of the strike are counted by the engine but the defender chooses his
    // own models that take them: the choice is made on the board, in the struck area.
    panelStrikeDamage(s, ctx) {
        const me = Seat.of(s).me;
        const st = StrikeDamage.of(s);
        this.mode = 'strike-damage';
        ctx.title = 'Урон с орбиты';
        ctx.text = 'Щёлкните по своему отряду или бастиону — он принимает удар. Союзники на этом мире — одна сторона: удар принимают и их отряды.';
        const sys = Board.of(s).system(st.system);
        const area = sys ? sys.areas.find(a => a.pos === st.pos) : null;
        const teams = Teams.of(s);
        const mine = s.units.filter(u => teams.sameTeam(u.seat, me) && st.aimedAt(u.system, u.area));
        const bastions = s.structures.filter(x => teams.structureOnSide(me, x) && x.type === 'bastion' && st.aimedAt(x.system, x.area));
        const first = st.untouched && mine.some(u => u.id === st.first) ? st.first : null;
        ctx.status = 'Ударов осталось: ' + st.left
            + (area && area.world ? ' · ' + area.world.name : '');
        this.ringAreas([{ system: st.system, pos: st.pos }]);
        const kinds = new Map();
        for (const u of mine) {
            if (first && u.id !== first) continue;
            if (!first && u.routed && (bastions.length || mine.some(x => !x.routed))) continue;
            const def = FS_RULES.unitOf(s, u);
            const name = def ? def.name : u.id;
            if (!kinds.has(name)) kinds.set(name, []);
            kinds.get(name).push(u);
        }
        for (const [name, list] of kinds) {
            ctx.actions.push({
                kind: 'chip', icon: 'mark.damage', label: name, hint: 'принять удар · ' + list.length,
                onClick: () => this.net.cmd({ type: 'strikeDamage', unit: list[list.length - 1].id }),
            });
        }
        if (!first) for (const bastion of bastions) ctx.actions.push({
            kind: 'chip', icon: this.structureIcon('bastion'), label: 'Бастион', hint: 'принять удар',
            onClick: () => this.net.cmd({ type: 'strikeDamage', structure: bastion.id }),
        });
    }

    // --- the deploy order -----------------------------------------------------
    // Two steps, as the rules say: the units first, then one structure. Nothing
    // is paid until the player presses "finish": the purchases of the order are
    // a list, and a right click takes any of them back.
    panelDeploy(s, ctx) {
        // Первый клик в переполненный сектор только предупредил: здесь игрок
        // решается — поставить отряд с переполнением или передумать.
        if (this.deployOverflow) {
            const ov = this.deployOverflow;
            ctx.warn = this.warn || 'Сектор будет переполнен';
            ctx.title = 'Развёртывание';
            ctx.text = 'Сектор будет переполнен. Отряд всё равно будет поставлен — '
                + 'лишние ваши отряды погибнут после окончания приказа, и вы сами выберете, какие.';
            ctx.actions.push({
                kind: 'primary', icon: 'ui.next', label: 'Поставить всё равно',
                hint: 'лишние погибнут после приказа',
                onClick: () => {
                    this.deployOverflow = null;
                    this.warn = '';
                    this.net.cmd({ type: 'buyUnit', unit: ov.unit, system: ov.system, pos: ov.pos,
                        cache: ov.cache, forgeKl: ov.forgeKl });
                    if (ov.cache || ov.forgeKl) this.deployOpts = { cache: false, forgeKl: false };
                    this.refresh();
                },
            });
            ctx.actions.push({
                kind: 'chip', icon: 'ui.close', label: 'Отмена',
                onClick: () => { this.deployOverflow = null; this.warn = ''; this.refresh(); },
            });
            return;
        }
        const me = Seat.of(s).me;
        const p = s.players[me];
        const order = s.order;
        const step = FS_RULES.deployStep(order);
        const limit = FS_RULES.deployLimit(s, me, OrderContext.of(order).system);
        const spent = FS_RULES.spentOf(order);
        const deal = OrderDeal.of(order);
        const canStructureFirst = deal.structureFirst && step === 'units';
        ctx.title = 'Развёртывание';
        const coalition = Teams.of(s).coalition;
        ctx.text = step === 'units'
            ? 'Сначала отряды: ставьте сколько нужно, материя спишется в конце приказа.'
            : (coalition
                ? 'Теперь постройка — одна на всю команду. Город личный или общий: общий стоит вдвое дороже, принадлежит команде, и его уровень командования идёт обоим.'
                : 'Теперь постройка — одна на приказ.');
        ctx.status = this.status || ('Материя: ' + p.materiel
            + (spent ? ' · в приказе: ' + spent : '')
            + (step === 'units' ? ' · лимит развёртывания: ' + limit : ''));
        const faction = FS_CATALOG.faction(p.faction);
        const supply = (p.supply && p.supply.units) || {};
        ctx.tokens = [];
        for (const def of (faction ? faction.units : [])) {
            ctx.tokens.push({ icon: this.unitIcon(p.faction, def), unit: this.unitRef(p.faction, def), label: def.name, count: supply[def.id] || 0, hint: 'В запасе · цена ' + def.cost });
        }
        // The two ways of paying less: a cache token for two materiel, a forge token
        // for one command level. Both are chosen before the purchase.
        const opts = this.deployOpts = this.deployOpts || { cache: false, forgeKl: false };
        const face = PlayerEntity.of(s, me);
        const canCache = face.assetCount('cache') > 0;
        const canForge = face.assetCount('forge') > 0;
        if (!canCache) opts.cache = false;
        if (!canForge) opts.forgeKl = false;
        const cl = FS_RULES.commandLevel(s, me);
        const mayBuild = faction && FS_RULES.hasFactory(s, me, OrderContext.of(order).system);
        if (step === 'units' && !mayBuild) {
            ctx.text = 'В этой области нет фабрики или её фракционного аналога, войска в ней производить нельзя.';
        }
        if (step === 'units' && mayBuild && FS_RULES.unitsBought(order) < limit) {
            for (const def of faction.units) {
                const n = supply[def.id] || 0;
                // The price the rules will charge: the panel never counts it itself.
                const cost = FS_RULES.unitPrice(s, me, def, { cache: opts.cache });
                const kl = def.kl - (opts.forgeKl ? 1 : 0);
                // The panel shows the price the purchase will charge and the
                // reasons it may be refused — the five units of an area are
                // asked at the place, not here: the player has not picked it yet.
                const blocked = !n || p.materiel - spent < cost || kl > cl || (def.forge && !face.assetCount('forge'));
                ctx.actions.push({
                    kind: 'pick', icon: this.unitIcon(p.faction, def), unit: this.unitRef(p.faction, def), label: def.name, count: n,
                    hint: cost + ' материи · КЛ ' + Math.max(0, kl) + ' · бой ' + def.combat + (def.forge ? ' · нужна кузница' : ''),
                    enabled: !blocked,
                    selected: this.mode === 'placeUnit' && this.pending && this.pending.unit === def.id,
                    onClick: () => {
                        this.mode = 'placeUnit';
                        this.pending = { unit: def.id, def, cache: opts.cache, forgeKl: opts.forgeKl };
                        this.highlightPlace(def);
                        this.refresh();
                    },
                });
            }
            if (canCache) {
                ctx.actions.push({
                    kind: 'chip', icon: 'asset.materiel', label: 'Тайник: −2 материи',
                    hint: 'Тайников: ' + face.assetCount('cache'),
                    selected: opts.cache,
                    onClick: () => { opts.cache = !opts.cache; this.refresh(); },
                });
            }
            if (canForge) {
                ctx.actions.push({
                    kind: 'chip', icon: 'asset.materiel', label: 'Кузница: КЛ −1',
                    hint: 'Кузниц: ' + face.assetCount('forge'),
                    selected: opts.forgeKl,
                    onClick: () => { opts.forgeKl = !opts.forgeKl; this.refresh(); },
                });
            }
        }
        // The structure: the second step of the order (or the first one with the
        // card of the Orks "Строй быстрее!").
        if (step === 'structures' || canStructureFirst) {
            // The coalition builds one structure a team, and a city comes in two kinds: the
            // personal one and the shared one that costs twice as much and belongs to the team.
            const kinds = [{ type: 'city', shared: false }];
            if (FS_RULES.canShareCity(s, 'city').ok) kinds.push({ type: 'city', shared: true });
            kinds.push({ type: 'factory', shared: false }, { type: 'bastion', shared: false });
            for (const { type, shared } of kinds) {
                const can = FS_RULES.canTakeStructure(s, me, type);
                const free = deal.isFree(type);
                const price = FS_RULES.structureCost(s, me, type, { cache: opts.cache, shared, free });
                const blocked = !can.ok || FS_RULES.structureBought(order) || (p.materiel - spent < price && !(free && !price));
                ctx.actions.push({
                    kind: 'pick', icon: this.structureIcon(type), label: FS_RULES.structureName(type, shared),
                    hint: (free && !price ? 'бесплатно' : price + ' материи') + (shared ? ' · на всю команду' : '') + (can.ok ? '' : ' · ' + can.error),
                    enabled: !blocked,
                    selected: this.mode === 'placeStructure' && this.pending && this.pending.structure === type && !!this.pending.shared === shared,
                    onClick: () => {
                        this.mode = 'placeStructure';
                        this.pending = { structure: type, shared, cache: opts.cache };
                        this.highlightPlace(null);
                        this.refresh();
                    },
                });
            }
        }
        if (!Purchases.of(order).empty) {
            ctx.actions.push({
                kind: 'chip', icon: 'ui.close', label: 'Снять последнюю покупку',
                hint: 'правый клик по фигуре — снять любую',
                onClick: () => this.net.cmd({ type: 'undoPurchase' }),
            });
        }
        // Either player of the team moves the order on and ends it.
        if (!OrderContext.of(order).acts(me)) {
            ctx.note = 'Приказ раскрыл ' + (s.players[OrderContext.of(order).seat] || {}).name + ': вы покупаете из общей материи.';
        } else if (step === 'units') {
            ctx.actions.push({
                kind: 'primary', icon: 'ui.next', label: 'Закончить размещение отрядов',
                onClick: () => this.net.cmd({ type: 'deployStructures' }),
            });
        } else {
            ctx.actions.push({
                kind: 'primary', icon: 'ui.check', label: 'Закончить развёртывание',
                hint: spent ? 'спишется ' + spent + ' материи' : '',
                onClick: () => this.net.cmd({ type: 'finishDeploy' }),
            });
        }
    }

    // --- the nested production of the Imperial Guard's «Массовое Производство»
    // The dominate ability is a deploy order produced by ONE chosen factory:
    // a minimum of two units of the same type, price minus one, into the
    // factory's own world. Two Guardsmen go for one supply token.
    panelGuardDeploy(s, ctx) {
        const me = Seat.of(s).me;
        const p = s.players[me];
        const order = s.order;
        const scope = DeployScope.of(order);
        const factory = scope.factory;
        const sys = factory ? Board.of(s).system(factory.system) : null;
        const area = sys && factory ? sys.areas.find(a => a.pos === factory.pos) : null;
        const worldName = area && area.world ? area.world.name : 'мир-производитель';
        const limit = FS_RULES.deployLimit(s, me, OrderContext.of(order).system);
        const spent = FS_RULES.spentOf(order);
        const purchases = Purchases.of(order).list;
        const faction = FS_CATALOG.faction(p.faction);
        const supply = (p.supply && p.supply.units) || {};
        const locked = scope.lockedType;
        const lockedDef = locked && faction ? faction.units.find(u => u.id === locked) : null;
        const lockedName = lockedDef ? lockedDef.name : locked;
        ctx.title = 'Массовое Производство';
        ctx.text = 'Фабрика выпускает отряды в свой мир. Минимум 2 отряда одного типа, каждый на 1 материи дешевле. 2 Гвардейца за 1 жетон запасов.';
        ctx.status = this.status || ('Фабрика: ' + worldName
            + ' · материя: ' + p.materiel
            + (spent ? ' · в приказе: ' + spent : '')
            + ' · куплено: ' + purchases.length + ' из ' + limit
            + (lockedName ? ' · тип: ' + lockedName : ''));
        // Полосы «Ваши жетоны» здесь нет: сколько отрядов осталось, написано на
        // самих войсках («9× Гвардейцы») прямо под этой строкой — два счёта
        // одного и того же только мешали читать панель.
        ctx.tokens = [];
        // The two ways of paying less — the same as in the deploy order.
        const opts = this.deployOpts = this.deployOpts || { cache: false, forgeKl: false };
        const face = PlayerEntity.of(s, me);
        const canCache = face.assetCount('cache') > 0;
        const canForge = face.assetCount('forge') > 0;
        if (!canCache) opts.cache = false;
        if (!canForge) opts.forgeKl = false;
        const cl = FS_RULES.commandLevel(s, me);
        // The pair deal: after the first Guardsman, every second one costs one
        // supply token instead of materiel — the price below already shows 0.
        const deal = OrderDeal.of(order);
        const dealUnit = (deal.supplyDeal && deal.supplyDeal.unit) || 'Гвардейца';
        const dealName = dealUnit.toLowerCase().replace(/а/g, '');
        const isDealUnit = def => deal.isSupplyPair(def);
        const dealNextFree = def => isDealUnit(def) && FS_RULES.dealBought(order) % 2 === 1;
        if (FS_RULES.unitsBought(order) < limit) {
            // «Массовое Производство» производит только наземные отряды и только
            // в мир, который их произвёл — космос это другой мир.
            for (const def of faction.units) {
                if (def.type === 'ship') continue;
                const n = supply[def.id] || 0;
                const pairSecond = dealNextFree(def);
                // The price the rules will charge: the panel never counts it itself.
                const cost = FS_RULES.unitPrice(s, me, def, { cache: opts.cache, pairMate: pairSecond });
                const kl = def.kl - (opts.forgeKl ? 1 : 0);
                const blockedByLock = !!locked && def.id !== locked;
                const blocked = blockedByLock || !n || p.materiel - spent < cost || kl > cl || (def.forge && !face.assetCount('forge'));
                const dealHint = isDealUnit(def) ? ' · каждая вторая пара: 1 жетон запасов' : '';
                ctx.actions.push({
                    kind: 'pick', icon: this.unitIcon(p.faction, def), unit: this.unitRef(p.faction, def), label: def.name, count: n,
                    hint: cost + ' материи · КЛ ' + Math.max(0, kl) + ' · бой ' + def.combat
                        + (def.forge ? ' · нужна кузница' : '') + dealHint
                        + (blockedByLock ? ' · другой тип' : ''),
                    enabled: !blocked,
                    selected: this.mode === 'placeUnit' && this.pending && this.pending.unit === def.id,
                    onClick: () => {
                        this.mode = 'placeUnit';
                        this.pending = { unit: def.id, def, cache: opts.cache, forgeKl: opts.forgeKl };
                        this.highlightPlace(def);
                        this.refresh();
                    },
                });
            }
            if (canCache) {
                ctx.actions.push({
                    kind: 'chip', icon: 'asset.materiel', label: 'Тайник: −2 материи',
                    hint: 'Тайников: ' + face.assetCount('cache'),
                    selected: opts.cache,
                    onClick: () => { opts.cache = !opts.cache; this.refresh(); },
                });
            }
            if (canForge) {
                ctx.actions.push({
                    kind: 'chip', icon: 'asset.materiel', label: 'Кузница: КЛ −1',
                    hint: 'Кузниц: ' + face.assetCount('forge'),
                    selected: opts.forgeKl,
                    onClick: () => { opts.forgeKl = !opts.forgeKl; this.refresh(); },
                });
            }
        }
        if (purchases.length) {
            ctx.actions.push({
                kind: 'chip', icon: 'ui.close', label: 'Снять последнюю покупку',
                hint: 'правый клик по фигуре — снять любую',
                onClick: () => this.net.cmd({ type: 'undoPurchase' }),
            });
        }
        const minOk = purchases.length === 0 || purchases.length >= 2;
        ctx.actions.push({
            kind: 'primary', icon: 'ui.check',
            label: purchases.length
                ? 'Закончить производство — спишется ' + spent + ' материи'
                : 'Закончить производство (без покупки)',
            enabled: minOk,
            hint: minOk ? '' : 'нужно минимум 2 отряда одного типа (сейчас ' + purchases.length + ')',
            onClick: () => this.net.cmd({ type: 'finishGuardDeploy' }),
        });
    }

    // --- the strategize order -------------------------------------------------
    // The areas of the active system where the piece may be placed.
    highlightPlace(def) {
        const s = this.state;
        const me = s ? Seat.of(s).me : null;
        if (!s || !this.canActNow()) { this.clearActionHighlights(); return; }
        const order = s.order;
        if (!order) { this.clearActionHighlights(); return; }
        const sys = Board.of(s).system(OrderContext.of(order).system);
        if (!sys) { this.clearActionHighlights(); return; }
        const scope = DeployScope.of(order);
        const list = [];
        // «Массовое Производство»: the ring is over the factory world; a ship
        // goes out into the void of the same system instead.
        if (PhasePlan.of(order).is('guardDeploy') && scope.factory) {
            const gsys = Board.of(s).system(scope.factory.system);
            if (!gsys) { FSView.highlight(this.view, []); return; }
            const rings = [];
            if (def && def.type === 'ship') {
                FSView.highlight(this.view, []);
                return;
            }
            const garea = gsys.areas.find(a => a.pos === scope.factory.pos);
            if (garea) {
                const p = FSView.areaPos(this.app, gsys, garea.pos, this.view.metrics);
                const h = this.app.location.terrain.heightAt(p.x, p.y);
                rings.push({ x: p.x, y: h + 14, z: p.y });
            }
            FSView.highlight(this.view, rings);
            return;
        }
        for (const area of sys.areas) {
            // Only the places where the piece may stand.
            const ok = def
                ? FS_RULES.canPlaceUnit(s, me, sys.id, area.pos, def).ok
                : FS_RULES.canPlaceStructure(s, me, sys.id, area.pos, {
                    allowOccupied: OrderDeal.of(order).occupiedStructure ? 'otherType' : false,
                    kind: this.pending && this.pending.structure,
                }).ok;
            if (!ok) continue;
            const p = FSView.areaPos(this.app, sys, area.pos, this.view.metrics);
            const h = this.app.location.terrain.heightAt(p.x, p.y);
            list.push({ x: p.x, y: h + 14, z: p.y });
        }
        FSView.highlight(this.view, list);
    }

    panelStrategize(s, ctx) {
        const me = Seat.of(s).me;
        const p = s.players[me];
        const order = s.order;
        ctx.title = 'Стратегия · улучшения';
        ctx.text = 'Купите одно боевое улучшение и одно улучшение приказа.';
        const level = FS_RULES.commandLevel(s, me);
        // The price of a card is the rule's, not the panel's: one discount
        // formula for the purchase, the refund and this screen.
        const costOf = c => FS_RULES.cardPrice(s, me, c);
        const noUnits = !order || (!OrderDeal.of(order).emptyStrategize
            && !FS_RULES.hasUnitsOrStructures(s, me, OrderContext.of(order).system));
        // The combat deck, card for card, in the same component as the hand of the
        // battle; the discard for a combat upgrade is two cards of the same name.
        const deckNames = FSUI.combatDeckKnown(p, true);
        const deckCounts = {};
        for (const n of deckNames) deckCounts[n] = (deckCounts[n] || 0) + 1;
        // The hand of the discard: one card per unique name — the pair of the
        // combat deck leaves as one piece (the upgrade replaces a pair).
        this.hand = [];
        const deckSeen = new Set();
        for (const n of deckNames) {
            if (deckSeen.has(n)) continue;
            deckSeen.add(n);
            const def = FS_CATALOG.card('combat', p.faction, n);
            const text = def ? [def.general, def.unit].filter(Boolean).join('\n') : '';
            this.hand.push({
                name: n,
                playable: true,
                count: deckCounts[n] || 1,
                icons: def && def.icons ? def.icons : {},
                text,
                general: def && def.general,
                unit: def && def.unit,
                onClick: (name => () => this.pickDeckPair(name))(n),
                pairPicked: this.pairPick === n,
            });
        }
        const pairValid = !!this.pairPick && (deckCounts[this.pairPick] || 0) >= 2;
        // Every upgrade card of the faction — buyable and locked, none hidden.
        // Command level from top to bottom, then the price, then the name.
        const byKl = (a, b) => (a.kl || 0) - (b.kl || 0) || (a.cost || 0) - (b.cost || 0) || String(a.name).localeCompare(String(b.name), 'ru');
        const combatUp = FS_CATALOG.upgradeCombatCards(p.faction).sort(byKl);
        const orderUp = FS_CATALOG.orderCards(p.faction).sort(byKl);
        const ownedOrder = new Set((p.upgrades || []).map(u => u.name));
        const mkRow = (c, kind) => {
            const cost = costOf(c);
            const owned = kind === 'order' ? ownedOrder.has(c.name) : (deckCounts[c.name] || 0) >= 2;
            const purchases = UpgradeOrder.of(order, me);
        const bought = kind === 'order' ? !!(purchases && purchases.orderCard) : !!(purchases && purchases.combat);
            let locked = null;
            let reason = '';
            if (owned) { locked = true; reason = 'Уже у вас'; }
            else if (bought) { locked = true; reason = kind === 'order' ? 'Принято в этом приказе' : 'Пара уже куплена'; }
            else if (c.kl > level) { locked = true; reason = 'Нужен КЛ ' + c.kl + ' (у вас ' + level + ')'; }
            else if (p.materiel < cost) { locked = true; reason = 'Не хватает материи (нужно ' + cost + ')'; }
            else if (noUnits) { locked = true; reason = 'Нет отрядов или построек в системе'; }
            const selected = !!(this.upgradeSel && this.upgradeSel.kind === kind && this.upgradeSel.name === c.name);
            return {
                kind, name: c.name, cost, kl: c.kl,
                text: kind === 'order' ? (c.text || '') : ((c.general && c.general !== '—' ? c.general + ' ' : '') + (c.unit || '')),
                general: kind === 'combat' ? (c.general || '') : undefined,
                unit: kind === 'combat' ? (c.unit || '') : undefined,
                icons: kind === 'combat' && c.icons ? c.icons : null,
                order: kind === 'order' ? c.order : null,
                locked: !!locked, reason, owned, selected,
                onClick: (name => () => this.pickUpgrade(kind, name))(c.name),
            };
        };
        ctx.upgrades = {
            combat: combatUp.map(c => mkRow(c, 'combat')),
            order: orderUp.map(c => mkRow(c, 'order')),
        };
        const sel = this.upgradeSel;
        const selRow = sel ? ctx.upgrades[sel.kind].find(r => r.name === sel.name) : null;
        if (this.upgradeSel && !selRow) this.upgradeSel = null;
        // «…» — всегда на экране, что делать на каждом шаге покупки.
        if (!selRow) {
            ctx.status = noUnits
                ? 'В активной системе нет ваших отрядов и построек — по правилам в этот ход улучшения не купить.'
                : 'Выберите карту улучшения выше (боевое и/или приказа — по одной каждой), затем подтвердите слева внизу.';
        } else if (selRow.locked) {
            ctx.status = selRow.reason ? selRow.reason + ' — эта карта сейчас недоступна.' : 'Эта карта сейчас недоступна.';
        } else if (selRow.kind === 'combat') {
            ctx.status = pairValid
                ? 'Карта выбрана, пара выбрана — жмите «Подтвердить выбор боевой карты» слева внизу.'
                : 'Боевое улучшение выбрано. Теперь выберите одну пару одинаковых карт вашей боевой колоды в нижней полосе.';
        } else {
            ctx.status = 'Улучшение приказа выбрано — жмите «Подтвердить выбор карты улучшения» слева внизу.';
        }
        // The big card slightly to the left of the panel.
        ctx.previewCard = selRow ? {
            kind: selRow.kind === 'order' ? 'Улучшение приказа' : 'Боевое улучшение',
            name: selRow.name, cost: selRow.cost, kl: selRow.kl, text: selRow.text,
            general: selRow.general, unit: selRow.unit,
            icons: selRow.icons, order: selRow.order, locked: selRow.locked, reason: selRow.reason,
        } : null;
        // The status line above says exactly what to do next — buy order.
        // The buttons of the bottom-left corner — always finishable.
        const boughtNow = UpgradeOrder.of(order, me);
        const combatBought = !!(boughtNow && boughtNow.combat);
        const orderBought = !!(boughtNow && boughtNow.orderCard);
        const combatName = combatBought && boughtNow.combatBuy ? boughtNow.combatBuy.card : null;
        const orderName = orderBought ? boughtNow.orderName : null;
        const selUsable = !!selRow && !selRow.locked && !noUnits;
        ctx.leftActions = [
            {
                icon: 'icon.att',
                kind: combatBought ? 'refund' : 'confirm',
                label: combatBought ? 'Отменить выбор боевой карты ' + combatName : 'Подтвердить выбор боевой карты',
                enabled: combatBought ? true : selUsable && !!selRow && selRow.kind === 'combat' && pairValid,
                onClick: () => this.confirmUpgrade('combat'),
            },
            {
                icon: 'order.strategize',
                kind: orderBought ? 'refund' : 'confirm',
                label: orderBought ? 'Отменить выбор карты ' + orderName : 'Подтвердить выбор карты улучшения',
                enabled: orderBought ? true : selUsable && !!selRow && selRow.kind === 'order',
                onClick: () => this.confirmUpgrade('order'),
            },
            {
                icon: 'ui.next',
                kind: 'primary',
                label: 'Закончить приказ Улучшение',
                // Either player of a coalition team ends the order.
                enabled: OrderContext.of(order).acts(me),
                onClick: () => this.net.cmd({ type: 'finishStrategize' }),
            },
        ];
    }

    // The purchase of the strategize order — the cards are never bought by a
    // bare click: the click only selects the card (item C), the button buys.
    pickUpgrade(kind, name) {
        const cur = this.upgradeSel;
        this.upgradeSel = (cur && cur.kind === kind && cur.name === name) ? null : { kind, name };
        this.refresh();
    }

    // The pair of the combat deck chosen for the discard — the player chooses.
    pickDeckPair(name) {
        this.pairPick = (this.pairPick === name ? null : name);
        this.refresh();
    }

    // Confirm or refund the purchase the player chose.
    confirmUpgrade(kind) {
        const s = this.state;
        const me = Seat.of(s).me;
        if (!s || !s.order || !OrderContext.of(s.order).isKind('strategize') || !OrderContext.of(s.order).acts(me)) return;
        const p = s.players[me];
        const bought = UpgradeOrder.of(s.order, me);
        if (kind === 'combat') {
            if (bought && bought.combat) {
                const card = bought.combatBuy ? bought.combatBuy.card : null;
                if (card) this.net.cmd({ type: 'refundUpgrade', kind: 'combat', card });
                this.upgradeSel = null;
                this.pairPick = null;
                this.refresh();
                return;
            }
            const sel = this.upgradeSel;
            if (!sel || sel.kind !== 'combat') return;
            const counts = {};
            for (const n of FSUI.combatDeckKnown(p, true)) counts[n] = (counts[n] || 0) + 1;
            if (!this.pairPick || (counts[this.pairPick] || 0) < 2) return;
            this.net.cmd({ type: 'buyUpgrade', kind: 'combat', card: sel.name, remove: this.pairPick });
            this.upgradeSel = null;
            this.pairPick = null;
            this.refresh();
            return;
        }
        if (kind === 'order') {
            if (bought && bought.orderCard) {
                const card = bought.orderName;
                if (card) this.net.cmd({ type: 'refundUpgrade', kind: 'order', card });
                this.upgradeSel = null;
                this.refresh();
                return;
            }
            const sel = this.upgradeSel;
            if (!sel || sel.kind !== 'order') return;
            this.net.cmd({ type: 'buyUpgrade', kind: 'order', card: sel.name });
            this.upgradeSel = null;
            this.refresh();
        }
    }

    panelDominate(s, ctx) {
        ctx.title = 'Доминирование';
        ctx.text = 'Ресурсы получены. Способность фракции применять не обязательно.';
        // The faction ability is the point of the Dominate order — print it in the panel.
        const tally = OrderTally.of(s.order);
        ctx.status = tally.ability ? 'Способность фракции: ' + tally.ability : 'Способность фракции: —';
        // What the order just gave — the same list the engine granted; printed as icons.
        const counts = {};
        for (const a of tally.gained) counts[a] = (counts[a] || 0) + 1;
        const assetIcons = { forge: 'asset.forge', cache: 'asset.cache', reinforcement: 'order.event', prosperity: 'asset.prosperity' };
        const noteIcons = [];
        for (const key of ['forge', 'cache', 'reinforcement', 'prosperity']) {
            if (counts[key]) noteIcons.push({ icon: assetIcons[key], count: counts[key] });
        }
        ctx.note = 'После этого вы получите следующие жетоны:';
        ctx.noteIcons = noteIcons;
        // The prosperity: the player chooses the asset of his choice.
        for (let i = 0; i < tally.prosperity; i++) {
            for (const asset of ['forge', 'cache', 'reinforcement']) {
                ctx.actions.push({
                    label: 'Процветание: ' + FS_RULES.assetName(asset),
                    onClick: () => this.net.cmd({ type: 'takeProsperity', asset }),
                });
            }
        }
        if (tally.abilityResolved) {
            ctx.text = 'Фабрика перемещена. Можно применить подходящее улучшение приказа или закончить его.';
            ctx.actions.push({ label: 'Завершить приказ', onClick: () => this.net.cmd({ type: 'finishDominate' }) });
        } else {
            ctx.actions.push({
                label: 'Применить способность фракции',
                onClick: () => this.net.cmd({ type: 'finishDominate' }),
            });
            ctx.actions.push({
                label: 'Пропустить способность',
                onClick: () => this.net.cmd({ type: 'finishDominate', skip: true }),
            });
        }
    }

    // --- the refresh phase ----------------------------------------------------
    panelRefresh(s, ctx) {
        const me = Seat.of(s).me;
        const event = EventPhase.of(s);
        const p = s.players[me];
        ctx.title = 'Обновление';
        if (!event || !event.current) { ctx.text = 'События сыграны.'; return; }
        if (!event.isSeat(me)) {
            const player = s.players[event.seat] || {};
            const who = player.name || '—';
            const chosen = event.chosen || (event.card && event.card.name) || null;
            const stormOnly = !chosen && !!event.top;
            const publicName = chosen || event.top || null;
            if (!publicName) {
                // Another player's draw is private until he chooses a card.
                ctx.text = 'Ожидаем, пока ' + who + ' выберет карту события. Названия карт на руке скрыты до выбора.';
                ctx.status = 'Событие противника ещё не открыто.';
                return;
            }
            const detail = FS_CARDS.detail(publicName, player.faction, 'event');
            if (stormOnly) {
                ctx.text = 'Игрок ' + who + ' вскрыл «' + publicName + '» только для движения варп-шторма; способность карты не разыгрывается.';
                ctx.previewCard = Object.assign({}, detail, {
                    kind: 'СОБЫТИЕ · ВСКРЫТО ДЛЯ ШТОРМА — НЕ РАЗЫГРЫВАЕТСЯ',
                    okLabel: 'Открыта только для движения шторма',
                });
                ctx.status = event.stormMoved ? 'Шторм уже передвинут.' : 'Игрок ' + who + ' передвигает шторм по этой карте.';
                return;
            }
            ctx.text = 'Игрок ' + who + ' выбрал карту события «' + publicName + '».';
            ctx.previewCard = Object.assign({}, detail, {
                kind: (detail.kind || 'СОБЫТИЕ') + ' · ИГРАЕТ ' + who,
                okLabel: 'Открытое событие',
            });
            ctx.status = event.stormMoved ? 'Шторм передвинут; карта остаётся открытой.'
                : 'Сейчас ' + who + ' передвигает варп-шторм и разрешает событие.';
            return;
        }
        const card = event.card || event.top;
        // The hand of the moment: every drawn card with how many copies of it the
        // player holds — "2× Такая-то", the same shape as the token list.
        if (!event.chosen) {
            ctx.text = 'Выберите карту события из руки.';
            ctx.status = 'Выберите карту, чей эффект вы разыграете:' + (this.status ? ' ' + this.status : '');
            ctx.tokens = [
                { icon: 'order.strategize', label: 'Жетоны событий', count: event.drawn.length },
                { icon: 'asset.materiel', label: 'Материя', count: p.materiel },
            ];
            if (!event.drawn.length) {
                // Жетона развития на колоде нет: верхняя карта открывается ТОЛЬКО
                // для движения шторма — она не разыгрывается и возвращается в колоду.
                const topName = event.top;
                const topData = FS_CATALOG.card('events', p.faction, topName);
                ctx.text = 'Жетона развития на колоде событий нет. Верхняя карта колоды вскрывается для движения шторма: её эффект не разыгрывается, шторм обязан сдвинуться по её стрелкам.';
                ctx.status = 'Вскрыта карта: «' + (topName || '—') + '» — передвиньте шторм по её стрелкам.';
                const full = topName ? FS_CARDS.detail(topName, p.faction, 'event') : {};
                const wide = (ok, confirmLabel) => Object.assign({}, full, {
                    kind: 'СОБЫТИЕ · ВСКРЫТА ДЛЯ ШТОРМА — НЕ РАЗЫГРЫВАЕТСЯ',
                    okLabel: ok,
                    confirmLabel: confirmLabel || 'Понятно',
                });
                const modalItem = wide('Вернуть карту в колоду — дальше', 'Вернуть карту в колоду');
                // Саму карту видно СРАЗУ — до того, как сдвинут шторм, как любую карту.
                ctx.previewCard = Object.assign({}, full, {
                    kind: 'СОБЫТИЕ · ВСКРЫТА ДЛЯ ШТОРМА — НЕ РАЗЫГРЫВАЕТСЯ',
                    okLabel: 'Вскрыта для шторма',
                });
                ctx.handTitle = 'Карта вскрыта для шторма';
                ctx.hand = topName ? [{
                    icon: FSUI.eventCardIcon(topData && topData.type), count: 1, label: topName,
                    kind: 'ВСКРЫТА ДЛЯ ШТОРМА',
                    onClick: () => FSUI.showEventConfirm(wide('Понятно', 'Понятно'), () => this.refresh()),
                }] : [];
                const stormStepDone = event.stormMoved;
                const canMove = FS_RULES.stormOptions(s, me).length > 0;
                if (stormStepDone || !canMove) {
                    ctx.actions.push({
                        kind: 'primary', icon: 'ui.next', label: 'Вернуть карту в колоду — дальше',
                        enabled: true,
                        onClick: () => FSUI.showEventConfirm(modalItem, () => this.net.cmd({ type: 'resolveEvent' })),
                    });
                } else {
                    ctx.actions.push({
                        kind: 'primary', icon: 'ui.storm', label: 'Сначала сдвиньте шторм',
                        enabled: false,
                        onClick: () => this.refresh(),
                    });
                }
                return;
            }
            const counts = new Map();
            for (const name of event.drawn) counts.set(name, (counts.get(name) || 0) + 1);
            ctx.handTitle = 'Карты в руке';
            // Each compact candidate opens its complete card in a confirmation
            // modal. Only confirming sends the selected name to the rules engine.
            /** @type {any} */
            const choices = [...counts.entries()].map(([name, count]) => {
                const opt = FS_CARDS.option(name, p.faction, 'event');
                const detail = opt.detail || FS_CARDS.detail(name, p.faction, 'event');
                const type = detail.type || (FS_CATALOG.card('events', p.faction, name) || {}).type;
                return {
                    name, count, detail, type,
                    onClick: () => FSUI.showEventConfirm(Object.assign({}, detail, {
                        okLabel: 'Подтвердите выбор события',
                        confirmLabel: 'Выбрать событие',
                    }), () => this.net.cmd({ type: 'drawEvent', card: name })),
                };
            });
            // The small hand rows choose a candidate; the full card opens in a
            // confirmation modal and is not committed until that modal is accepted.
            // Do not render the former full-text scroll column underneath them.
            ctx.hand = choices.map(c => ({
                icon: FSUI.eventCardIcon(c.type),
                count: c.count, label: c.name, kind: c.type === 'scheme' ? 'ПЛАН · В РУКУ' : 'ТАКТИКА · СРАЗУ',
                onClick: c.onClick,
            }));
            return;
        }
        const data = FS_CATALOG.card('events', p.faction, event.chosen);
        const full = FS_CARDS.detail(event.chosen, p.faction, 'event');
        const eventModalItem = () => Object.assign({}, full, {
            kind: data && data.type === 'scheme' ? 'СОБЫТИЕ · ПЛАН' : 'СОБЫТИЕ · ТАКТИКА',
            okLabel: 'Карта события',
        });
        const confirmResolve = () => FSUI.showEventConfirm(eventModalItem(), () => this.net.cmd({ type: 'resolveEvent' }));
        const skipEvent = () => this.net.cmd({ type: 'resolveEvent', skip: true });
        ctx.text = full.text || '';
        ctx.previewCard = Object.assign({}, full, {
            kind: data && data.type === 'scheme' ? 'СОБЫТИЕ · ПЛАН' : 'СОБЫТИЕ · ТАКТИКА',
            okLabel: 'На руке',
        });
        // The storms move with the mouse on the board itself: no buttons here.
        const options = FS_RULES.stormOptions(s, me);
        const stormStepDone = event.stormMoved;
        const sel = (this.mode === 'storm' && this.pending && this.pending.storm) ? this.pending.storm : null;
        if (sel && !options.some(o => o.storm === sel)) { this.pending = null; this.mode = 'idle'; }
        if (stormStepDone) {
            this.mode = 'idle';
            this.pending = null;
            ctx.status = this.status || 'Шторм сдвинут — событие можно разыгрывать.';
            ctx.actions.push({
                kind: 'primary', icon: 'ui.next',
                label: 'Разыграть событие',
                enabled: true,
                onClick: confirmResolve,
            });
            ctx.actions.push({ kind: 'secondary', label: 'Не применять способность', onClick: skipEvent });
            return;
        }
        if (options.length) {
            if (this.pending && this.pending.storm) this.mode = 'storm';
            else this.mode = 'idle';
            ctx.status = this.pending && this.pending.storm
                ? 'Шторм выбран: щёлкните по зелёному призраку, куда его сдвинуть.'
                : 'Щёлкните по варп-шторму на поле, который вы хотите сдвинуть.';
            ctx.actions.push({
                kind: 'primary', icon: 'ui.next',
                label: 'Сначала сдвиньте шторм',
                enabled: false,
                onClick: () => this.refresh(),
            });
        } else {
            this.mode = 'idle';
            this.pending = null;
            ctx.status = this.status || 'Шторм не может сдвинуться ни в одну сторону — разыграйте событие.';
            ctx.actions.push({
                kind: 'primary', icon: 'ui.next',
                label: 'Разыграть событие',
                enabled: true,
                onClick: confirmResolve,
            });
            ctx.actions.push({ kind: 'secondary', label: 'Не применять способность', onClick: skipEvent });
        }
    }

    // --- the combat -----------------------------------------------------------
    //
    // A fight is played on the board itself, in the contested sector: the
    // miniatures stand where they are, the dice lie on the ground next to
    // them. This panel says only whose step it is and what can be pressed
    // now; the cards of the hand are the bar at the bottom of the screen.
    panelCombat(s, ctx, opts = {}) {
        const c = s.combat;
        const me = Seat.of(s).me;
        const side = CombatSides.sideOf(c, me);
        const other = CombatSides.foe(side);
        const nameOf = which => (s.players[CombatSides.seatOf(c, which)] || {}).name || '?';
        const names = [nameOf('attacker'), nameOf('defender')];
        const turn = CombatTurn.of(c);
        const cards = CombatCards.of(c);
        ctx.title = 'Бой · раунд ' + turn.round + ' из ' + turn.maxRounds;
        const sideOf = (id) => {
            const seat = CombatSides.seatOf(c, id);
            const p = s.players[seat] || {};
            const values = FS_RULES.combatValues(s, id);
            // The allies of a side are one name on the score: the fighter and his mate.
            const crew = CombatSides.seatsOf(c, id).map(x => (s.players[x] || {}).name || '?').join(' + ');
            /** @type {{att: number, def: number, morale: number}} */
            const none = { att: 0, def: 0, morale: 0 };
            // Played cards are public. Keep their whole printed face in the
            // battle score so the UI can reopen it after it leaves the hand.
            const played = cards.played(id).map(x => ({
                name: x.name,
                icons: (x.card && x.card.icons) || none,
                detail: FS_CARDS.detail(x.name, (x.card && x.card.faction) || p.faction, 'combat'),
                valuesOnly: !!x.valuesOnly,
            }));
            return {
                side: id, seat,
                name: crew || p.name || '?',
                color: p.color || FSView.factionColor(p.faction),
                faction: p.faction,
                dice: turn.dice(id).slice(),
                tokens: CombatCubes.of(c).values(id),
                reinforce: CombatTokens.of(c).used(id),
                cards: played,
                values,
                parts: FS_RULES.combatValuesParts(s, id),
                takes: FS_RULES.combatDamageFor(s, id),
                // combatDamageFor(side) is the damage the side SUFFERS; the
                // damage it deals to the opponent is the opponent's value.
                deals: FS_RULES.combatDamageFor(s, CombatSides.foe(id)),
                hand: FS_CARDS.combatHand(FS_RULES, s, c[id]).size(),
                closed: !!cards.chosen(id),
                // «Если вы — атакующий, подсмотрите карту оппонента»
                // («Скитарии-инфильтраторы»): the card of the other side this
                // player has seen this round. The state of the player carries it,
                // the panel of the opponent shows it — to him only.
                peeked: (id !== side && cards.peeked(me)) || null,
                mine: id === side,
            };
        };
        // The score of the fight only: the place is on the board, not in the panel.
        ctx.battle = {
            round: turn.round,
            maxRounds: turn.maxRounds,
            step: turn.step,
            mine: side,
            sides: [sideOf('attacker'), sideOf('defender')],
            names,
        };
        if (!side) {
            ctx.text = 'Вы смотрите этот бой.';
            return;
        }
        // A card/plan question suspends the combat step for both players. The
        // HUD and an inert hand remain visible, not damage/reinforce controls.
        if (opts.summaryOnly) {
            this.fillHand(s, side, false);
            return;
        }
        ctx.status = '';
        // The allies of a side name the fighter first; then only he plays.
        if (turn.step === 'pick-fighter') {
            this.fillHand(s, side, false);
            this.panelPickFighter(s, ctx, me);
            return;
        }
        if (!CombatSides.isFighter(c, me)) {
            this.fillHand(s, side, false);
            ctx.text = 'Бой ведёт ' + nameOf(side) + ' — ваш союзник. Вы воюете вместе с ним: ваши отряды в бою.';
            if (turn.is('retreat') && CombatOutcome.of(c).loserSeat === c[side]) ctx.text = 'Отступает ваша сторона: решает ' + nameOf(side) + '.';
            return;
        }
        // The hand is always at the bottom of the screen during the fight; a
        // card is playable only in the step of its side.
        this.fillHand(s, side, this.canPlayCard(s));
        switch (turn.step) {
            case 'reinforce-attacker':
            case 'reinforce-defender': {
                const whose = turn.side;
                if (whose !== side) { ctx.text = 'Подкрепления ставит ' + nameOf(whose) + '.'; return; }
                const have = PlayerEntity.of(s, me) ? PlayerEntity.of(s, me).assetCount('reinforcement') : 0;
                const max = Math.min(have, FS_RULES.maxReinforce(s, me, side));
                if (max <= 0) {
                    // The step needs no decision: no tokens are ever offered
                    // and the fight simply goes on. It is not even shown.
                    const key = BattleField.of(c).system + ':' + turn.round + ':' + turn.step;
                    ctx.text = CombatBans.of(c).forbidsReinforce(me, side)
                        ? 'План противника запрещает подкрепления.'
                        : have > 0 ? 'Подкреплению не за что устоять: в бою нет ваших отрядов.' : 'У вас нет жетонов подкрепления.';
                    if (this.autoReinforced !== key) {
                        this.autoReinforced = key;
                        const net = this.net;
                        setTimeout(() => net.cmd({ type: 'combat', action: 'reinforce', count: 0 }), 0);
                    }
                    return;
                }
                // The rule, as it is printed — attacker first, then defender,
                // a token is a command level zero unit standing with the
                // miniatures, at most as many as the units in the fight.
                ctx.text = 'Подкрепление. Атакующий размещает жетоны первым, затем защищающийся.';
                this.reinforcePick = Math.min(Math.max(0, this.reinforcePick || 0), max);
                ctx.counter = {
                    label: 'Отправлено подкрепления',
                    value: this.reinforcePick,
                    max,
                    have,
                    rule: 'Жетон подкрепления — это отряд командного уровня 0 вашей фракции: на мир ставится как наземный отряд, в пустоту — как корабль. Жетонов не может быть больше, чем ваших пластиковых отрядов в этом бою — бастион отрядом не считается. Жетон считается отрядом для всех целей, включая требования боевых карт; мораль он несёт по юниту КЛ 0; деморализованный жетон переворачивается; после боя все жетоны возвращаются в запас.',
                    onMinus: () => { this.reinforcePick = Math.max(0, (this.reinforcePick || 0) - 1); this.refresh(); },
                    onPlus: () => { this.reinforcePick = Math.min(max, (this.reinforcePick || 0) + 1); this.refresh(); },
                };
                ctx.actions.push({
                    kind: 'primary', icon: 'ui.next',
                    label: 'Начать бой',
                    enabled: true,
                    onClick: () => {
                        const n = this.reinforcePick || 0;
                        this.reinforcePick = 0;
                        this.net.cmd({ type: 'combat', action: 'reinforce', count: n });
                    },
                });
                return;
            }
            case 'choose-attacker':
            case 'choose-defender': {
                // Both players choose at the same time: the step names the side whose card is
                // awaited first, but the card of either side may be laid down now.
                if (this.canPlayCard(s)) {
                    ctx.text = cards.laid(other)
                        ? nameOf(other) + ' уже выбрал карту. Ваш ход: выберите карту.'
                        : 'Выберите карту: ' + nameOf(other) + ' выбирает одновременно с вами. Первой раскрывается карта атакующего.';
                } else if (cards.laid(side)) {
                    ctx.text = 'Ваша карта лежит на столе рубашкой вверх. Ждём выбор: ' + nameOf(other) + '.';
                } else {
                    ctx.text = 'Карту выбирает ' + nameOf(other) + '.';
                }
                ctx.status = '';
                return;
            }
            case 'damage-attacker':
            case 'damage-defender': {
                const whose = turn.side;
                // «Во время шага нанесения повреждений Вы назначаете урон
                // отрядам и бастионам противника» («Величие роя»): the step is
                // played by the owner of the card, not by the one who suffers.
                const assignSeat = CombatHooks.of(c).assignSeat(CombatSides.seatOf(c, whose));
                if (assignSeat !== me) {
                    const who2 = CombatSides.sideOf(c, assignSeat);
                    ctx.text = 'Урон распределяет ' + nameOf(who2) + '.';
                    return;
                }
                void side;
                // The damage belongs to the side of this step, even when the
                // opponent's card makes somebody else distribute it.
                const damage = FS_RULES.combatDamageFor(s, whose);
                // The fighters on the board take the damage; the mouse picks them.
                this.mode = 'damage';
                const preview = FS_RULES.damagePreview(s, whose, this.damageTargets);
                // The pieces the damage may reach, in a legal order — the routed
                // ones too, once the standing ones and the bastions have fallen.
                // Which of them may be clicked now depends on what is picked.
                const rows = FS_RULES.damageCandidates(s, whose, this.damageTargets).map(x => {
                    const row = preview.rows.find(r => r.id === x.id);
                    return {
                        id: x.id, name: x.name, health: x.health, morale: x.morale,
                        routed: x.routed, kind: x.kind, type: x.type,
                        unit: this.pieceUnitRef(s, x),
                        take: row ? row.take : 0,
                        destroyed: row ? row.destroyed : false,
                        demoralised: row ? !!row.routed && !row.destroyed : false,
                        first: x.id === preview.first,
                        selected: !!row,
                        pickable: !!x.pickable,
                    };
                });
                ctx.battle.damage = {
                    total: damage,
                    left: preview.left,
                    placed: preview.placed,
                    discarded: preview.discarded,
                    rows,
                };
                ctx.text = damage
                    ? 'Урон ' + damage + ': щёлкните по отрядам в области боя.'
                    : 'Щиты выдержали удар.';
                // The rest of the damage goes on to the routed units when nothing
                // else stands: the status says so, the buttons open up.
                const routedNext = preview.left > 0 && preview.next.length > 0
                    && preview.next.every(id => rows.some(r => r.id === id && r.routed));
                ctx.status = preview.needsFirst ? 'Выберите отряд или бастион, который должен получить урон первым.'
                    : preview.discarded ? 'Избыток урона потерян: ' + preview.discarded + '.'
                    : routedNext ? 'Остаток урона (' + preview.left + ') получают деморализованные отряды.'
                    : damage ? 'Осталось распределить: ' + preview.left : '';
                for (const row of rows) {
                    ctx.actions.push({
                        kind: 'pick', unit: row.unit,
                        icon: row.kind === 'structure' ? 'mark.bastion'
                            : row.unit ? this.unitIcon(row.unit.faction, row.unit.def)
                                : row.type === 'ship' ? 'mark.ship' : 'mark.ground',
                        label: row.name, count: String(row.health),
                        hint: (row.first ? 'Получает урон первым · ' : '')
                            + (row.destroyed ? 'Будет уничтожен'
                                : row.routed ? (row.selected || row.pickable || !preview.left ? 'Деморализован'
                                    : 'Деморализован · получит урон, когда остальные падут')
                                : (row.demoralised ? 'Будет деморализован' : 'В строю'))
                            + (!row.selected && !row.pickable && !preview.left && damage ? ' · урон уже распределён' : ''),
                        selected: row.selected,
                        enabled: row.selected || row.pickable,
                        onClick: () => this.toggleDamage(row.id),
                    });
                }
                {
                    // A card may prevent all units from taking damage; in that
                    // case there are no targets and the step can still end. The
                    // routed units count too: while damage is left and a piece
                    // may still take it, the step is not over.
                    const ready = !preview.needsFirst && (preview.left === 0 || !preview.next.length);
                    ctx.actions.push({
                        kind: 'primary', icon: 'mark.damage',
                        label: damage ? (ready ? 'Принять урон' : 'Разложите урон (осталось ' + preview.left + ')')
                            : 'Щиты выдержали — дальше',
                        enabled: ready,
                        onClick: () => {
                            if (!ready) {
                                this.status = preview.needsFirst ? 'Выберите цель, которая получает урон первой.'
                                    : 'Осталось распределить ' + preview.left + ' урона.';
                                this.refresh();
                                return;
                            }
                            this.net.cmd({ type: 'combat', action: 'damage', targets: this.damageTargets.slice() });
                            this.damageTargets = [];
                            this.mode = 'idle';
                        },
                    });
                }
                return;
            }
            case 'retreat': {
                if (!CombatOutcome.of(c).lostBy(me)) { ctx.text = 'Проигравший отступает.'; return; }
                // The areas the rules allow are named by the engine; the player picks
                // one on the board — each of them wears a ring — or in the list.
                this.mode = 'retreat';
                const areas = FS_RULES.retreatTargets(s, me);
                this.markRetreat(s, areas);
                ctx.status = areas.length ? 'Куда отойти — на карте, в подсвеченную область.' : 'Отходить некуда: отряды гибнут.';
                ctx.text = areas.length ? 'Отступление: щёлкните по области, обведённой кольцом на доске.' : 'Области для отступления нет.';
                for (const a of areas) {
                    ctx.actions.push({
                        kind: 'pick', icon: 'ui.retreat', label: this.areaCaption(s, a),
                        hint: this.retreatHint(s, me, a),
                        onClick: () => this.net.cmd({ type: 'combat', action: 'retreat', target: a }),
                    });
                }
                if (!areas.length) {
                    ctx.actions.push({
                        kind: 'primary', icon: 'ui.retreat', label: 'Отступать некуда',
                        onClick: () => this.net.cmd({ type: 'combat', action: 'retreat' }),
                    });
                }
                return;
            }
            default:
                return;
        }
    }

    /**
     * Two allies stand on one side of the battle: one of them lays the cards. The
     * players of a 2×2 party agree between themselves — whoever clicks first leads;
     * in a coalition the first player of the team names the fighter.
     */
    panelPickFighter(s, ctx, me) {
        const c = s.combat;
        const pick = (c.pick || []).find(p => p.seats.includes(me));
        const nameOf = seat => (s.players[seat] || {}).name || '?';
        if (!pick) { ctx.text = 'Союзники на другой стороне выбирают, кто из них ведёт бой.'; return; }
        const mates = pick.seats.filter(x => x !== me);
        if (!FS_RULES.pickDeciders(pick).includes(me)) {
            ctx.text = 'Кто ведёт бой, решает ' + nameOf(pick.decider) + ' — первый игрок вашей команды.';
            return;
        }
        ctx.text = 'Вы и ' + mates.map(nameOf).join(', ') + ' стоите в области боя одной стороной. '
            + 'Кто кладёт боевые карты и назначает урон?';
        ctx.status = pick.decider === null ? 'Решает тот, кто нажмёт первым.' : '';
        ctx.actions.push({
            kind: 'primary', icon: 'ui.next', label: 'Вести бой самому',
            onClick: () => this.net.cmd({ type: 'combat', action: 'fighter', side: pick.side, seat: me }),
        });
        for (const mate of mates) {
            ctx.actions.push({
                kind: 'secondary', label: 'Пусть ведёт ' + nameOf(mate),
                onClick: () => this.net.cmd({ type: 'combat', action: 'fighter', side: pick.side, seat: mate }),
            });
        }
    }

    // The token that is on top of the pile of a system: only this one resolves.
    topOrderOf(s, systemId) {
        return s && s.systems ? Board.of(s).topOrder(systemId) : null;
    }

    // The card of the hand may be laid down while this side still owes its card.
    canPlayCard(s) {
        const me = Seat.of(s).me;
        const c = s && s.combat;
        if (!c) return false;
        const mine = CombatSides.sideOf(c, me);
        if (!mine || !CombatSides.isFighter(c, me)) return false;
        // Both players choose at the same time: a card may be laid down while none of this
        // side lies on the table and the hand is not empty — whichever side the step names.
        return CombatTurn.of(c).choosing && FS_RULES.cardOwed(s, mine);
    }

    // The clicked piece of the damage: it joins or leaves the group that takes it.
    toggleDamage(id) {
        const i = this.damageTargets.indexOf(id);
        if (i >= 0) this.damageTargets.splice(i, 1);
        else {
            const s = this.state;
            const c = s && s.combat;
            const whose = c && CombatTurn.of(c).is('damage-attacker') ? 'attacker'
                : c && CombatTurn.of(c).is('damage-defender') ? 'defender' : null;
            if (whose) {
                // A routed unit takes damage only when no unrouted unit and no
                // bastion is left: the click on it is refused with the reason,
                // not swallowed in silence.
                const preview = FS_RULES.damagePreview(s, whose, this.damageTargets);
                if (preview.left > 0 && !preview.next.includes(id)) {
                    const piece = FS_RULES.damagePieces(s, whose).find(p => p.id === id);
                    this.status = piece && piece.routed
                        ? 'Деморализованный отряд получает урон, только когда все остальные отряды и бастионы пали.'
                        : preview.needsFirst ? 'Сначала выберите цель, которая получает урон первой.'
                        : 'Этот отряд урон сейчас не получает.';
                    this.refresh();
                    return;
                }
            }
            this.damageTargets.push(id);
        }
        this.status = '';
        this.refresh();
    }

    // The hand at the bottom of the screen: the combat cards, each with its icons.
    fillHand(s, side, mine) {
        const me = Seat.of(s).me;
        const c = s.combat;
        if (!c) { this.hand = []; return; }
        const hand = FS_CARDS.combatHand(FS_RULES, s, c[side]).cards();
        const faction = s.players[me] ? s.players[me].faction : '';
        this.hand = hand.map((name, index) => {
            const data = FS_CATALOG.card('combat', faction, name);
            const text = data ? [data.general, data.unit].filter(Boolean).join('\n') : '';
            return {
                index, name,
                icons: (data && data.icons) || {},
                // The card is drawn from the two panels of the real thing — the
                // markup of the data never reaches the screen.
                general: data && data.general,
                unit: data && data.unit,
                text,
                playable: !!mine,
            };
        });
    }

    // The end of a test battle: the field is free for the next one.
    panelTestBattle(s, ctx) {
        const test = BattleTest.of(s);
        const t = test.battle || {};
        const foe = s.players[t.defender != null ? t.defender : 1];
        const attacker = s.players[t.attacker != null ? t.attacker : 0];
        ctx.title = 'Тестовый бой окончен';
        ctx.text = (t.kind === 'space' ? 'Космический' : 'Наземный') + ' бой в системе '
            + ((Board.of(s).system(t.system) || {}).tile || '?')
            + ': ' + (attacker ? attacker.name : '—') + ' против ' + (foe ? foe.name : '—') + '.';
        ctx.status = GameLog.of(s).text;
        ctx.actions.push({
            kind: 'primary', icon: 'ui.redo', label: 'Ещё бой',
            onClick: () => this.net.cmd({ type: 'rematchBattle' }),
        });
        ctx.actions.push({
            kind: 'secondary', label: 'Другой тест (обновить страницу)',
            onClick: () => { if (typeof location !== 'undefined') location.reload(); },
        });
    }

    // The areas a defeated player may retreat to: the areas around the place
    // of the combat — the same system and the neighbouring ones.
    retreatAreas(s, c) {
        void c;
        return FS_RULES.retreatTargets(s, Seat.of(s).me);
    }

    // The name of an area as the lists show it: the system (its tile) and the world that
    // lies there — or «пустота». Not the bare code of the sector.
    areaCaption(s, area) {
        const sys = Board.of(s).system(area.system);
        const found = sys && sys.areas.find(a => a.pos === area.pos);
        return (sys ? sys.tile : area.system) + ' — ' + (found && found.world ? found.world.name : 'пустота');
    }

    // The rings of a list of areas: one on the face of each world (or in each void) — the
    // same rings an «areas» question lights.
    areaRings(s, list) {
        const out = [];
        for (const area of list || []) {
            const sys = Board.of(s).system(area.system);
            if (!sys) continue;
            const disc = FSView.discAt(this.app, sys, area.pos, this.view.metrics);
            out.push({ x: disc.x, y: disc.y + 2, z: disc.z });
        }
        return out;
    }

    // «Ваша область» or «Ничья область»: what the retreat puts the units under.
    retreatHint(s, me, area) {
        return FS_RULES.areaState(s, me, area.system, area.pos) === 'friendly'
            ? 'Отступить сюда: ваша область' : 'Отступить сюда: никем не контролируется';
    }

    // The retreat is chosen on the board: every area the units may go to wears a ring for
    // as long as the step lasts (`syncRetreatRings` takes them off).
    markRetreat(s, areas) {
        if (!this.canActNow()) { this.clearActionHighlights(); return; }
        if (!this.view || !this.view.metrics) return;
        FSView.highlight(this.view, this.areaRings(s, areas));
        this.retreatMarked = true;
    }

    // The rings of the retreat live exactly as long as the retreat step does.
    syncRetreatRings(s) {
        if (!this.retreatMarked) return;
        if (s && s.combat && CombatTurn.of(s.combat).is('retreat')) return;
        this.retreatMarked = false;
        FSView.clearHighlights(this.view);
    }

    // Reinforcement slots are units too, but they live in combat rather than
    // state.units. Resolve only live, canonical IDs on one of the two sides.
    questionToken(s, id) {
        const c = s && s.combat;
        if (!c || typeof id !== 'string') return null;
        for (const side of ['attacker', 'defender']) {
            const index = FS_RULES.reinforceTokenIndex(s, side, id);
            if (index >= 0 && id === 'reinforce-' + side + '-' + index) {
                return { id, side, index, questionToken: true, def: FS_RULES.reinforceTokenDef(s, side) };
            }
        }
        return null;
    }

    // A destroyed piece has no board model or live token, but «Уклонение»
    // still offers it in the list. Older interrupted saves keep the same record
    // inside the pending step instead of on the question.
    questionFallen(s, id) {
        const pending = s && s.pending, q = pending && pending.question;
        if (!q || q.op !== 'restoreFallenOffer' || !(q.options || []).includes(id)) return null;
        const step = (pending.steps || [])[pending.index] || {};
        const rec = (q.fallen || (step.plan && step.plan.candidates) || []).find(x => x.id === id);
        if (!rec || !rec.destroyed) return null;
        return {
            id, questionFallen: true, questionToken: !!rec.tokenSide, index: rec.tokenIndex,
            def: FS_RULES.unitDef(s, rec.seat, rec.def),
        };
    }

    // The units / structures / sectors a pending effect can touch are lit on
    // the board: the player clicks the models themselves, not a list in the panel.
    updateQuestionMarkers() {
        const s = this.state;
        if (!this.canActNow()) {
            FSView.showSelection(this.app, this.view, []);
            this.clearActionHighlights();
            return;
        }
        if (!s || !s.pending) {
            FSView.showSelection(this.app, this.view, []);
            FSView.clearHighlights(this.view);
            return;
        }
        const q = s.pending.question || {};
        // Units: a ring under every one the effect may take.
        const rings = [];
        if (q.kind === 'units') {
            const structures = [];
            for (const id of q.options || []) {
                const pos = this.view.unitPositions && this.view.unitPositions.get(id);
                if (pos) rings.push({ x: pos.x, y: pos.y, z: pos.z, color: '#7df0a1' });
                const token = this.questionToken(s, id);
                const anchor = token && (this.view.reinforceAnchors || []).find(a => a.side === token.side && a.index === token.index);
                if (anchor) rings.push({ x: anchor.x, y: anchor.y, z: anchor.z, color: '#7df0a1' });
                const st = (s.structures || []).find(x => x.id === id);
                const sys = st && Board.of(s).system(st.system);
                if (sys) {
                    const disc = FSView.discAt(this.app, sys, st.area, this.view.metrics);
                    structures.push({ x: disc.x, y: disc.y + 2, z: disc.z });
                }
            }
            FSView.showSelection(this.app, this.view, rings);
            FSView.highlight(this.view, structures);
            return;
        }
        // Dice: a ring under every die the question offers, and a golden one under
        // the dice already ticked — the choice is seen where the dice lie.
        if (q.kind === 'dice') {
            const must = s.pending.answerSeat === undefined ? s.pending.seat : s.pending.answerSeat;
            const side = q.diceSide || (s.combat && CombatSides.sideOf(s.combat, must));
            const ticked = this.effectPick || [];
            const dice = [];
            // Only the player who answers sees the offer lit; the others just wait.
            for (const i of must === Seat.of(s).me ? (q.options || []) : []) {
                const at = this.view.diePositions && this.view.diePositions.get(side + ':' + i);
                if (at) dice.push({ x: at.x, y: at.y, z: at.z, size: 22, color: ticked.includes(i) ? '#ffd36b' : '#7df0a1' });
            }
            FSView.showSelection(this.app, this.view, dice);
            FSView.highlight(this.view, []);
            return;
        }
        FSView.showSelection(this.app, this.view, []);
        const hl = [];
        // Structures and sectors: a ring on the spot they stand on / lie in.
        if (q.kind === 'structures') {
            for (const id of q.options || []) {
                const st = (s.structures || []).find(x => x.id === id);
                if (!st) continue;
                const sys = Board.of(s).system(st.system);
                if (!sys) continue;
                const disc = FSView.discAt(this.app, sys, st.area, this.view.metrics);
                hl.push({ x: disc.x, y: disc.y + 2, z: disc.z });
            }
        } else if (q.kind === 'areas') {
            hl.push(...this.areaRings(s, q.options));
        } else if (q.kind === 'systems') {
            for (const id of q.options || []) {
                const sys = Board.of(s).system(id);
                if (!sys) continue;
                const p = FSView.tilePos(this.app, sys, this.view.metrics);
                hl.push({ x: p.x, y: this.app.location.terrain.heightAt(p.x, p.y) + 8, z: p.y });
            }
        }
        FSView.highlight(this.view, hl);
    }

    // A click on the board answers the pending effect: units, structures,
    // areas and systems are all picked with the mouse; the panel list is a fallback.
    questionClick(meta) {
        const s = this.state;
        const me = Seat.of(s).me;
        const pending = s.pending;
        const q = pending && pending.question;
        if (!q) return false;
        const seat = pending.answerSeat === undefined ? pending.seat : pending.answerSeat;
        if (seat !== me) return false;      // ждём не нас
        const send = answer => {
            this.net.cmd({ type: 'effect', answer });
            this.effectPick = [];
            this.effectDie = null;
        };
        if (q.kind === 'units' && (meta.fs === 'unit' || meta.fs === 'structure' || (meta.fs === 'token' && meta.reinforce))) {
            const id = meta.fs === 'structure' ? meta.structure : (meta.fs === 'token' ? meta.reinforceId : meta.unit);
            if (meta.fs === 'token') {
                const token = this.questionToken(s, id);
                if (!token || token.side !== meta.side || !BattleField.of(s.combat).is(meta.system, meta.pos)) {
                    this.status = 'Эта цель не подходит.'; this.refresh(); return true;
                }
            }
            if (!(q.options || []).includes(id)) { this.status = 'Эта цель не подходит.'; this.refresh(); return true; }
            // A click answers only a question for exactly one unit. Several
            // units, or «любое количество», are ticked and confirmed with the
            // button — the first click must not spend the effect.
            if (FS_EFFECTS.unitAnswerIsClick(pending)) { send({ units: [id] }); return true; }
            const n = q.n || 1;
            const list = (this.effectPick = this.effectPick || []);
            const i = list.indexOf(id);
            if (i >= 0) list.splice(i, 1);
            else if (list.length < n) list.push(id);
            else this.status = 'Можно выбрать не больше ' + n + '.';
            this.refresh();
            return true;
        }
        if (q.kind === 'structures' && meta.fs === 'structure') {
            const id = meta.structure;
            if (!(q.options || []).includes(id)) { this.status = 'Эту постройку выбрать нельзя.'; this.refresh(); return true; }
            send({ structure: id });
            return true;
        }
        if (q.kind === 'areas' && meta.fs === 'area') {
            const area = (q.options || []).find(a => a.system === meta.system && a.pos === meta.pos);
            if (!area) { this.status = 'Этот сектор не подходит.'; this.refresh(); return true; }
            send({ [q.answerKey || 'area']: area });
            return true;
        }
        if (q.kind === 'systems' && meta.fs === 'system') {
            const id = meta.system;
            if (!(q.options || []).includes(id)) { this.status = 'Эту систему выбрать нельзя.'; this.refresh(); return true; }
            send({ system: id });
            return true;
        }
        return false;
    }

    /**
     * A die is chosen — in the list of the panel or on the board. One rule
     * (FS_EFFECTS.diceAnswer): a question for exactly one die is answered by
     * the click itself; any other — several dice, «до двух», «любое количество»
     * — only ticks the die, and the answer goes with the button.
     */
    chooseDie(pending, index) {
        const rule = FS_EFFECTS.diceAnswer(pending);
        if (!rule.multi) {
            this.net.cmd({ type: 'effect', answer: { dice: [index] } });
            this.effectPick = [];
            this.effectDie = null;
            return;
        }
        const picks = this.effectPick = this.effectPick || [];
        const at = picks.indexOf(index);
        if (at >= 0) picks.splice(at, 1);
        else if (picks.length < rule.n) picks.push(index);
        else this.status = 'Можно выбрать не больше ' + rule.n + '.';
        this.refresh();
    }

    // The question of the effect: the player chooses the units, the dice, the
    // card or the place. Everything else the engine did itself.
    panelQuestion(s, ctx) {
        const pending = s.pending;
        const q = pending.question || {};
        const me = Seat.of(s).me;
        ctx.title = 'Эффект карты';
        ctx.status = '';
        const must = pending.answerSeat === undefined ? pending.seat : pending.answerSeat;
        if (must !== me) {
            const who = s.players[must] ? s.players[must].name : '—';
            ctx.richText = q.text || 'Карта требует решения.';
            ctx.status = 'Решает ' + who + '. Ждём.';
            return;
        }
        ctx.richText = q.privateText || q.text || 'Выберите.';
        const send = answer => {
            this.net.cmd({ type: 'effect', answer });
            this.effectPick = [];
            this.effectDie = null;
        };
        switch (q.kind) {
            case 'units': {
                // Some effects offer structures or reinforcement slots as units.
                const targets = q.options.map(id => s.units.find(u => u.id === id)
                    || s.structures.find(st => st.id === id) || this.questionToken(s, id) || this.questionFallen(s, id)).filter(Boolean);
                const hasStructure = targets.some(x => s.structures.some(st => st.id === x.id));
                const required = FS_EFFECTS.unitSelectionMode(pending) === true;
                ctx.status = required ? 'Выберите все требуемые отряды на доске или в списке.'
                    : (q.op === 'restoreFallenOffer' ? 'Выберите отряды на доске или в списке; уничтоженные — в списке.'
                        : (hasStructure ? 'Выберите отряд или постройку на доске или в списке.'
                            : 'Щёлкните по отряду на доске — или по строке слева.'));
                this.effectPick = this.effectPick || [];
                for (const target of targets) {
                    const structure = s.structures.find(st => st.id === target.id);
                    const def = structure ? null : (target.questionToken || target.questionFallen ? target.def : FS_RULES.unitOf(s, target));
                    const label = target.questionToken
                        ? (target.questionFallen ? 'Уничтожено подкрепление: ' : 'Подкрепление: ')
                            + (def ? def.name : 'отряд') + ' №' + (target.index + 1)
                        : (target.questionFallen ? 'Уничтожен: ' + (def ? def.name : target.id)
                            : (structure ? FS_RULES.structureName(structure.type, structure.shared) : (def ? def.name : target.id)));
                    const unitRef = structure ? null : this.unitRef(target.faction || (s.players[target.seat] || {}).faction, def);
                    ctx.actions.push({
                        kind: 'pick', unit: unitRef,
                        icon: structure ? this.structureIcon(structure.type) : (unitRef ? this.unitIcon(unitRef.faction, def)
                            : (def && def.type === 'ship' ? 'mark.ship' : 'mark.ground')),
                        label,
                        selected: this.effectPick.indexOf(target.id) >= 0,
                        onClick: () => {
                            const i = this.effectPick.indexOf(target.id);
                            if (i >= 0) this.effectPick.splice(i, 1);
                            else if (this.effectPick.length < (q.n || 1)) this.effectPick.push(target.id);
                            this.refresh();
                        },
                    });
                }
                ctx.actions.push({
                    kind: 'primary',
                    label: 'Применить (' + this.effectPick.length + '/' + q.n + ')',
                    enabled: !required || this.effectPick.length === q.n,
                    onClick: () => send({ units: this.effectPick.slice(0, q.n) }),
                });
                return;
            }
            case 'dice':
            case 'diceFace': {
                const combat = s.combat;
                const dSide = q.diceSide || (combat && CombatSides.sideOf(combat, must));
                const strike = q.diceSource === 'strike' && s.order ? StrikePlan.of(s.order).planned : null;
                const dice = strike ? (strike.pool || []) : (combat ? CombatTurn.of(combat).dice(dSide) : []);
                // The die of a dieFace question: the face is the second choice.
                const picked = q.kind === 'diceFace' ? this.effectDie : null;
                if (picked !== null && picked !== undefined) {
                    for (const face of ['att', 'def', 'morale']) {
                        ctx.actions.push({
                            label: 'Грань: ' + (face === 'att' ? 'атака' : face === 'def' ? 'оборона' : 'мораль'),
                            onClick: () => send({ dice: [picked], face }),
                        });
                    }
                    return;
                }
                // One rule for the list here and for a click on a die of the board:
                // a question for several dice, or one that lets the player stop
                // early, is ticked and confirmed; only a question for exactly one
                // die is answered by the click itself.
                const rule = FS_EFFECTS.diceAnswer(pending);
                const multi = rule.multi && q.kind === 'dice';
                this.effectPick = this.effectPick || [];
                for (const i of q.options) {
                    const d = dice[i];
                    // The face of the die is its icon, drawn as the game draws it.
                    ctx.actions.push({
                        kind: 'pick',
                        icon: { att: 'die.att', def: 'die.def', morale: 'die.morale' }[d] || 'die.blank',
                        label: 'Кубик ' + (i + 1),
                        selected: multi && this.effectPick.includes(i),
                        onClick: () => {
                            if (q.kind === 'diceFace') {
                                this.effectDie = i;
                                this.refresh();
                                return;
                            }
                            this.chooseDie(pending, i);
                        },
                    });
                }
                if (multi) {
                    const verbs = DICE_VERBS[q.op] || DICE_VERBS.default;
                    const k = this.effectPick.length;
                    ctx.actions.push({
                        kind: 'primary',
                        label: rule.any && !k ? verbs[1] : verbs[0] + ' (' + k + '/' + rule.n + ')',
                        enabled: rule.any || k === rule.n,
                        onClick: () => send({ dice: this.effectPick.slice() }),
                    });
                }
                return;
            }
            case 'scheme': {
                for (const name of q.options) {
                    ctx.actions.push({
                        kind: 'pick',
                        label: 'Сбросить: ' + name,
                        onClick: () => send({ choice: q.options.indexOf(name) }),
                    });
                }
                ctx.actions.push({ kind: 'secondary', label: 'Не сбрасывать план', onClick: () => send({ no: true }) });
                return;
            }
            case 'face': {
                const combat = s.combat;
                const dSide = q.diceSide || (combat && CombatSides.sideOf(combat, must));
                const dice = combat ? CombatTurn.of(combat).live(dSide) : [];
                const faces = ['att', 'def', 'morale', 'blank'];
                for (const face of faces) {
                    const count = dice.filter(d => d === face).length;
                    if (!count) continue;
                    ctx.actions.push({
                        kind: 'pick',
                        label: (face === 'att' ? 'атака' : face === 'def' ? 'оборона' : face === 'morale' ? 'мораль' : 'пусто') + ' (' + count + ')',
                        onClick: () => send({ face }),
                    });
                }
                return;
            }
            case 'foes': {
                for (const seat of q.options) {
                    const p = s.players.find(x => x.seat === seat);
                    ctx.actions.push({
                        kind: 'pick',
                        label: p ? p.name : ('Игрок ' + (seat + 1)),
                        onClick: () => send({ foe: seat }),
                    });
                }
                return;
            }
            case 'assets':
            case 'assetType': {
                for (const kind of q.options) {
                    ctx.actions.push({
                        kind: 'pick',
                        label: 'Жетон: ' + FS_RULES.assetName(kind),
                        onClick: () => send({ asset: kind }),
                    });
                }
                return;
            }
            case 'structures': {
                ctx.status = 'Щёлкните по постройке на доске — или по строке слева.';
                for (const id of q.options) {
                    const st = s.structures.find(x => x.id === id);
                    ctx.actions.push({
                        kind: 'pick',
                        label: st ? FS_RULES.structureName(st.type, st.shared) : id,
                        onClick: () => send({ structure: id }),
                    });
                }
                return;
            }
            case 'structureTypes': {
                for (const t of q.options) {
                    ctx.actions.push({
                        kind: 'pick',
                        label: FS_RULES.structureName(t),
                        onClick: () => send({ type: t }),
                    });
                }
                return;
            }
            case 'cards': {
                // Every card-interacting event prints every candidate in full.
                // The catalogue knows the faction and the kind of the question;
                // `card` in the answer remains the plain name the rules expect.
                const faction = (s.players[must] || s.players[0] || {}).faction || '';
                const hint = (q.op === 'buyAnyUpgrade' || q.op === 'buyAnyUpgradeReplace')
                    ? '' : (q.op === 'playEvent' || q.op === 'chooseEventAbility'
                        || q.op === 'lookEvents' ? 'event' : (q.kind2 === 'order' ? 'order' : 'combat'));
                const unique = [...new Set(q.options || [])];
                // «Философия войны» may exchange any number of pairs, including
                // zero. Select them together before choosing each replacement.
                const multi = q.op === 'swapCombatCards';
                this.effectPick = this.effectPick || [];
                /** @type {any} */
                const choices = unique.map(name => {
                    const opt = FS_CARDS.option(name, faction,
                        q.kind2 || (hint === 'event' ? 'event' : hint));
                    return {
                        name: opt.name,
                        detail: opt.detail,
                        hint: opt.hint,
                        selected: multi && this.effectPick.includes(name),
                        onClick: () => {
                            if (multi) {
                                const index = this.effectPick.indexOf(name);
                                if (index >= 0) this.effectPick.splice(index, 1);
                                else this.effectPick.push(name);
                                this.refresh();
                            } else send(q.op === 'buyUpgradeReplace' || q.op === 'buyAnyUpgradeReplace'
                                ? { card: q.card, remove: name }
                                : { card: name });
                        },
                    };
                });
                choices.title = q.text || 'Выберите карту';
                ctx.cardChoices = choices;
                // A compact fallback keeps tiny/headless DOM shells functional.
                for (const c of choices) ctx.actions.push({
                    kind: 'pick', label: c.name, hint: c.hint, selected: c.selected, onClick: c.onClick,
                });
                if (multi) ctx.actions.push({
                    kind: 'primary', label: 'Заменить (' + this.effectPick.length + '/' + unique.length + ')',
                    onClick: () => send({ cards: this.effectPick.slice() }),
                });
                return;
            }
            case 'areas': {
                ctx.status = 'Щёлкните по сектору на доске — или по строке слева.';
                for (const area of q.options) {
                    ctx.actions.push({
                        kind: 'pick',
                        label: this.areaCaption(s, area),
                        onClick: () => send({ [q.answerKey || 'area']: area }),
                    });
                }
                return;
            }
            case 'systems': {
                ctx.status = 'Щёлкните по системе на доске — или по строке слева.';
                for (const id of q.options) {
                    const sys = Board.of(s).system(id);
                    ctx.actions.push({
                        kind: 'pick',
                        label: sys ? sys.tile : id,
                        onClick: () => send({ system: id }),
                    });
                }
                return;
            }
            case 'types': {
                const faction = FS_CATALOG.faction(s.players[me] ? s.players[me].faction : '');
                for (const id of q.options) {
                    const def = faction ? faction.units.find(u => u.id === id) : null;
                    ctx.actions.push({
                        kind: 'pick',
                        label: def ? def.name : id,
                        onClick: () => send({ type: id }),
                    });
                }
                return;
            }
            // The abilities of a combat card are optional: the owner of the card
            // decides about each of them («A player can choose not to resolve
            // one of his abilities»).
            case 'ability': {
                ctx.text = 'Способность карты: «' + (q.text || '') + '»';
                ctx.status = 'Применять её не обязательно.';
                ctx.actions.push({
                    kind: 'primary', icon: 'ui.check',
                    label: q.yes || 'Применить',
                    onClick: () => send({ yes: true }),
                });
                ctx.actions.push({
                    kind: 'secondary',
                    label: q.no || 'Пропустить',
                    onClick: () => send({ no: true }),
                });
                return;
            }
            case 'yesno': {
                if (q.op === 'resurrectOffer') {
                    ctx.actions.push({ kind: 'primary', label: 'Сбросить план', onClick: () => send({ yes: true }) });
                    ctx.actions.push({ kind: 'secondary', label: 'Не сбросить план', onClick: () => send({ no: true }) });
                    return;
                }
                if (q.op === 'avoid') {
                    ctx.actions.push({
                        kind: 'primary', icon: 'icon.morale',
                        label: 'Да — потратить кубик',
                        onClick: () => send({ dice: (q.options || []).slice(0, q.n || 1) }),
                    });
                    ctx.actions.push({
                        kind: 'secondary',
                        label: 'Нет — принять эффект',
                        onClick: () => send({ dice: [] }),
                    });
                } else {
                    ctx.actions.push({ kind: 'primary', label: 'Да', onClick: () => send({ yes: true }) });
                    ctx.actions.push({ kind: 'secondary', label: 'Нет', onClick: () => send({ no: true }) });
                }
                return;
            }
            case 'choice': {
                const faces = { att: 'атаки', def: 'обороны', morale: 'морали' };
                // The parser can give several gain options the *same* card
                // sentence as their ability. Name each simple branch by its
                // actual piece, including when another branch restores a unit.
                for (let i = 0; i < q.options.length; i++) {
                    const opt = q.options[i];
                    let label = typeof opt === 'string' ? opt : (opt && (opt.ability || opt.text))
                        ? String(opt.ability || opt.text).replace(/[,;:\s]+$/, '').slice(0, 90)
                        : ('Вариант ' + (i + 1));
                    let icon = null;
                    const randomDie = opt && opt.op === 'gainDie' && opt.kind === 'any';
                    const gain = opt && (opt.op === 'gainDie' || opt.op === 'gainToken')
                        && (faces[opt.kind] || randomDie) && !opt.per && !opt.cond && !opt.then && !opt.onlyIfFoeHas;
                    if (gain) {
                        const n = opt.n || 1;
                        const one = n % 10 === 1 && n % 100 !== 11;
                        const few = n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14);
                        const piece = opt.op === 'gainDie'
                            ? (one ? 'кубик' : few ? 'кубика' : 'кубиков')
                            : (one ? 'жетон' : few ? 'жетона' : 'жетонов');
                        label = n + ' ' + piece + ' ' + (randomDie ? 'с броском' : faces[opt.kind]);
                        icon = randomDie ? 'die.blank' : (opt.op === 'gainDie' ? 'die.' : 'token.') + opt.kind;
                    }
                    ctx.actions.push({
                        kind: 'pick', icon, label,
                        onClick: () => send({ choice: i }),
                    });
                }
                return;
            }
            default:
                ctx.text = 'Эффект применён.';
        }
    }

    // --- the pointer ----------------------------------------------------------
    //
    // The board answers the mouse: a click picks a piece or a sector, the rings
    // mark the picked pieces, the arrow shows the march and the plaques confirm
    // the placements right above the place itself.

    // Which mesh of the board may be clicked at all.
    pickable(mesh) {
        if (!mesh || mesh.isPickable === false || mesh.isVisible === false) return false;
        if (typeof mesh.isEnabled === 'function' && !mesh.isEnabled()) return false;
        return !!(mesh.metadata && mesh.metadata.fs);
    }

    // The sector a picked mesh belongs to.
    areaTarget(meta, point) {
        const s = this.state;
        if (!s || !meta || !meta.system) return null;
        if (meta.pos) return { system: meta.system, pos: meta.pos };
        const sys = Board.of(s).system(meta.system);
        if (!sys) return null;
        if (!point || !sys.areas.length) return { system: sys.id, pos: null };
        // The sector whose centre is the nearest to the point under the pointer.
        let best = null;
        for (const area of sys.areas) {
            const p = FSView.areaPos(this.app, sys, area.pos, this.view.metrics);
            const d = Math.hypot(point.x - p.x, point.z - p.y);
            if (!best || d < best.d) best = { pos: area.pos, d };
        }
        return { system: sys.id, pos: best ? best.pos : null };
    }

    onHover(px, py) {
        const s = this.state;
        if (!s) return;
        const scene = this.view.scene;
        if (!scene || typeof scene.pick !== 'function') return;
        const pick = scene.pick(px, py, m => this.pickable(m));
        const target = pick && pick.hit && pick.pickedMesh ? this.areaTarget(pick.pickedMesh.metadata, pick.pickedPoint) : null;
        const same = (target && this.hover && target.system === this.hover.system && target.pos === this.hover.pos)
            || (!target && !this.hover);
        if (same) return;
        this.hover = target;
        this.updateArrow();
    }

    // --- what is picked on the board ------------------------------------------

    me() {
        const s = this.state;
        const me = Seat.of(s).me;
        return s ? s.players[me] : null;
    }

    // The printed badge of a catalogue unit. Keep the generic silhouette as a
    // fallback for headless rules tests that do not load the vector icons.
    structureIcon(type) {
        return (typeof FSIcons !== 'undefined' && FSIcons.structureIcon) ? FSIcons.structureIcon(type) : 'mark.damage';
    }

    unitIcon(factionId, def) {
        if (def && factionId && typeof FSIcons !== 'undefined' && FSIcons.unitIcon) {
            return FSIcons.unitIcon(factionId, def.id, def);
        }
        return def && def.type === 'ship' ? 'mark.ship' : 'mark.ground';
    }

    unitRef(factionId, def) {
        return def && factionId ? { faction: factionId, unit: def.id, def } : null;
    }

    // A damage row is a piece, not necessarily a plastic unit: resolve the
    // catalogue identity of a board unit and of a reinforcement token too.
    pieceUnitRef(s, piece) {
        if (!s || !piece) return null;
        const unit = (s.units || []).find(u => u.id === piece.id);
        if (unit) {
            const def = FS_RULES.unitOf(s, unit);
            return this.unitRef(unit.faction, def);
        }
        if (typeof piece.id === 'string' && piece.id.startsWith('reinforce-') && s.combat) {
            const side = piece.id.split('-')[1];
            const def = FS_RULES.reinforceTokenDef(s, side);
            const seat = CombatSides.seatOf(s.combat, side);
            return this.unitRef(seat != null && s.players[seat] ? s.players[seat].faction : null, def);
        }
        return null;
    }

    myColor() {
        const p = this.me();
        return (p && p.color) || '#d8b873';
    }

    selectedUnits() {
        const s = this.state;
        if (!s || !this.selected) return [];
        return this.selected.map(id => s.units.find(u => u.id === id)).filter(Boolean);
    }

    toggleUnit(unit) {
        const i = this.selected.indexOf(unit.id);
        if (i >= 0) this.selected.splice(i, 1);
        else this.selected.push(unit.id);
        this.updateSelection();
    }

    clearSelection() {
        const hadSelection = !!(this.selected && this.selected.length)
            || !!(this.view && this.view.selectedUnitIds && this.view.selectedUnitIds.length);
        this.selected = [];
        if (hadSelection) this.updateSelection();
        else if (this.view) this.view.selectedUnitIds = [];
    }

    // The rings under the picked pieces and around the sectors they may reach.
    updateSelection() {
        const list = [];
        if (!this.selected) this.selected = [];
        if (this.mode === 'move' && !this.canActNow()) {
            this.selected = [];
            if (this.view) this.view.selectedUnitIds = [];
            FSView.showSelection(this.app, this.view, []);
            this.clearActionHighlights();
            return;
        }
        if (this.view) this.view.selectedUnitIds = this.selected.slice();
        for (const unit of this.selectedUnits()) {
            const pos = this.view.unitPositions && this.view.unitPositions.get(unit.id);
            if (!pos) continue;
            list.push({ x: pos.x, y: pos.y, z: pos.z, color: this.myColor() });
        }
        FSView.showSelection(this.app, this.view, list);
        if (this.mode === 'move') {
            this.highlightMoves();
            this.updateArrow();
        } else {
            FSView.hideArrow(this.view);
            if (!this.canActNow()) FSView.clearHighlights(this.view);
        }
    }

    // Every sector the picked group could march into gets a ring.
    highlightMoves() {
        const s = this.state;
        const me = s ? Seat.of(s).me : null;
        if (!s || this.mode !== 'move' || !this.canActNow() || !s.order || !this.selected) {
            if (this.mode === 'move' || !this.canActNow()) this.clearActionHighlights();
            return;
        }
        const sys = Board.of(s).system(OrderContext.of(s.order).system);
        const units = this.selectedUnits();
        if (!sys || !units.length) { FSView.clearHighlights(this.view); return; }
        const list = [];
        for (const area of sys.areas) {
            const ok = units.some(u => FS_RULES.canMove(s, me, u, { system: sys.id, pos: area.pos }).ok);
            if (!ok) continue;
            const disc = FSView.discAt(this.app, sys, area.pos, this.view.metrics);
            list.push({ x: disc.x, y: disc.y + 2, z: disc.z });
        }
        FSView.highlight(this.view, list);
    }

    selectionCentre() {
        let x = 0, y = 0, z = 0, n = 0;
        for (const unit of this.selectedUnits()) {
            const pos = this.view.unitPositions && this.view.unitPositions.get(unit.id);
            if (!pos) continue;
            x += pos.x; y += pos.y; z += pos.z; n++;
        }
        return n ? { x: x / n, y: y / n + 2, z: z / n } : null;
    }

    // The animated arrow from the group to the sector under the pointer.
    updateArrow() {
        const s = this.state, view = this.view;
        if (!s || this.mode !== 'move' || !this.canActNow() || !this.selected || !this.selected.length || !this.hover) {
            FSView.hideArrow(view);
            if (!this.canActNow()) FSView.clearHighlights(view);
            return;
        }
        const sys = Board.of(s).system(this.hover.system);
        const from = this.selectionCentre();
        if (!sys || !from) { FSView.hideArrow(view); return; }
        let to;
        if (this.hover.pos) {
            const disc = FSView.discAt(this.app, sys, this.hover.pos, this.view.metrics);
            to = { x: disc.x, z: disc.z };
        } else {
            const p = FSView.tilePos(this.app, sys, this.view.metrics);
            to = { x: p.x, z: p.y };
        }
        const ok = this.selectedUnits().some(unit => FS_RULES.canMove(s, Seat.of(s).me, unit, { system: sys.id, pos: this.hover.pos }).ok);
        FSView.showArrow(this.app, view, from, to, ok);
    }

    // --- the plaques over the board -------------------------------------------

    // What has to be confirmed right now, and where on the board it stands.
    plaqueInfo(s) {
        const metrics = this.view.metrics;
        if (this.mode === 'placeTile' && this.pending && this.pending.cell) {
            const cell = this.pending.cell;
            const p = FSView.tilePos(this.app, cell, metrics);
            const y = this.app.location.terrain.heightAt(p.x, p.y);
            return {
                world: { x: p.x, y: y + 30, z: p.y },
                view: {
                    kicker: 'Система ' + this.pending.tile + ' · ' + (this.pending.rotation * 90) + '°',
                    title: 'Подтвердить постановку системы',
                    hint: 'Q/E — поворот · F — другая сторона',
                    actions: [
                        { label: 'Поставить', icon: 'ui.check', primary: true, onClick: () => this.confirmSetupTile() },
                        { label: 'Отмена', icon: 'ui.close', onClick: () => this.cancelSetupTile() },
                    ],
                },
            };
        }
        if (this.mode === 'setupObjective' && this.pending && this.pending.pos) {
            const sys = Board.of(s).system(BoardSetup.of(s).currentSystem);
            if (!sys) return null;
            const area = sys.areas.find(a => a.pos === this.pending.pos);
            const disc = FSView.discAt(this.app, sys, this.pending.pos, metrics);
            const option = this.objectiveOption(BoardSetup.of(s).record.objectiveOptions, this.pending) || this.pending;
            return {
                world: { x: disc.x, y: disc.y + 26, z: disc.z },
                view: {
                    kicker: 'Жетон цели · ' + this.objectiveLabel(option),
                    title: 'Поставить жетон цели',
                    hint: area && area.world ? area.world.name : '',
                    actions: [
                        { label: 'Поставить', icon: 'ui.check', primary: true, onClick: () => this.confirmSetupObjective() },
                        { label: 'Отмена', icon: 'ui.close', onClick: () => { this.pending.pos = null; FSView.clearGhost(this.view); this.refresh(); } },
                    ],
                },
            };
        }
        if (this.mode === 'order' && this.pending && this.pending.system) {
            const sys = Board.of(s).system(this.pending.system);
            const tok = Board.of(s).topOrder(this.pending.system);
            if (!sys || !tok) return null;
            const p = FSView.tilePos(this.app, sys, metrics);
            const y = this.app.location.terrain.heightAt(p.x, p.y);
            // The pile window itself, top token first: own (and coalition
            // teammates') tokens by their kind, everyone else's facedown —
            // who laid them and «???» instead of the kind. In the coalition
            // only the team is named; in a team game the team and the player.
            const teams = Teams.of(s);
            const stack = [...sys.tokens].reverse().map((t, i) => {
                const owner = s.players[t.seat];
                const team = teams.active ? teams.teamOf(t.seat) : null;
                const who = teams.coalition ? Teams.label(team)
                    : teams.active ? Teams.label(team, true) + ' · ' + (owner ? owner.name : '?')
                    : (owner ? owner.name : '?');
                return {
                    color: teams.active ? FS_RULES_CONFIG.TEAM_COLORS[team] : ((owner && owner.color) || '#888888'),
                    who,
                    top: i === 0,
                    icon: t.order ? (FS_ORDER_ICONS[t.order] || null) : null,
                    kind: t.order ? FS_RULES.orderName(t.order) : null,
                };
            });
            // No cancel button: a click away, Escape or a right click closes
            // the window. The two answers appear only when the top token is
            // the viewer's to open now.
            const me = Seat.of(s).me;
            const canOpen = tok.seat === me && GamePhase.of(s).is(GamePhase.OPERATIONS)
                && GamePhase.of(s).isTurn(me) && !s.order;
            /** @type {{label: string, icon: string, primary?: boolean, onClick: () => void}[]} */
            const actions = [];
            if (canOpen) {
                actions.push({ label: 'Вскрыть', icon: 'order.event', primary: true, onClick: () => this.resolveOrder(sys.id) });
                if (tok.order !== 'strategize') {
                    actions.push({ label: 'В колоду событий', icon: 'ui.next', onClick: () => this.resolveOrder(sys.id, true) });
                }
            }
            return {
                world: { x: p.x, y: y + 34, z: p.y },
                view: {
                    kicker: 'Система ' + sys.tile,
                    title: 'Жетоны приказов',
                    stack,
                    actions,
                },
            };
        }
        return null;
    }

    refreshPlaque() {
        const s = this.state;
        if (!s) { this.plaque = null; FSUI.setPlaque(null); return; }
        const info = this.plaqueInfo(s);
        this.plaque = info;
        if (!info) { FSUI.setPlaque(null); return; }
        FSUI.setPlaque(Object.assign({ x: 0, y: 0 }, info.view));
        this.movePlaque();
    }

    // The plaque follows the board while the camera moves.
    movePlaque() {
        const info = this.plaque;
        if (!info || !info.world) return;
        const p = FSView.project(this.app, info.world.x, info.world.y, info.world.z);
        if (p) FSUI.movePlaque(p.x, p.y - 14);
    }

    // --- the orders -----------------------------------------------------------

    resolveOrder(system, toEventDeck) {
        this.mode = 'idle';
        this.pending = null;
        const cmd = { type: 'resolveOrder', system };
        if (toEventDeck) cmd.toEventDeck = true;
        this.net.cmd(cmd);
        this.refresh();
    }

    // The option of the setup a pick names: by the owner's seat (two players
    // may play one faction), by the faction for picks made before seats existed.
    objectiveOption(options, pick) {
        if (!pick) return null;
        return (options || []).find(x => this.sameObjectiveOption(pick, x)) || null;
    }

    sameObjectiveOption(a, b) {
        if (!a || !b) return false;
        if (Number.isInteger(a.team) || Number.isInteger(b.team)) return a.team === b.team;
        if (Number.isInteger(a.seat) && Number.isInteger(b.seat)) return a.seat === b.seat;
        return a.faction === b.faction;
    }

    // Coalition markers are owned by a team; their faction is only the printed face.
    objectiveLabel(option) {
        const s = this.state;
        const faction = FS_CATALOG.faction(option.faction);
        const name = faction ? faction.name : option.faction;
        if (Number.isInteger(option.team)) return Teams.label(option.team) + ' · ' + name;
        const twins = s && Number.isInteger(option.seat) && s.players.filter(p => p.faction === option.faction).length > 1;
        const owner = twins ? (s.players[option.seat] || {}).name || option.name : '';
        return owner ? name + ' · ' + owner : name;
    }

    confirmSetupObjective() {
        const s = this.state, p = this.pending;
        if (!s || !BoardSetup.of(s).record.myTurn || this.mode !== 'setupObjective' || !p || !p.pos) return;
        const command = { type: 'setupObjective', faction: p.faction, pos: p.pos };
        if (Number.isInteger(p.team)) command.team = p.team;
        else command.seat = p.seat;
        const sent = this.net.cmd(command);
        this.pending = { team: p.team, seat: p.seat, faction: p.faction, pos: null };
        FSView.clearGhost(this.view);
        if (sent === false) this.status = 'Нет связи с сервером.';
        this.refresh();
    }

    // --- the clicks -----------------------------------------------------------

    bindPointer() {
        const canvas = this.app.location.view.world.canvas;
        if (!canvas) return;
        const rectOf = () => (canvas.getBoundingClientRect ? canvas.getBoundingClientRect() : { left: 0, top: 0 });
        /** @type {any} */
        let down = null;
        // The right button cancels a pending choice — but only on a CLICK. A held
        // right button turns the camera, and the cancel fired on the press, before
        // it was clear whether a drag was starting: the player lost the choice
        // merely by starting to turn the view. So the press only remembers the
        // point, and the cancel comes on the release that did not travel.
        /** @type {any} */
        let right = null;
        canvas.addEventListener('pointerdown', e => {
            if (e.button === 2) {
                right = { x: e.clientX, y: e.clientY, id: e.pointerId };
                return;
            }
            if (e.button === 0) down = { x: e.clientX, y: e.clientY, id: e.pointerId };
        });
        if (canvas.addEventListener) canvas.addEventListener('contextmenu', e => { if (e.preventDefault) e.preventDefault(); });
        canvas.addEventListener('pointerup', e => {
            if (right && right.id === e.pointerId) {
                const travelled = Math.hypot(e.clientX - right.x, e.clientY - right.y);
                right = null;
                if (travelled > 6) return;     // a drag — the camera, not a cancel
                const r = rectOf();
                this.onRightClick(e.clientX - r.left, e.clientY - r.top);
                return;
            }
            if (!down || down.id !== e.pointerId) return;
            const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
            down = null;
            if (moved > 6) return;             // a drag — the camera
            const rect = rectOf();
            this.onClick(e.clientX - rect.left, e.clientY - rect.top);
        });
        // The arrow needs to know the sector under the pointer — but a drag is the camera.
        canvas.addEventListener('pointermove', e => {
            if (down) return;
            const now = Date.now();
            if (now - (this.hoverAt || 0) < 40) return;
            this.hoverAt = now;
            const rect = rectOf();
            this.onHover(e.clientX - rect.left, e.clientY - rect.top);
        });
        canvas.addEventListener('pointerleave', () => {
            this.hover = null;
            FSView.hideArrow(this.view);
        });
        canvas.addEventListener('pointercancel', () => { down = null; right = null; });
    }

    // The right button: a piece leaves the group of the march, everything else
    // closes what was picked.
    onRightClick(px, py) {
        const s = this.state;
        const me = Seat.of(s).me;
        if (!s) return;
        const scene = this.view.scene;
        const pick = scene.pick(px == null ? scene.pointerX : px, py == null ? scene.pointerY : py, m => this.pickable(m));
        const meta = pick && pick.hit && pick.pickedMesh ? pick.pickedMesh.metadata : null;
        // Развёртывание: правый клик по купленной фигуре возвращает её, пока
        // приказ не закончен (материя ещё не списана).
        const o = s.order;
        if (o && o.order === 'deploy' && o.seat === me
            && (this.mode === 'placeUnit' || this.mode === 'placeStructure' || this.mode === 'idle')) {
            if (meta && meta.fs === 'unit') { this.net.cmd({ type: 'undoPurchase', unit: meta.unit }); return; }
            if (meta && meta.fs === 'structure') { this.net.cmd({ type: 'undoPurchase', structure: meta.structure }); return; }
        }
        if (this.mode === 'move' && this.selected && this.selected.length) {
            const unit = meta && meta.fs === 'unit' ? s.units.find(u => u.id === meta.unit) : null;
            let victim = unit && this.selected.indexOf(unit.id) >= 0 ? unit.id : null;
            if (!victim && unit) {
                // Any model of the same kind in the same sector is the same group.
                const def = FS_RULES.unitOf(s, unit);
                const same = this.selectedUnits().filter(u => {
                    const d = FS_RULES.unitOf(s, u);
                    return d && def && d.type === def.type && u.system === unit.system && u.area === unit.area;
                });
                if (same.length) victim = same[same.length - 1].id;
            }
            if (!victim && this.selected.length) victim = this.selected[this.selected.length - 1];
            const i = this.selected.indexOf(victim);
            if (i >= 0) this.selected.splice(i, 1);
            if (!this.selected.length) { this.moveKind = null; this.clearSelection(); }
            this.status = '';
            this.updateSelection();
            this.refresh();
            return;
        }
        if (this.mode !== 'idle') this.cancelChoice();
    }

    // The click on a model that is over the capacity of its area: it goes back to
    // the supply, and the ring of the area follows what is left.
    clickTrim(meta) {
        const s = this.state;
        const me = Seat.of(s).me;
        const entry = s ? FS_RULES.trimQueue(s).entryOf(me) : null;
        if (!entry) return;
        if (!meta || meta.fs !== 'unit') {
            this.status = 'Щёлкните по отряду в переполненной области.';
            this.refresh();
            return;
        }
        const unit = s.units.find(u => u.id === meta.unit);
        const teams = Teams.of(s);
        if (!unit || !teams.sameTeam(unit.seat, me)) {
            this.status = teams.active ? 'В запас уходят отряды вашей команды: чужой отряд не выбрать.'
                : 'Свои отряды уходят в запас: чужой отряд не выбрать.';
            this.refresh();
            return;
        }
        if (unit.system !== entry.system || unit.area !== entry.pos) {
            this.status = 'Этот отряд стоит не в переполненной области.';
            this.refresh();
            return;
        }
        this.status = '';
        // The click marks the model: the removal itself waits for the confirmation.
        const picked = this.trimPick || (this.trimPick = []);
        const at = picked.indexOf(unit.id);
        const count = s.units.filter(u => teams.sameTeam(u.seat, me) && u.system === entry.system && u.area === entry.pos).length;
        const excess = Math.max(0, count - entry.cap);
        if (at >= 0) picked.splice(at, 1);
        else if (picked.length < excess) picked.push(unit.id);
        else this.status = 'Отмечено достаточно отрядов для этой области.';
        this.refresh();
    }

    // The click on a model that takes the damage of the orbital strike.
    clickStrikeDamage(meta) {
        const s = this.state;
        const me = Seat.of(s).me;
        const st = s ? StrikeDamage.of(s) : null;
        if (!st || !st.pending) return;
        const unit = meta && meta.fs === 'unit' ? s.units.find(u => u.id === meta.unit) : null;
        const bastion = meta && meta.fs === 'structure'
            ? s.structures.find(x => x.id === meta.structure && x.type === 'bastion') : null;
        const victim = unit || bastion;
        if (!victim || !Teams.of(s).sameTeam(victim.seat, me) || !st.aimedAt(victim.system, victim.area)) {
            this.status = 'Удар принимают только свои отряды и бастион в этом мире — и союзников, что стоят там же.';
            this.refresh();
            return;
        }
        this.status = '';
        this.net.cmd(bastion ? { type: 'strikeDamage', structure: bastion.id }
            : { type: 'strikeDamage', unit: unit.id });
    }

    // The click on a piece of the movement: pick the unit or march the group.
    clickMove(meta, target) {
        const s = this.state;
        if (!s || !target) return;
        if (!this.canActNow()) {
            this.clearSelection();
            this.clearActionHighlights();
            this.refresh();
            return;
        }
        const me = Seat.of(s).me;
        if (meta.fs === 'unit') {
            const unit = s.units.find(u => u.id === meta.unit);
            if (unit && unit.seat === me) {
                const movable = FS_RULES.movableUnits(s, me).some(u => u.id === unit.id);
                if (!movable) {
                    this.status = 'Этот отряд уже не может двигаться.';
                    this.refresh();
                    return;
                }
                const def = FS_RULES.unitOf(s, unit);
                /** @type {'ship' | 'ground'} */
                const type = def && def.type === 'ship' ? 'ship' : 'ground';
                // Ships and ground troops go in separate marches: a group already
                // picked is not mixed with the other kind.
                if (this.moveKind && this.moveKind !== type && this.selected.length) {
                    this.status = this.moveKind === 'ship'
                        ? 'В группе корабли. Снимите выделение, чтобы двинуть войска.'
                        : 'В группе войска. Снимите выделение, чтобы двинуть корабли.';
                    this.refresh();
                    return;
                }
                // A model on the board stands for the models of its kind in that
                // sector: every further click on it takes one more of them, and a
                // kind that is not in the group never joins it.
                const place = u => u.system + ':' + u.area;
                const group = this.selectedUnits();
                const groupKind = group.length ? (FS_RULES.unitOf(s, group[0]) || {}).type : null;
                if (groupKind && def && def.type !== groupKind) {
                    this.status = 'В группе уже другие отряды: ' + (groupKind === 'ship' ? 'корабли' : 'войска') + '.';
                    this.refresh();
                    return;
                }
                if (group.length && place(group[0]) !== place(unit)) {
                    this.status = 'Отряды из другой области в эту группу не идут.';
                    this.refresh();
                    return;
                }
                const free = FS_RULES.movableUnits(s, me).filter(u =>
                    u.id !== unit.id && place(u) === place(unit)
                    && (FS_RULES.unitOf(s, u) || {}).type === (def ? def.type : null)
                    && this.selected.indexOf(u.id) < 0);
                if (this.selected.indexOf(unit.id) < 0 && !free.length && group.length) {
                    this.status = 'Больше таких отрядов здесь нет.';
                    this.refresh();
                    return;
                }
                this.moveKind = type;
                this.status = '';
                if (this.selected.indexOf(unit.id) < 0) this.selected.push(unit.id);
                else if (free.length) this.selected.push(free[0].id);
                this.updateSelection();
                this.refresh();
                return;
            }
        }
        if (!this.selected.length) {
            return;
        }
        if (!target.pos) { this.status = 'Выберите сектор, а не систему целиком.'; this.refresh(); return; }
        const units = this.selectedUnits().filter(u => FS_RULES.canMove(s, me, u, { system: target.system, pos: target.pos }).ok);
        if (!units.length) { this.status = 'Эти отряды туда не пройдут.'; this.refresh(); return; }
        const left = this.selected.length - units.length;
        this.status = left > 0 ? 'Идут ' + units.length + ' из ' + this.selected.length + ' отрядов.' : '';
        // Вместимость области: по правилам её можно превысить при движении, но
        // после приказа лишние отряды погибают — и выбирает их игрок. Об этом
        // надо предупредить до того, как он закончит движение.
        const cap = FS_RULES.capacity(s, target.system, target.pos);
        const already = FS_RULES.unitsAt(s, target.system, target.pos).filter(u => u.seat === me).length;
        const over = already + units.length > cap;
        if (over) {
            // Первый клик в переполненную область только предупреждает: марш
            // уходит со второго клика или с кнопки в панели. Так игрок видит
            // цену хода до того, как он случится.
            const key = target.system + ':' + target.pos + ':' + units.map(u => u.id).join(',');
            if (!this.overflow || this.overflow.key !== key) {
                this.overflow = { key, units: units.map(u => u.id), system: target.system, pos: target.pos };
                this.warn = 'Область будет перенаселена (' + (already + units.length) + ' из ' + cap
                    + '): после окончания движения лишние ваши отряды погибнут. '
                    + 'Нажмите ещё раз, чтобы двинуть, или отмечайте мышью, кого оставить.';
                this.refresh();
                return;
            }
        }
        this.overflow = null;
        this.warn = '';
        this.sendAdvance(units, target);
    }

    // The march itself: the group of the picking goes into one area.
    sendAdvance(units, target) {
        this.overflow = null;
        this.net.cmd({ type: 'moveUnits', moves: units.map(u => ({ unit: u.id, system: target.system, pos: target.pos })) });
        // The troops that marched are no longer picked: the next click is a new march.
        this.selected = [];
        this.updateSelection();
        this.refresh();
    }

    // The free borders of the map-composition phase: the storm markers the
    // player clicks. They exist only on that player's own turn.
    updateSetupStormSlots() {
        if (!this.view) return;
        this.view.setupStormSlots = [];
        this.view.setupStormPending = null;
        const s = this.state;
        if (!s || s.phase !== 'setup' || !s.setup) return;
        const board = BoardSetup.of(s);
        if (!board.is(BoardSetup.STORMS) || !board.record.myTurn) return;
        this.view.setupStormSlots = FS_RULES.setupStormEdges(s) || [];
        if (this.mode === 'setupStorm' && this.pending && this.pending.key
            && this.view.setupStormSlots.some(e => e.key === this.pending.key)) {
            this.view.setupStormPending = this.pending.key;
        }
    }

    // Where may the pending storm go — the green ghosts of the move.
    // Recomputed on every click that may change the selection: the server only
    // speaks when a command is sent, and picking a storm is not a command.
    updateStormGhosts() {
        this.view.stormPending = null;
        this.view.stormGhosts = [];
        const view = this.state;
        const viewSeat = view ? Seat.of(view).me : null;
        if (view && view.phase === 'refresh' && view.event && view.event.seat === viewSeat && !view.event.stormMoved) {
            const pid = this.mode === 'storm' && this.pending ? this.pending.storm : null;
            if (pid) {
                const storm = (view.storms || []).find(x => x.id === pid);
                this.view.stormPending = pid;
                this.view.stormGhosts = FS_RULES.stormOptions(view, viewSeat)
                    .filter(o => o.storm === pid)
                    .map(o => {
                        const t = storm ? FS_RULES.stormTarget(view, storm, o.dir) : null;
                        // The ghost is the destination BORDER, not a tile side:
                        // keep the canonical edge and both neighbouring tiles.
                        return t ? Object.assign({}, t, { dir: o.dir, storm: pid }) : null;
                    })
                    .filter(Boolean);
            }
        }
    }

    // The click on a warp storm — or on its green ghost — during the storm step
    // of the refresh: the panel does not move storms any more.
    stormClick(meta) {
        const s = this.state;
        const me = Seat.of(s).me;
        if (!s) return;
        const seat = me;
        const stage = s.phase === 'refresh' && s.event && s.event.seat === seat && !s.event.stormMoved;
        if (!stage) return;                       // outside the storm step the marker is inert
        if (meta.fs === 'storm-ghost') {
            // The ghost is the destination: the storm stands there at once.
            if (!(this.mode === 'storm' && this.pending && this.pending.storm)) return;
            if (meta.storm !== this.pending.storm) return;
            const dir = meta.dir;
            this.net.cmd({ type: 'moveStorm', storm: this.pending.storm, dir });
            this.mode = 'idle';
            this.pending = null;
            this.status = '';
            this.updateStormGhosts();
            if (typeof FSView !== 'undefined' && this.app && this.view && this.view.tiles) FSView.update(this.app, this.view, this.state);
            this.refresh();
            return;
        }
        // Clicking the storm itself selects (or re-selects) it.
        const movable = FS_RULES.stormOptions(s, seat).filter(o => o.storm === meta.storm);
        if (!movable.length) {
            this.status = 'Этот шторм в эту фазу не двигается: он уже сдвигался либо карта не даёт такой ход.';
            this.refresh();
            return;
        }
        // Clicking another storm while one is chosen: switch the selection —
        // its ghosts take over the board, the previous ones disappear.
        this.mode = 'storm';
        this.pending = { storm: meta.storm };
        this.status = '';
        this.updateStormGhosts();
        if (typeof FSView !== 'undefined' && this.app && this.view && this.view.tiles) FSView.update(this.app, this.view, this.state);
        this.refresh();
    }

    onClick(px, py) {
        const s = this.state;
        const me = Seat.of(s).me;
        if (!s) return;
        const scene = this.view.scene;
        const pick = scene.pick(px == null ? scene.pointerX : px, py == null ? scene.pointerY : py, m => this.pickable(m));
        if (!pick || !pick.hit || !pick.pickedMesh) {
            if (this.mode === 'move' || this.mode === 'idle') this.clearSelection();
            if (this.mode === 'order') { this.mode = 'idle'; this.pending = null; this.refresh(); }
            return;
        }
        const meta = pick.pickedMesh.metadata;
        const point = pick.pickedPoint;
        const target = this.areaTarget(meta, point);
        // The warp storms move with the mouse, on the board itself.
        if (meta && (meta.fs === 'storm' || meta.fs === 'storm-ghost')) {
            this.stormClick(meta);
            return;
        }
        // The orbital strike: the target is picked on the board itself.
        if (this.mode === 'strike' && s.order && PhasePlan.of(s.order).is('strike') && meta.fs === 'area' && target) {
            const t = (this.strikeTargets || []).find(x => x.system === target.system && x.pos === target.pos);
            if (!t) { this.status = this.strikeRefusal(s, me, target); this.refresh(); return; }
            this.mode = 'idle';
            this.strikeTargets = null;
            this.net.cmd({ type: 'orbitalStrike', system: t.system, pos: t.pos, from: t.from });
            return;
        }
        // The pending question of a card is answered by clicking the models on
        // the board — a list in the panel stays as a fallback only.
        if (s.pending && s.pending.question && this.questionClick(meta)) return;
        // The dice of the battle lie on the ground of the contested sector: a
        // click on one of them answers the question about a reroll — no list
        // in the panel is needed. Only a die of the side the question is
        // about, and only when it is this seat's answer, counts.
        if (s.pending && s.pending.question && meta.fs === 'die'
            && /^dice/.test(String(s.pending.question.kind || ''))) {
            const q = s.pending.question;
            const cbt = s.combat;
            const mustSeat = s.pending.answerSeat === undefined ? s.pending.seat : s.pending.answerSeat;
            const qSide = q.diceSide || (cbt ? (CombatSides.sideOf(cbt, mustSeat)) : null);
            const index = typeof meta.index === 'number' ? meta.index : -1;
            if (mustSeat === me && index >= 0
                && (!cbt || !meta.side || meta.side === qSide)
                && (q.options || []).indexOf(index) >= 0) {
                if (q.kind === 'diceFace') { this.effectDie = index; this.refresh(); return; }
                this.chooseDie(s.pending, index);
                return;
            }
        }
        // A click not consumed by the question must not fall through to the
        // suspended combat, order or setup (including on the waiting seat).
        if (s.pending) return;
        // The board assembly: a click on the exact border picks it; the panel
        // then asks for confirmation. No tile + side chooser any more.
        if (s.phase === 'setup' && BoardSetup.of(s).record.myTurn
            && BoardSetup.of(s).is(BoardSetup.STORMS) && meta.fs === 'setup-storm-slot') {
            this.status = ''; this.mode = 'setupStorm';
            this.pending = { system: meta.system, side: meta.side, key: meta.key };
            this.updateSetupStormSlots();
            FSView.update(this.app, this.view, this.state);
            this.refresh(); return;
        }
        // The movement lives on the board itself.
        if (this.mode === 'move') { this.clickMove(meta, target); return; }
        if (this.mode === 'trim') { this.clickTrim(meta); return; }
        if (this.mode === 'strike-damage') { this.clickStrikeDamage(meta); return; }
        // The damage of the battle: a click on a piece picks who takes it. The
        // pieces belong to the side whose damage step it is, which is not
        // always the side of the player who distributes the damage.
        if (this.mode === 'damage' && s.combat && meta
            && (meta.fs === 'unit' || meta.fs === 'structure'
                || (meta.fs === 'token' && meta.reinforce))) {
            const c = s.combat;
            const suffer = CombatTurn.of(c).side;
            const ownerSeat = CombatSides.seatOf(c, suffer);
            const field = BattleField.of(c);
            const teams = Teams.of(s);
            const unitHere = x => !!x && field.holds(x) && teams.sameTeam(x.seat, ownerSeat);
            const structureHere = x => !!x && field.holds(x) && teams.structureOnSide(ownerSeat, x);
            let id = null;
            if (meta.fs === 'unit') {
                const u = s.units.find(x => x.id === meta.unit);
                if (unitHere(u)) id = meta.unit;
            } else if (meta.fs === 'structure') {
                const st = s.structures.find(x => x.id === meta.structure);
                if (structureHere(st) && st.type === 'bastion') id = meta.structure;
            } else if (meta.side === suffer && BattleField.of(c).is(meta.system, meta.pos)
                && typeof meta.reinforceId === 'string'
                && FS_RULES.reinforceTokenIndex(s, suffer, meta.reinforceId) >= 0) {
                id = meta.reinforceId;
            }
            if (!id) { this.status = 'Урон получают только отряды в этой области боя.'; this.refresh(); return; }
            this.toggleDamage(id);
            return;
        }
        // The cards of the battle are played from the hand at the bottom of the
        // screen — there are no cards in the world any more.
        // The retreat is chosen on the map.
        if (this.mode === 'retreat' && s.combat && target && target.pos) {
            const ok = this.retreatAreas(s, s.combat).some(a => a.system === target.system && a.pos === target.pos);
            if (!ok) { this.status = 'Туда отступить нельзя.'; this.refresh(); return; }
            this.net.cmd({ type: 'combat', action: 'retreat', target: { system: target.system, pos: target.pos } });
            return;
        }
        if (this.mode === 'idle') {
            // Outside a march a miniature is still inspectable: any creature
            // can be picked for a look — its ring and plate stay visible in
            // idle, but no movement targets are offered until an order runs.
                if (meta && meta.fs === 'unit') {
                    const unit = s.units.find(u => u.id === meta.unit);
                    // Outside an order any creature can be picked for a look:
                    // re-clicking it deselects, so the rings and the plate go.
                    if (unit) {
                    const picked = this.selected || [];
                    this.selected = picked.length === 1 && picked[0] === unit.id ? [] : [unit.id];
                    this.moveKind = null;
                    this.status = '';
                    this.updateSelection();
                    this.refresh();
                    return;
                }
            }
            // A click on the pile opens the pile window right over the token:
            // every token from the top down, and — when the top one is the
            // viewer's to open — the reveal buttons under the list. The pile
            // and the hex under it are one target.
            const top = meta.system ? this.topOrderOf(s, meta.system) : null;
            if (top) {
                this.mode = 'order';
                this.pending = { system: meta.system };
                this.status = '';
                this.refresh();
                return;
            }
            return;
        }
        if (this.mode === 'placeTile') {
            const board = BoardSetup.of(s);
            if (s.phase !== 'setup' || !board.record.myTurn || meta.fs !== 'setupCell') return;
            if (this.setupSubmitting || !(board.record.legalCells || []).some(c => c.row === meta.row && c.col === meta.col)) return;
            this.pending.cell = { row: meta.row, col: meta.col };
            this.status = '';
            this.updateSetupPreview();
            this.refresh();
            return;
        }
        if (this.mode === 'placeOrder') {
            if (!this.canActNow()) { this.clearActionHighlights(); this.refresh(); return; }
            // A unit or a structure also means its system.
            if (!target) return;
            if (!FS_RULES.canPlaceOrder(s, me, target.system)) {
                this.status = 'Приказ кладётся только в систему со своими отрядами или постройками '
                    + 'либо в соседнюю с такой системой. Кольца показывают, куда можно.';
                this.refresh();
                return;
            }
            this.net.cmd({ type: 'placeOrder', system: target.system, order: this.pending.order });
            this.mode = 'idle';
            this.pending = null;
            this.refresh();
            return;
        }
        if (this.mode === 'order') {
            // Another own token may be picked while the plaque of the first one
            // still asks «вскрыть или в колоду». The prompt is not a lock: the
            // choice of system belongs to the player until he answers.
            const top = meta && meta.system ? this.topOrderOf(s, meta.system) : null;
            if (top && top.seat === me && GamePhase.of(s).is(GamePhase.OPERATIONS)
                && GamePhase.of(s).isTurn(me) && !s.order) {
                this.pending = { system: meta.system };
                this.status = '';
                this.refresh();
            }
            return;                            // the plaque and the buttons decide
        }
        if (this.mode === 'storm') {
            return;                            // the plaque and the buttons decide
        }
        // The island of the board assembly: the forces and the objectives.
        if (s.phase === 'setup' && BoardSetup.of(s).record.myTurn && target && target.pos) {
            if (this.mode === 'setupUnit') this.net.cmd({ type: 'setupUnit', unit: this.pending.unit, pos: target.pos });
            else if (this.mode === 'setupStructure') this.net.cmd({ type: 'setupStructure', structure: this.pending.structure, pos: target.pos });
            else if (this.mode === 'setupObjective') {
                const system = Board.of(s).system(BoardSetup.of(s).currentSystem);
                if (!system || system.id !== target.system) return;
                const option = this.objectiveOption(BoardSetup.of(s).record.objectiveOptions, this.pending);
                if (!option || !option.areas.includes(target.pos)) { this.status = 'Здесь места цели нет.'; this.refresh(); return; }
                this.pending.pos = target.pos;
                // The token that is about to be placed glows on the world until the plaque confirms it.
                if (this.app && this.view && this.view.scene) {
                    const disc = FSView.discAt(this.app, system, target.pos, this.view.metrics);
                    const teamSeats = Number.isInteger(option.team) ? (Teams.of(s).sides()[option.team] || []) : [];
                    const ownerSeat = Number.isInteger(option.seat) ? option.seat
                        : teamSeats.find(seat => s.players[seat] && s.players[seat].faction === option.faction);
                    const owner = Number.isInteger(ownerSeat) ? s.players[ownerSeat] : null;
                    const faction = FS_CATALOG.faction(this.pending.faction);
                    FSView.showGhost(this.app, this.view, disc, (owner && owner.color) || (faction ? faction.color : '#d8b873'));
                }
            }
            this.refresh();
            return;
        }
        if (this.mode === 'placeUnit') {
            if (!this.canActNow()) { this.clearActionHighlights(); this.refresh(); return; }
            if (!target) return;
            const ord = s.order;
            const scope0 = DeployScope.of(ord);
            if (ord && PhasePlan.of(ord).is('guardDeploy') && scope0.factory) {
                const isShip = this.pending && this.pending.def && this.pending.def.type === 'ship';
                const inFactoryWorld = scope0.inFactory(target.system, target.pos);
                if (isShip) {
                    this.status = '«Массовое Производство» производит только наземные отряды в мир фабрики.';
                    this.refresh();
                    return;
                } else if (!inFactoryWorld) {
                    this.status = 'В этой способности отряды выходят только из мира-производителя.';
                    this.refresh();
                    return;
                }
            }
            // A deployment may exceed the area's printed capacity. The
            // five-unit movement limit does not apply to placing purchased units.
            // Покупка сверх вместимости сектора не запрещена — по правилам лишние
            // отряды погибают после приказа; но об этом надо предупредить до покупки:
            // первый клик только предупреждает, второй — ставит отряд.
            const cap = FS_RULES.capacity(s, target.system, target.pos);
            const there = FS_RULES.unitsAt(s, target.system, target.pos).filter(u => u.seat === me).length;
            if (there + 1 > cap) {
                const key = 'deploy:' + this.pending.unit + ':' + target.system + ':' + target.pos;
                if (!this.deployOverflow || this.deployOverflow.key !== key) {
                    this.deployOverflow = { key, unit: this.pending.unit, system: target.system, pos: target.pos,
                        cache: !!this.pending.cache, forgeKl: !!this.pending.forgeKl };
                    this.warn = 'Сектор будет переполнен (' + (there + 1) + ' из ' + cap + '): '
                        + 'после окончания приказа лишние ваши отряды погибнут. '
                        + 'Нажмите ещё раз, чтобы поставить отряд.';
                    this.status = '';
                    this.refresh();
                    return;
                }
            }
            this.deployOverflow = null;
            this.warn = '';
            this.net.cmd({
                type: 'buyUnit', unit: this.pending.unit, system: target.system, pos: target.pos,
                cache: !!this.pending.cache, forgeKl: !!this.pending.forgeKl,
            });
            if (this.pending.cache || this.pending.forgeKl) this.deployOpts = { cache: false, forgeKl: false };
            // Отрядов за приказ можно поставить сколько угодно: выбор остаётся
            // в руке, пока игрок не нажмёт «Закончить размещение отрядов».
            this.refresh();
            return;
        }
        if (this.mode === 'placeStructure') {
            if (!this.canActNow()) { this.clearActionHighlights(); this.refresh(); return; }
            if (!target) return;
            this.net.cmd({ type: 'buyStructure', structure: this.pending.structure, system: target.system, pos: target.pos, cache: !!this.pending.cache, shared: !!this.pending.shared });
            if (this.pending.cache) this.deployOpts = { cache: false, forgeKl: false };
            this.mode = 'idle';
            this.pending = null;
            this.refresh();
            return;
        }
        if (this.mode === 'strike') {
            if (!target) return;
            const t = FS_RULES.orbitalStrikeTargets(s, me)
                .find(x => x.system === target.system && x.pos === target.pos);
            if (!t) { this.status = this.strikeRefusal(s, me, target); this.refresh(); return; }
            this.net.cmd({ type: 'orbitalStrike', system: t.system, pos: t.pos, from: t.from });
            return;
        }
    }

    update(dt) {
        // The plaque of the placement hangs over the system: it follows the board
        // while the camera pans, and is never hidden under the panel.
        void dt;
        if (this.plaque) this.movePlaque();
    }
}
