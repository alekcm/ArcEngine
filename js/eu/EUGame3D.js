// EUGame3D.js — 3D client/controller. All game state comes from EUView over
// EUNet; this file sends intents only. It may derive display values and map a
// server Area onto the fixed province geometry, but it never changes ownership,
// resources, armies, turns, or resolves rules locally.

const EUGame3D = {
    map: null, world: null, hud: null, client: null,
    view: null, player: null, playerSeat: null,
    selected: null, selectedArea: null, selectedArmy: null, moveMode: false,
    _pendingStart: null, _entered: false, _worldMode: false,

    init({ map, world, hud, client }) {
        this.map = map; this.world = world; this.hud = hud; this.client = client;
        this.selected = null; this.selectedArea = null; this.selectedArmy = null; this.moveMode = false;
        this._pendingStart = null; this._entered = false;
        hud.onAction(action => this.action(action));
        if (hud.onViewAction) hud.onViewAction((action, payload) => {
            if (action === 'zoom-in') world.zoomBy(0.82);
            else if (action === 'zoom-out') world.zoomBy(1.22);
            else if (action === 'home') { this._worldMode = false; world.resetView(); }
            else if (action === 'world' && world.setWorldMode) { this._worldMode = !this._worldMode; world.setWorldMode(this._worldMode); }
            else if (action === 'center') this._center();

            else if (action === 'tilt' && world.toggleTilt) world.toggleTilt();
            else if (action === 'layer' && world.setLayer) world.setLayer(payload);
            else if (action === 'province') {
                const p = this.map.provinceByName[payload];
                if (p) { this.select({ kind: 'province', name: p.name }); world.focus(p.x, p.z, 2400); }
            } else if (action === 'realm') this._focusRealm(payload);
            else if (action === 'cancel') {
                if (this.moveMode) this.action('move');
                this.selected = null; this.selectedArea = null; this.selectedArmy = null; world.select(null); hud.hideInfo();
                if (this.view) this.applyView(this.view);
            }
        });
        hud.onLobby((action, payload) => this.lobbyAction(action, payload));
        hud.onCard(card => this.client.send(card.discard
            ? { t: 'discardCard', instance: card.instance }
            : { t: 'keepCard', instance: card.instance, keep: card.keep }));
        hud.onEvent(event => this.client.send({ t: 'takeEvent', ...event, option: event.option || undefined }));
        if (hud.onContent) hud.onContent(command => this.client.send(command));
        world.onSelect(meta => this.select(meta));
        if (world.onHover && hud.showHover) world.onHover((p, point, row) => hud.showHover(p, point, row));
        if (hud.setMapLayer) hud.setMapLayer('political', map);
        hud.showLobby(null, false);
        hud.setControls({ canAct: false, phase: 'подключение' });
        client.init({
            onView: view => this.applyView(view),
            onReject: reject => { this._cancelStart(); if (hud.clearLobbyPending) hud.clearLobbyPending(); hud.toast(reject.message || 'Команда отклонена сервером'); },
            onConnect: () => { hud.showLobby(this.view, client.connected); if (hud.setConnection) hud.setConnection(true); },
            onDisconnect: () => { this._cancelStart(); if (hud.clearLobbyPending) hud.clearLobbyPending(); hud.showLobby(this.view, false); if (hud.setConnection) hud.setConnection(false); hud.toast('Соединение с сервером потеряно'); },
        });
    },

    lobbyAction(action, payload = {}) {
        const scenario = payload.scenario || this.client.scenario || 'S2-01';
        const mine = this.view && (this.view.seats || []).find(s => s.you);
        if (action === 'create' || action === 'start' && !this.client.connected) {
            if (this._pendingStart) return;
            if (!/^S[12]-/.test(scenario)) return this.hud.toast('Выберите сценарий книги I или II');
            this._pendingStart = { realm: payload.realm || 'england', scenario, start: action === 'start', waiting: { t: 'room' } };
            if (this.hud.setLobbyBusy) this.hud.setLobbyBusy(true);
            if (this.client.createRoom(payload.name || 'Игрок', scenario) === false) return this._cancelStart('Не удалось создать сценарий');
            this.hud.toast('Готовим ' + scenario + '…');
        } else if (action === 'join') {
            if (!payload.code) return this.hud.toast('Введите код комнаты');
            this._cancelStart();
            EUNet.join(payload.code, payload.name);
            this.hud.toast('Подключаемся к комнате…');
        } else if (action === 'scenario') {
            if (!/^S[12]-/.test(scenario)) return;
            this.client.scenario = scenario;
            if (this.client.connected) this._startCampaign(payload.realm, scenario, false);
        } else if (action === 'pick') {
            if (!this.client.connected || this._pendingStart) return;
            if (this.view?.opts?.scenario !== scenario) {
                if (mine && mine.host) this._startCampaign(payload.realm, scenario, false);
                else this.hud.toast('Сценарий выбирает ведущий');
            } else this.client.send({ t: 'pickRealm', realm: payload.realm });
        } else if (action === 'missions') {
            if (this._pendingStart || !mine) return;
            if (mine.ready) this.client.send({ t: 'setReady', ready: false });
            this.client.send({ t: 'pickMissions', ids: payload.ids });
        } else if (action === 'provinces') {
            this.client.send({ t: 'pickProvinces', index: payload.index });
        } else if (action === 'power') {
            this.client.send({ t: 'pickSetupPower', power: payload.power });
        } else if (action === 'ready') {
            const choice = this.view && this.view.missionChoice;
            if (!mine || !mine.realm) return this.hud.toast('Сначала выберите державу');
            if (!mine.ready && (choice && choice.chosen.length !== choice.picks || this.view.provinceChoice?.picked === null || this.view.setupPower && !this.view.setupPower.chosen)) return this.hud.toast('Сначала выберите стартовые миссии');
            this.client.send({ t: 'setReady', ready: !mine.ready });
        } else if (action === 'start') this._startCampaign(payload.realm, scenario);
    },

    _cancelStart(message) {
        this._pendingStart = null;
        if (this.hud.setLobbyBusy) this.hud.setLobbyBusy(false);
        if (message) this.hud.toast(message);
    },
    _startCampaign(realm, scenario = 'S2-01', start = true) {
        if (this._pendingStart) return;
        if (!/^S[12]-/.test(scenario)) return this.hud.toast('Выберите сценарий книги I или II');
        const own = this.view && (this.view.seats || []).find(s => s.you);
        if (!this.view || this.view.phase !== 'lobby' || !this.client.connected) return this.hud.toast('Сначала создайте или подключитесь к комнате');
        if (!own || !own.host) return this.hud.toast('Запустить партию может создатель комнаты');
        this._pendingStart = { realm: realm || own.realm || 'england', scenario, start, waiting: null };
        if (this.hud.setLobbyBusy) this.hud.setLobbyBusy(true);
        this._advanceStart();
    },
    _advanceStart() {
        const pending = this._pendingStart, v = this.view;
        if (!pending || !v || !this.client.connected) return;
        if (v.phase !== 'lobby') return this._cancelStart();
        const own = (v.seats || []).find(s => s.you);
        if (!own) return;
        if (!own.host) return this._cancelStart('Кампанию начинает создатель комнаты');
        const sc = v.scenarioLobby, wait = pending.waiting;
        // Each step waits for its authoritative result; duplicate broadcasts,
        // double clicks and other players' views cannot seat a bot twice.
        if (wait) {
            if (wait.t === 'setScenario' && (v.opts?.scenario !== pending.scenario || sc?.id !== pending.scenario)) return;
            if (wait.t === 'pickRealm' && own.realm !== pending.realm) return;
            if (wait.t === 'botSeat' && !(v.seats || []).some(s => s.seat === wait.seat && s.realm === wait.realm)) return;
            if (wait.t === 'setReady' && !own.ready) return;
            if (wait.t === 'start') return;
            pending.waiting = null;
        }
        const send = cmd => {
            pending.waiting = cmd;
            if (this.client.send(cmd) === false) this._cancelStart('Соединение потеряно. Попробуйте снова после подключения.');
        };
        if (v.opts?.scenario !== pending.scenario) return send({ t: 'setScenario', id: pending.scenario });
        if (!sc || sc.id !== pending.scenario || !sc.roster?.length) return this._cancelStart('Сервер ещё не передал состав сценария');
        if (!sc.roster.some(row => row.realm === pending.realm)) return this._cancelStart('Этой державы нет в выбранном сценарии');
        if (own.realm !== pending.realm) return send({ t: 'pickRealm', realm: pending.realm });
        const choice = v.missionChoice;
        if (!pending.start || choice && choice.chosen.length !== choice.picks || v.provinceChoice?.picked === null || v.setupPower && !v.setupPower.chosen) {
            this._cancelStart('Выберите параметры старта, затем начните кампанию.');
            if (this.hud.focusMissions) this.hud.focusMissions();
            return;
        }
        // Never redeal a human seat, including a person who has not chosen yet.
        const humans = (v.seats || []).filter(s => !s.you && !sc.roster.some(r => r.seat === s.seat && r.bot));
        const waiting = humans.filter(s => !s.realm || !s.ready);
        if (waiting.length) return this._cancelStart('Ожидаем выбор державы, миссий и готовность: ' + waiting.map(s => s.name || 'Игрок').join(', '));
        const missing = sc.roster.find(row => !(v.seats || []).some(s => s.realm === row.realm));
        if (missing) {
            const seat = Array.from({ length: Number(sc.maxSeats || v.opts.maxSeats) }, (_, i) => i)
                .find(i => !(v.seats || []).some(s => Number(s.seat) === i));
            if (seat === undefined) return this._cancelStart('Нет свободного места для ' + missing.realm);
            return send({ t: 'botSeat', seat, realm: missing.realm, level: 'easy' });
        }
        if (!own.ready) return send({ t: 'setReady', ready: true });
        send({ t: 'start' });
    },

    applyView(view) {
        if (!view || view.rooms) return;
        this.view = view;
        if (view.phase !== 'lobby' && this._pendingStart) this._cancelStart();
        const year = Number(view.opts?.startYear || 1444);
        if (this.map.year !== year) {
            this.map = EUMap.build(year);
            if (this.world.setMap) this.world.setMap(this.map);
            this.selected = null; this.selectedArea = null; this.selectedArmy = null;
            if (this.hud.setMapLayer) this.hud.setMapLayer(this.world._layer || 'political', this.map);
        }
        this.world.applyView(view);
        this.playerSeat = EUNet.seat;
        const seat = (view.seats || []).find(s => s.you) || (view.seats || []).find(s => s.seat === this.playerSeat);
        this.player = seat && seat.realm || null;
        this.hud.showLobby(view, this.client.connected);
        if (this.hud.setTurn) this.hud.setTurn(view);
        if (this.player && this.map.realms[this.player]) this.hud.setRealm(this.map.realms[this.player]);

        if (view.phase === 'lobby' || !this.player) {
            this.hud.setStats({ ducats: '—', manpower: '—', stability: '—', prestige: '—', army: '—', provinces: '—' });
            this.hud.setHand([]);
            this.hud.setEvents([], false);
            this.hud.setControls({ phase: view.phase });
            this._entered = false;
            if (this._pendingStart) this._advanceStart();
            return;
        }
        const mat = view.mats && view.mats[String(this.playerSeat)] || {};
        const provinces = view.sieges && view.sieges.provinces || [];
        const myProvinces = provinces.filter(p => p.owner === this.player).length;
        const armyUnits = (mat.armies || []).reduce((sum, army) => sum + (army.units || []).reduce((n, unit) => n + (Number(unit.count) || 0), 0), 0);
        this.hud.setStats({
            ducats: mat.ducats == null ? '—' : Math.round(mat.ducats),
            manpower: mat.manpowerAvailable == null ? '—' : Math.round(mat.manpowerAvailable),
            stability: mat.stability == null ? '—' : mat.stability,
            prestige: mat.prestige == null ? '—' : Math.round(mat.prestige),
            army: armyUnits,
            provinces: myProvinces,
        });
        this.hud.setYear((view.opts && view.opts.startYear) || this.map.year);
        const turnPhase = view.turn && view.turn.phase || '';
        const active = !view.eventResolution && !(view.battles||[]).some(b=>b.open) && !view.trade?.pending?.length && turnPhase === 'action' && Number(view.turn.seat) === Number(this.playerSeat) && !mat.hasPassed;
        if (!active && this.moveMode) {
            this.moveMode = false;
            this.selectedArmy = null;
            this._showMoveTargets([]);
            this.hud.setModeButton('move', false);
        }
        const mark = `${view.turn && view.turn.age}.${view.turn && view.turn.round}`;
        const drawTaken = mat.drawnFor === mark;
        const isHost = !!(seat && seat.host);
        const battles = view.battles || [];
        const ownBattle = battles.find(b => b.open && b.mine);
        const attackBattle = battles.find(b => b.open && Number(b.attacker) === Number(this.playerSeat));
        const ownArmies = (view.sieges && view.sieges.armies || []).filter(a => a.mine);
        const selectedArea = this.selectedArea || this.selected && this.map.provinceByName[this.selected] && this.map.provinceByName[this.selected].area;
        const ownArmyInSelectedArea = selectedArea && (view.sieges && view.sieges.armies || []).some(a =>
            a.mine && String(a.where).toLocaleLowerCase('ru') === String(selectedArea).toLocaleLowerCase('ru'));
        const selectedRow = this.selected && provinces.find(p => p.name === this.selected);
        const canBuildHere = !!active && !!selectedRow && selectedRow.owner === this.player;
        const eventsNeeded = view.events && Number(view.events.perRound) || 1;
        const eventsTaken = view.action && view.action.events && Number(view.action.events[this.playerSeat]) || 0;
        this.hud.setHand(view.hand || []);
        this.hud.setEvents(view.events && view.events.cards || [], !!active && eventsTaken < eventsNeeded);
        this.hud.setDrawTaken(drawTaken);
        if (this.hud.setContent) this.hud.setContent(view);
        this.hud.setControls({
            canAct: !!active, phase: turnPhase, isHost,
            canDraw: turnPhase === 'draw' && !drawTaken,
            canCollect: turnPhase === 'income' && !(view.income && view.income.collected),
            incomeCollected: !!(view.income && view.income.collected),
            canPass: !!active && eventsTaken >= eventsNeeded,
            canFight: !!attackBattle && !!attackBattle.canFight,
            canRetreat: !!ownBattle && !!ownBattle.retreatOptions?.length,
            canSiege: !!active && !!ownArmyInSelectedArea,
            canMove: !!active && ownArmies.length > 0,
            canBuild: canBuildHere,
            canBot: !!isHost && !!(view.bots && view.bots.canStep),
        });
        if (this.selected) this._showProvince(this.selected, false);
        else if (this.selectedArea) this._showArea(this.selectedArea, false);
        if (!this._entered) { this._entered = true; if (this.world.resetView) this.world.resetView(); }
        if (this.hud.setConnection) this.hud.setConnection(this.client.connected);
    },

    _showMoveTargets(names) {
        if (this.world && typeof this.world.showMoveTargets === 'function') {
            const source = this.selectedArmy && this.map.provinceByName[this.selectedArmy.province];
            this.world.showMoveTargets(names, source);
        }
    },

    _moveTargetsFor(army) {
        if(!army)return [];
        const areas=new Set((this.view?.movement||[]).filter(r=>r.from===army.area).map(r=>r.to));
        return [...areas].map(area=>this.map.provinces.find(p=>p.area===area)?.name).filter(Boolean);
    },

    select(meta) {
        if (!meta) return;
        if (meta.kind === 'tradeNode') {
            const info = this.world.tradeNodeInfo ? this.world.tradeNodeInfo(meta.id) : meta;
            if (!info) return;
            const T = (key, fb) => (typeof EUI18n !== 'undefined' && EUI18n.t && EUI18n.t(key) !== key) ? EUI18n.t(key) : fb;
            this.selected = null; this.selectedArea = null;
            this.world.select(null);
            if (!this._worldMode && Number.isFinite(info.x) && Number.isFinite(info.z)) this.world.focus(info.x, info.z);
            const rows = [
                [T('trade.type', 'Тип'), T(info.maritime ? 'trade.maritime' : 'trade.inland', info.maritime ? 'Морской торговый узел' : 'Сухопутный торговый узел')],
            ];
            if (info.expanded) rows.push([T('trade.status', 'Статус'), T('trade.expanded', 'Расширенный')]);
            const mText = (info.merchants || []).length
                ? info.merchants.map(m => `${EUPresentation.realm(m.realm)} (${T(m.used ? 'trade.used' : 'trade.ready', m.used ? 'использован' : 'готов')})`).join(', ')
                : T('trade.none', 'Нет');
            rows.push([T('trade.merchants', 'Купцы'), mText]);
            if (info.zones && info.zones.length) {
                rows.push([T('trade.zones', 'Морские зоны'),
                    info.zones.map(z => z.slots ? `${z.label} (${z.ships}/${z.slots})` : z.label).join(', ')]);
            }
            if (info.pirates > 0) rows.push([T('trade.pirates', 'Пираты'), String(info.pirates)]);
            if (info.provinces && info.provinces.length) {
                rows.push([T('trade.provinces', 'Провинции'), info.provinces.slice(0, 6).join(', ')]);
            }
            this.hud.showInfo(info.name, rows, []);
            return;
        }
        const token = meta.kind === 'token' ? meta.token : null;
        if (token && token.type === 'navy' && !token.province) {
            this.selected = null; this.selectedArea = null;
            this.world.select(null);
            this.world.focus(token.x, token.z);
            this.hud.showInfo(token.area || 'Флот', [
                ['Тип', 'Морская зона'],
                ['Держава', this.map.realms[token.realm] && this.map.realms[token.realm].name || token.realm],
                ['Корабли', token.count || 0],
            ], []);
            return;
        }
        const areaOnly = meta.kind === 'area';
        const name = meta.kind === 'province' ? meta.name : token && token.province;
        const province = areaOnly ? this.map.provinces.find(p => p.area === meta.name) : name && this.map.provinceByName[name];
        if (!province) return;

        if (token && token.type === 'army' && token.realm === this.player) {
            this.selectedArmy = token;
            if (this.moveMode) {
                this._showMoveTargets(this._moveTargetsFor(token));
                this.hud.toast('Выбрано войско · подсвечены доступные области');
            }
        } else if (this.moveMode) {
            if (!this.selectedArmy) {
                this.hud.toast('Сначала выберите своё войско на карте');
                return;
            }
            const sourceArea = this.selectedArmy.area;
            const route=(this.view?.movement||[]).find(r=>r.from===sourceArea&&r.to===province.area);
            if ((this.view?.scenarioLobby?.offLimitsAreas || []).includes(province.area)) return this.hud.toast('Область вне игры по выбранному сценарию');
            if (route && province.area !== sourceArea) {
                this.client.send({ t: 'move', from: sourceArea, to: province.area,...(route.via?{via:route.via}:{}) });
                this.hud.toast('Марш отправлен · войско следует к цели');
                this.moveMode = false;
                this.selectedArmy = null;
                this._showMoveTargets([]);
                this.hud.setModeButton('move', false);
            } else {
                this.hud.toast('Цель вне досягаемости · выберите подсвеченную область');
                return;
            }
        }

        this.selected = areaOnly ? null : name;
        this.selectedArea = province.area;
        if (areaOnly) this.world.selectArea(province.area);
        else this.world.select(name);
        const active = this.view && this.view.turn && this.view.turn.phase === 'action'
            && Number(this.view.turn.seat) === Number(this.playerSeat)
            && !(this.view.mats && this.view.mats[this.playerSeat]?.hasPassed);
        const hasArmy = active && (this.view.sieges && this.view.sieges.armies || []).some(a =>
            a.mine && String(a.where).toLocaleLowerCase('ru') === String(province.area).toLocaleLowerCase('ru'));
        const ownerRow = this.view && this.view.sieges && this.view.sieges.provinces.find(p => p.name === name);
        this.hud.setActionEnabled('siege', !!hasArmy);
        this.hud.setActionEnabled('build', !!active && !!ownerRow && ownerRow.owner === this.player);
        if (this.moveMode && this.selectedArmy) this._showMoveTargets(this._moveTargetsFor(this.selectedArmy));
        if (areaOnly) this._showArea(province.area);
        else this._showProvince(name);
    },

    _showArea(area, open = true) {
        const rows = this.view?.sieges?.provinces || [];
        const cities = this.map.provinces.filter(p => p.area === area).map(p => {
            const row = rows.find(r => r.name === p.name);
            return { ...p, owner: row ? (row.owner === 'npr' ? row.npr : row.owner) : p.owner };
        });
        const armies = (this.view?.sieges?.armies || []).filter(a => String(a.where).toLowerCase() === area.toLowerCase());
        const printed = this.map.areaByName && this.map.areaByName[area];
        if (this.hud.showArea) this.hud.showArea(area, cities, armies, { open,
            faith: EUPresentation.areaFaith(area, this.view, printed?.religion), hre: printed?.hre,
            hreLeft: EUPresentation.leftHre(area, this.view), offLimits: (this.view?.scenarioLobby?.offLimitsAreas || []).includes(area) });
    },

    _showProvince(name, open = true) {
        const province = this.map.provinceByName[name];
        if (!province) return;
        const row = this.view && this.view.sieges && this.view.sieges.provinces.find(p => p.name === name);
        const owner = row ? (row.owner === 'npr' ? row.npr : row.owner) : province.owner;
        const realm = owner && this.map.realms[owner];
        const rows = [
            ['Владелец', realm ? realm.name : owner || 'нейтральная'],
            ['Область', province.area || '—'],
            ['Размер', province.size ? 'большая' : 'малая'],
            ['Налог', province.tax || 0],
            ['Религия области', EUPresentation.religion(EUPresentation.areaFaith(province.area, this.view, province.religion)).label],
            ['Граница СРИ', province.hre ? 'внутри' : 'снаружи'],
            ['Порт', province.port ? 'есть' : 'нет'],
            ['Столица', province.capital ? 'да' : 'нет'],
        ];
        const armies = this.view && this.view.sieges && this.view.sieges.armies.filter(a =>
            String(a.where).toLocaleLowerCase('ru') === String(province.area).toLocaleLowerCase('ru')) || [];
        const tags = [];
        if ((this.view?.scenarioLobby?.offLimitsAreas || []).includes(province.area)) tags.push('Вне игры по выбранному сценарию');
        if (EUPresentation.leftHre(province.area, this.view)) tags.push('Жетон «Вне СРИ»');
        else if (province.hre) tags.push('Земли Священной Римской империи');
        if (row && row.occupiedBy) tags.push('Оккупация: ' + (this.map.realms[row.occupiedBy]?.name || row.occupiedBy));
        for (const army of armies) tags.push((army.mine ? 'Ваше войско' : army.realm) + ' · сила ' + army.strength);
        if (!armies.length) tags.push('Войск в области нет');
        this.hud.showInfo(province.name, rows, tags, { owner, area: province.area, open });
    },

    action(action) {
        if (!this.view) return this.hud.toast('Нет соединения с сервером');
        const active = this.view.turn && this.view.turn.phase === 'action'
            && Number(this.view.turn.seat) === Number(this.playerSeat)
            && !(this.view.mats && this.view.mats[this.playerSeat]?.hasPassed);
        if (action === 'center') return this._center();
        if (action === 'bot') return this.client.send({ t: 'botTurn' });
        if (action === 'draw') return this.client.send({ t: 'drawCards' });
        if (action === 'collect') return this.client.send({ t: 'collect' });
        if (action === 'phase') return this.client.send({ t: this.view.turn?.phase === 'peace' ? this.view.peace?.phaseCommand || 'peaceStep' : 'nextPhase' });
        if (action === 'pass') return this.client.send({ t: 'pass' });
        if (action === 'fight') {
            const battle = (this.view.battles || []).find(b => b.open && Number(b.attacker) === Number(this.playerSeat));
            if (battle) return this.client.send({ t: 'fight', where: battle.where });
        }
        if (action === 'retreat') {
            const battle = (this.view.battles || []).find(b => b.open && b.mine);
            if (battle) return this.hud.openRetreat(battle);
        }
        if (action === 'siege') {
            const area = this.selectedArea || this.selected && this.map.provinceByName[this.selected] && this.map.provinceByName[this.selected].area;
            if (area) return this.client.send({ t: 'siege', where: area });
        }
        if (action === 'move') {
            if (!active) return this.hud.toast('Марш доступен только в вашу фазу действий');
            this.moveMode = !this.moveMode;
            this.hud.setModeButton('move', this.moveMode);
            if (!this.moveMode) {
                this._showMoveTargets([]);
                this.hud.toast('Режим марша выключен');
                return;
            }
            const armies = (this.view.sieges && this.view.sieges.armies || []).filter(a => a.mine);
            if (!this.selectedArmy && armies.length === 1) {
                const own = armies[0];
                const p = this.map.provinces.find(x => String(x.area).toLocaleLowerCase('ru') === String(own.where).toLocaleLowerCase('ru'));
                if (p) this.selectedArmy = { type: 'army', realm: this.player, area: own.where, province: p.name };
            }
            if (this.selectedArmy) {
                this._showMoveTargets(this._moveTargetsFor(this.selectedArmy));
                this.hud.toast('Выберите подсвеченную соседнюю область');
            } else {
                this._showMoveTargets([]);
                this.hud.toast('Щёлкните по своему войску, затем по подсвеченной области');
            }
            return;
        }
        if (!active) return this.hud.toast('Сейчас действие недоступно: ход не ваш');
        if (action === 'end') this.client.send({ t: 'endTurn' });
        if (action === 'build') {
            const province = this.selected && this.map.provinceByName[this.selected];
            const row = province && (this.view.sieges && this.view.sieges.provinces || []).find(p => p.name === province.name);
            if (!province) return this.hud.toast('Выберите свою провинцию для набора');
            if (!row || row.owner !== this.player) return this.hud.toast('Набор возможен только в вашей провинции');
            this.client.send({ t: 'recruit', lines: [{ type: 'infantry', where: province.area, count: 1 }] });
            this.hud.toast('Запрошен набор 1 пехотного отряда');
        }
    },

    _focusRealm(id) {
        const owned = new Set((this.view && this.view.sieges && this.view.sieges.provinces || [])
            .filter(p => p.owner === id).map(p => p.name));
        const p = this.map.provinces.find(p => owned.has(p.name) && p.capital)
            || this.map.provinces.find(p => owned.has(p.name));
        if (p) this.world.focus(p.x, p.z, 3600);
    },

    _center() {
        if (!this.player) return;
        const realm = this.map.realms[this.player];
        if (!realm) return;
        const owned = new Set((this.view && this.view.sieges && this.view.sieges.provinces || [])
            .filter(p => p.owner === this.player).map(p => p.name));
        const province = this.map.provinces.find(p => owned.has(p.name) && p.capital)
            || this.map.provinces.find(p => owned.has(p.name));
        if (province) this.world.focus(province.x, province.z, 3600);
    },
};

if (typeof window !== 'undefined') window.EUGame3D = EUGame3D;
if (typeof module !== 'undefined') module.exports = EUGame3D;
