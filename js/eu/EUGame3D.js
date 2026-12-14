// EUGame3D.js — 3D client/controller. All game state comes from EUView over
// EUNet; this file sends intents only. It may derive display values and map a
// server Area onto the fixed province geometry, but it never changes ownership,
// resources, armies, turns, or resolves rules locally.

const EUGame3D = {
    map: null, world: null, hud: null, client: null,
    view: null, player: null, playerSeat: null,
    selected: null, selectedArmy: null, moveMode: false,
    _pendingStart: null, _entered: false,

    init({ map, world, hud, client }) {
        this.map = map; this.world = world; this.hud = hud; this.client = client;
        this.selected = null; this.selectedArmy = null; this.moveMode = false;
        this._pendingStart = null; this._entered = false;
        hud.onAction(action => this.action(action));
        if (hud.onViewAction) hud.onViewAction((action, payload) => {
            if (action === 'zoom-in') world.zoomBy(0.82);
            else if (action === 'zoom-out') world.zoomBy(1.22);
            else if (action === 'home') world.resetView();
            else if (action === 'center') this._center();
            else if (action === 'colonies') world.focus(-2860, 200, 4200);
            else if (action === 'tilt' && world.toggleTilt) world.toggleTilt();
            else if (action === 'layer' && world.setPolitical) world.setPolitical(payload === 'political');
            else if (action === 'province') {
                const p = map.provinceByName[payload];
                if (p) { this.select({ kind: 'province', name: p.name }); world.focus(p.x, p.z, 2400); }
            } else if (action === 'realm') this._focusRealm(payload);
            else if (action === 'cancel') {
                if (this.moveMode) this.action('move');
                this.selected = null; this.selectedArmy = null; world.select(null); hud.hideInfo();
                if (this.view) this.applyView(this.view);
            }
        });
        hud.onLobby((action, payload) => this.lobbyAction(action, payload));
        hud.onCard(card => this.client.send(card.discard
            ? { t: 'discardCard', instance: card.instance }
            : { t: 'keepCard', instance: card.instance, keep: card.keep }));
        hud.onEvent(event => this.client.send({ t: 'takeEvent', event: event.event, option: event.option || undefined }));
        world.onSelect(meta => this.select(meta));
        if (world.onHover && hud.showHover) world.onHover((p, point, row) => hud.showHover(p, point, row));
        hud.showLobby(null, false);
        hud.setControls({ canAct: false, phase: 'подключение' });
        client.init({
            onView: view => this.applyView(view),
            onReject: reject => hud.toast(reject.message || 'Команда отклонена сервером'),
            onConnect: () => { hud.showLobby(this.view, client.connected); if (hud.setConnection) hud.setConnection(true); },
            onDisconnect: () => { hud.showLobby(this.view, false); if (hud.setConnection) hud.setConnection(false); hud.toast('Соединение с сервером потеряно'); },
        });
    },

    lobbyAction(action, payload) {
        if (action === 'create') {
            this.client.createRoom(payload.name);
            this.hud.toast('Создаём комнату…');
        } else if (action === 'join') {
            if (!payload.code) return this.hud.toast('Введите код комнаты');
            EUNet.join(payload.code, payload.name);
            this.hud.toast('Подключаемся к комнате…');
        } else if (action === 'pick') {
            this.client.send({ t: 'pickRealm', realm: payload.realm });
        } else if (action === 'ready') {
            const mine = this.view && (this.view.seats || []).find(s => s.you);
            this.client.send({ t: 'setReady', ready: !(mine && mine.ready) });
        } else if (action === 'start') {
            if (!this.client.connected) {
                this._pendingStart = payload.realm || 'england';
                this.client.createRoom(payload.name || 'Игрок');
                this.hud.toast('Разворачиваем поле…');
            } else this._startCampaign(payload.realm);
        }
    },

    _startCampaign(realm) {
        const v = this.view;
        if (!v || v.phase !== 'lobby') return this.hud.toast('Сначала создайте или подключитесь к комнате');
        const own = (v.seats || []).find(s => s.you);
        if (!own || !own.host) return this.hud.toast('Запустить партию может создатель комнаты');
        const chosen = realm || own.realm || 'england';
        const maxSeats = Number(v.opts && v.opts.maxSeats) || 4;
        if (maxSeats < 2) return this.hud.toast('Для кампании нужно минимум два места');
        const roster = v.scenarioLobby && v.scenarioLobby.roster || [];
        const bots = [];
        if (roster.length) {
            for (const row of roster) if (row.realm !== chosen && row.realm) bots.push(row.realm);
        } else {
            const playable = (EU_DATA.realms.realms || []).filter(r => r.setup && r.setup.provinces && r.setup.provinces.length);
            const ids = playable.map(r => r.id).filter(id => id !== chosen);
            const preferred = ['france', 'castile', 'austria', 'ottomans', 'poland', 'venice', 'england'];
            for (const id of preferred.concat(ids)) {
                if (id !== chosen && !bots.includes(id) && bots.length < maxSeats - 1) bots.push(id);
            }
        }
        this.client.send({ t: 'pickRealm', realm: chosen });
        // Leave every human seat intact when starting a network table.
        const occupied = new Set((v.seats || []).map(s => Number(s.seat)));
        const takenRealms = new Set((v.seats || []).map(s => s.realm));
        const vacancies = Array.from({ length: maxSeats }, (_, i) => i).filter(i => !occupied.has(i));
        bots.filter(id => !takenRealms.has(id)).slice(0, vacancies.length).forEach((id, i) => this.client.send({
            t: 'botSeat', seat: vacancies[i], realm: id, level: 'easy',
        }));
        this.client.send({ t: 'setReady', ready: true });
        this.client.send({ t: 'start' });
        this.hud.toast('Отправлен запрос на запуск партии');
    },

    applyView(view) {
        if (!view || view.rooms) return;
        this.view = view;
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
            if (this._pendingStart && seat && seat.host && view.phase === 'lobby') {
                const chosen = this._pendingStart; this._pendingStart = null; this._startCampaign(chosen);
            }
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
        const active = turnPhase === 'action' && Number(view.turn.seat) === Number(this.playerSeat) && !mat.hasPassed;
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
        const ownBattle = battles.find(b => b.open && (Number(b.attacker) === Number(this.playerSeat) || Number(b.defender) === Number(this.playerSeat)));
        const attackBattle = battles.find(b => b.open && Number(b.attacker) === Number(this.playerSeat));
        const ownArmies = (view.sieges && view.sieges.armies || []).filter(a => a.mine);
        const selectedArea = this.selected && this.map.provinceByName[this.selected] && this.map.provinceByName[this.selected].area;
        const ownArmyInSelectedArea = selectedArea && (view.sieges && view.sieges.armies || []).some(a =>
            a.mine && String(a.where).toLocaleLowerCase('ru') === String(selectedArea).toLocaleLowerCase('ru'));
        const selectedRow = this.selected && provinces.find(p => p.name === this.selected);
        const canBuildHere = !!active && !!selectedRow && selectedRow.owner === this.player;
        const eventsNeeded = view.events && Number(view.events.perRound) || 1;
        const eventsTaken = view.action && view.action.events && Number(view.action.events[this.playerSeat]) || 0;
        this.hud.setHand(view.hand || []);
        this.hud.setEvents(view.events && view.events.cards || [], !!active && eventsTaken < eventsNeeded);
        this.hud.setDrawTaken(drawTaken);
        this.hud.setControls({
            canAct: !!active, phase: turnPhase, isHost,
            canDraw: turnPhase === 'draw' && !drawTaken,
            canCollect: turnPhase === 'income' && !(view.income && view.income.collected),
            incomeCollected: !!(view.income && view.income.collected),
            canPass: !!active && eventsTaken >= eventsNeeded,
            canFight: !!active && !!attackBattle,
            canRetreat: !!ownBattle,
            canSiege: !!active && !!ownArmyInSelectedArea,
            canMove: !!active && ownArmies.length > 0,
            canBuild: canBuildHere,
            canBot: !!isHost && !!(view.bots && view.bots.canStep),
        });
        if (this.selected) this._showProvince(this.selected, false);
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
        if (!army || !army.province) return [];
        const sourceArea = String(army.area || '').toLocaleLowerCase('ru');
        const byArea = new Map();
        for (const name of this.map.neighborsOf(army.province)) {
            const province = this.map.provinceByName[name];
            if (!province || String(province.area || '').toLocaleLowerCase('ru') === sourceArea) continue;
            const key = String(province.area || '').toLocaleLowerCase('ru');
            if (!byArea.has(key)) byArea.set(key, province.name);
        }
        return [...byArea.values()];
    },

    select(meta) {
        if (!meta) return;
        const token = meta.kind === 'token' ? meta.token : null;
        if (token && token.type === 'navy' && !token.province) {
            this.selected = null;
            this.world.select(null);
            this.world.focus(token.x, token.z);
            this.hud.showInfo(token.area || 'Флот', [
                ['Тип', 'Морская зона'],
                ['Держава', this.map.realms[token.realm] && this.map.realms[token.realm].name || token.realm],
                ['Корабли', token.count || 0],
            ], []);
            return;
        }
        const name = meta.kind === 'province' ? meta.name : token && token.province;
        const province = name && this.map.provinceByName[name];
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
            const isNeighbor = this.map.neighborsOf(this.selectedArmy.province).some(n => {
                const p = this.map.provinceByName[n]; return p && p.area === province.area;
            });
            if (isNeighbor && province.area !== sourceArea) {
                this.client.send({ t: 'move', from: sourceArea, to: province.area });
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

        this.selected = name;
        this.world.select(name);
        const active = this.view && this.view.turn && this.view.turn.phase === 'action'
            && Number(this.view.turn.seat) === Number(this.playerSeat)
            && !(this.view.mats && this.view.mats[this.playerSeat]?.hasPassed);
        const hasArmy = active && (this.view.sieges && this.view.sieges.armies || []).some(a =>
            a.mine && String(a.where).toLocaleLowerCase('ru') === String(province.area).toLocaleLowerCase('ru'));
        const ownerRow = this.view && this.view.sieges && this.view.sieges.provinces.find(p => p.name === name);
        this.hud.setActionEnabled('siege', !!hasArmy);
        this.hud.setActionEnabled('build', !!active && !!ownerRow && ownerRow.owner === this.player);
        if (this.moveMode && this.selectedArmy) this._showMoveTargets(this._moveTargetsFor(this.selectedArmy));
        this._showProvince(name);
    },

    _showProvince(name, open = true) {
        const province = this.map.provinceByName[name];
        if (!province) return;
        const row = this.view && this.view.sieges && this.view.sieges.provinces.find(p => p.name === name);
        const owner = row && (row.owner === 'npr' ? row.npr : row.owner);
        const realm = owner && this.map.realms[owner];
        const rows = [
            ['Владелец', realm ? realm.name : owner || 'нейтральная'],
            ['Область', province.area || '—'],
            ['Размер', province.size ? 'большая' : 'малая'],
            ['Налог', province.tax || 0],
            ['Религия', ({ catholic: 'Католичество', orthodox: 'Православие', sunni: 'Суннизм', shia: 'Шиизм', protestant: 'Протестантизм', diverse: 'Смешанная', pagan: 'Язычество' })[province.religion] || province.religion || '—'],
            ['Порт', province.port ? 'есть' : 'нет'],
            ['Столица', province.capital ? 'да' : 'нет'],
        ];
        const armies = this.view && this.view.sieges && this.view.sieges.armies.filter(a =>
            String(a.where).toLocaleLowerCase('ru') === String(province.area).toLocaleLowerCase('ru')) || [];
        const tags = [];
        if (province.hre) tags.push('Священная Римская империя');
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
        if (action === 'phase') return this.client.send({ t: 'nextPhase' });
        if (action === 'pass') return this.client.send({ t: 'pass' });
        if (action === 'fight') {
            const battle = (this.view.battles || []).find(b => b.open && Number(b.attacker) === Number(this.playerSeat));
            if (battle) return this.client.send({ t: 'fight', where: battle.where });
        }
        if (action === 'retreat') {
            const battle = (this.view.battles || []).find(b => b.open && (Number(b.attacker) === Number(this.playerSeat) || Number(b.defender) === Number(this.playerSeat)));
            if (battle) return this.client.send({ t: 'retreat', where: battle.where });
        }
        if (action === 'siege') {
            const area = this.selected && this.map.provinceByName[this.selected] && this.map.provinceByName[this.selected].area;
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
