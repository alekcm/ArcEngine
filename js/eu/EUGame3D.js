// EUGame3D.js — 3D client/controller. All game state comes from EUView over
// EUNet; this file sends intents only. It may derive display values and map a
// server Area onto the fixed province geometry, but it never changes ownership,
// resources, armies, turns, or resolves rules locally.

const EUGame3D = {
    map: null, world: null, hud: null, client: null,
    view: null, player: null, playerSeat: null,
    selected: null, selectedArmy: null, moveMode: false,

    init({ map, world, hud, client }) {
        this.map = map; this.world = world; this.hud = hud; this.client = client;
        hud.onAction(action => this.action(action));
        hud.onLobby((action, payload) => this.lobbyAction(action, payload));
        hud.onCard(card => this.client.send({ t: 'keepCard', instance: card.instance, keep: card.keep }));
        hud.onEvent(event => this.client.send({ t: 'takeEvent', event: event.event, option: event.option || undefined }));
        world.onSelect(meta => this.select(meta));
        hud.showLobby(null, false);
        hud.setControls({ canAct: false, phase: 'подключение' });
        client.init({
            onView: view => this.applyView(view),
            onReject: reject => hud.toast(reject.message || 'Команда отклонена сервером'),
            onConnect: () => hud.showLobby(this.view, client.connected),
            onDisconnect: () => hud.toast('Соединение с сервером потеряно'),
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
            this._startCampaign(payload.realm);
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
        bots.slice(0, maxSeats - 1).forEach((id, i) => this.client.send({
            t: 'botSeat', seat: i + 1, realm: id, level: 'easy',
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
        if (this.player && this.map.realms[this.player]) this.hud.setRealm(this.map.realms[this.player]);

        if (view.phase === 'lobby' || !this.player) {
            this.hud.setStats({ ducats: '—', manpower: '—', stability: '—', prestige: '—', army: '—', provinces: '—' });
            this.hud.setHand([]);
            this.hud.setEvents([], false);
            this.hud.setControls({ phase: view.phase });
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
        const active = turnPhase === 'action' && Number(view.turn.seat) === Number(this.playerSeat);
        const mark = `${view.turn && view.turn.age}.${view.turn && view.turn.round}`;
        const drawTaken = mat.drawnFor === mark;
        const isHost = !!(seat && seat.host);
        const battles = view.battles || [];
        const ownBattle = battles.find(b => b.open && (Number(b.attacker) === Number(this.playerSeat) || Number(b.defender) === Number(this.playerSeat)));
        const attackBattle = battles.find(b => b.open && Number(b.attacker) === Number(this.playerSeat));
        const selectedArea = this.selected && this.map.provinceByName[this.selected] && this.map.provinceByName[this.selected].area;
        const ownArmyInSelectedArea = selectedArea && (view.sieges && view.sieges.armies || []).some(a =>
            a.mine && String(a.where).toLocaleLowerCase('ru') === String(selectedArea).toLocaleLowerCase('ru'));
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
        });
        if (this.selected) this._showProvince(this.selected);
    },

    select(meta) {
        if (!meta) return;
        let name = meta.kind === 'province' ? meta.name : meta.kind === 'token' ? meta.token.province : null;
        if (!name) return;
        const province = this.map.provinceByName[name];
        if (!province) return;
        if (meta.kind === 'token' && meta.token.type === 'army' && meta.token.realm === this.player) {
            this.selectedArmy = meta.token;
        }
        if (this.moveMode && this.selectedArmy && province.area !== this.selectedArmy.area) {
            const sourceArea = this.selectedArmy.area;
            const isNeighbor = this.map.neighborsOf(this.selectedArmy.province).some(n => {
                const p = this.map.provinceByName[n]; return p && p.area === province.area;
            });
            if (isNeighbor) {
                this.client.send({ t: 'move', from: sourceArea, to: province.area });
                this.hud.toast('Марш отправлен серверу');
                this.moveMode = false; this.hud.setModeButton('move', false);
                return;
            }
            this.hud.toast('Выберите соседнюю область');
        }
        this.selected = name;
        this.world.select(name);
        const active = this.view && this.view.turn && this.view.turn.phase === 'action'
            && Number(this.view.turn.seat) === Number(this.playerSeat);
        const hasArmy = active && (this.view.sieges && this.view.sieges.armies || []).some(a =>
            a.mine && String(a.where).toLocaleLowerCase('ru') === String(province.area).toLocaleLowerCase('ru'));
        this.hud.setActionEnabled('siege', !!hasArmy);
        this._showProvince(name);
    },

    _showProvince(name) {
        const province = this.map.provinceByName[name];
        if (!province) return;
        const row = this.view && this.view.sieges && this.view.sieges.provinces.find(p => p.name === name);
        const owner = row && row.owner;
        const realm = owner && this.map.realms[owner];
        const rows = [
            ['Владелец', realm ? realm.name : owner || 'нейтральная'],
            ['Область', province.area || '—'],
            ['Размер', province.size ? 'большая' : 'малая'],
            ['Религия', province.religion || '—'],
            ['Порт', province.port ? 'да' : 'нет'],
            ['Столица', province.capital ? 'да' : 'нет'],
        ];
        const army = this.view && this.view.sieges && this.view.sieges.armies.find(a =>
            String(a.where).toLocaleLowerCase('ru') === String(province.area).toLocaleLowerCase('ru'));
        const tags = [];
        if (province.hre) tags.push('HRE');
        if (row && row.occupiedBy) tags.push('Занята: ' + row.occupiedBy);
        if (army) tags.push('Войско: ' + army.realm + (army.strength ? ' · сила ' + army.strength : ''));
        this.hud.showInfo(province.name, rows, tags);
    },

    action(action) {
        if (!this.view) return this.hud.toast('Нет соединения с сервером');
        const active = this.view.turn && this.view.turn.phase === 'action' && Number(this.view.turn.seat) === Number(this.playerSeat);
        if (action === 'center') return this._center();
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
            this.moveMode = !this.moveMode;
            if (this.moveMode && !this.selectedArmy) {
                const armies = this.view.sieges && this.view.sieges.armies || [];
                const own = armies.find(a => a.mine);
                const p = own && this.map.provinces.find(x => String(x.area).toLocaleLowerCase('ru') === String(own.where).toLocaleLowerCase('ru'));
                if (own && p) this.selectedArmy = { type: 'army', realm: this.player, area: own.where, province: p.name };
            }
            this.hud.setModeButton('move', this.moveMode);
            this.hud.toast(this.moveMode ? 'Выберите соседнюю область' : 'Режим марша выключен');
            return;
        }
        if (!active) return this.hud.toast('Сейчас действие недоступно: ход не ваш');
        if (action === 'end') this.client.send({ t: 'endTurn' });
        if (action === 'build') {
            const area = this.selected && this.map.provinceByName[this.selected] && this.map.provinceByName[this.selected].area;
            const fallback = this.view.sieges && this.view.sieges.armies.find(a => a.mine);
            const where = area || (fallback && fallback.where);
            if (!where) return this.hud.toast('Выберите область для набора');
            this.client.send({ t: 'recruit', lines: [{ type: 'infantry', where, count: 1 }] });
        }
    },

    _center() {
        if (!this.player) return;
        const realm = this.map.realms[this.player];
        if (!realm) return;
        const owned = new Set((this.view && this.view.sieges && this.view.sieges.provinces || [])
            .filter(p => p.owner === this.player).map(p => p.name));
        const province = this.map.provinces.find(p => owned.has(p.name));
        if (province) this.world.focus(province.x, province.z);
    },
};

if (typeof window !== 'undefined') window.EUGame3D = EUGame3D;
if (typeof module !== 'undefined') module.exports = EUGame3D;
