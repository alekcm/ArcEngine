// EUGame3D.js — 3D client/controller. All game state comes from EUView over
// EUNet; this file sends intents only. It may derive display values and map a
// server Area onto the fixed province geometry, but it never changes ownership,
// resources, armies, turns, or resolves rules locally.

const EUGame3D = {
    map: null, world: null, hud: null, client: null,
    view: null, player: null, playerSeat: null,
    selected: null, selectedArea: null, selectedArmy: null, selectedNavy: null, selectedTradeNode: null, selectedSea: null, selectedRealm: null,
    moveMode: false, navalMode: false,
    _pendingStart: null, _entered: false, _worldMode: false, _autoBot: false, _autoBotTimer: 0, _lastLogSeq: 0,
    _mapConfirmChip: null, _mapConfirmAway: null, _mapConfirmEsc: null,

    _T(key, vars, fb) {
        if (typeof EUI18n !== 'undefined' && EUI18n && typeof EUI18n.t === 'function') {
            const v = EUI18n.t(key, vars);
            if (v && v !== key) return v;
        }
        return fb != null ? fb : key;
    },
    _isActive() {
        const v = this.view;
        if (!v || v.phase !== 'play') return false;
        const mat = v.mats && v.mats[String(this.playerSeat)];
        return !v.eventResolution && (!(v.battles || []).some(b => b.open) || mat?.freeActivations?.move > 0) && !v.trade?.pending?.length
            && v.turn && v.turn.phase === 'action' && Number(v.turn.seat) === Number(this.playerSeat)
            && !(mat && mat.hasPassed);
    },
    _canPrepare() { return !!(this.view?.planningMode && this.player && Number.isInteger(this.playerSeat)); },
    _canInteract() { return this._isActive() || this._canPrepare(); },
    _eventDecisionSignature(decision) {
        return JSON.stringify([decision?.group || '', decision?.text || '', (decision?.variants || []).map(v => [v.id, (v.choices || []).map(c => c.key)])]);
    },
    _eventContentView(view) {
        const draft = this._eventDraft, pending = view?.eventResolution;
        if (!draft || !pending || draft.event !== pending.id) return view;
        return { ...view, preparedEvent: { ...draft, matches: !!pending.decision && draft.signature === this._eventDecisionSignature(pending.decision) } };
    },
    _order(command, confirmed = false) {
        if (command?.t === 'convertArea' && !confirmed && this.hud.openConversionForecast) {
            const view = this.view;
            this.hud.openConversionForecast(view, command.area, () => {
                if (view !== this.view) return this.hud.toast(this._T('notice.mapChanged', null, 'Карта изменилась. Выберите область ещё раз.'));
                this._order(command, true);
            });
            return true;
        }
        if (command?.t === 'setAutoIncome') return this.client.send(command);
        if (command?.t === 'eventMapVariantChanged') { this._syncEventMapTargets(this._liveView || {}); return true; }
        if (command?.t === 'prepareEventAnswer') {
            const pending = this._liveView?.eventResolution, preview = pending?.preview;
            const variant = preview?.variants?.find(v => v.id === command.reward);
            if (!variant || pending.id !== command.id) return false;
            this._eventDraft = { event: pending.id, code: typeof EUNet !== 'undefined' ? EUNet.code : null, seat: this.playerSeat, realm: this.player, signature: this._eventDecisionSignature(preview), reward: command.reward, targets: command.targets || {}, label: variant.label || variant.id };
            this.hud.setContent?.(this._eventContentView(this.view));
            this._syncEventMapTargets(this._liveView || {});
            this.hud.toast(this._T('notice.savedAnswer', null, 'Только вы видите этот черновик. Подтвердите ответ, когда придёт ваша очередь.'));
            return true;
        }
        if (command?.t === 'discardEventDraft') {
            this._eventDraft = null; this.hud.setContent?.(this._eventContentView(this.view)); this._syncEventMapTargets(this._liveView || {}); return true;
        }
        if (command?.t === 'confirmEventDraft') {
            const draft = this._eventDraft, pending = this._liveView?.eventResolution;
            if (!draft || pending?.id !== draft.event || !pending.decision || draft.signature !== this._eventDecisionSignature(pending.decision)) {
                this.hud.toast(this._T('notice.changedAnswer', null, 'Варианты изменились. Выберите вариант ещё раз.')); return false;
            }
            const sent = this.client.send({ t: 'answerEvent', event: draft.event, decision: pending.decision.token, reward: draft.reward, targets: draft.targets });
            if (sent !== false) { draft.sent = true; draft.sentToken = pending.decision.token; }
            return sent;
        }
        // A live Reaction is not a draft, even when planning another Turn.
        const liveCard = command?.t === 'playCard' && this._liveView?.hand?.find(c => c.instance === command.instance);
        if (liveCard?.id?.startsWith('MIL-04-') && liveCard.canPlay) return this.client.send(command);
        if (!this._canPrepare()) return this.client.send(command);
        if (typeof EUPlanning === 'undefined' || !EUPlanning.allowedCustom.has(command?.t)) {
            this.hud.toast(this._T('notice.noDraft', null, 'Для этого действия нельзя создать черновик. Дождитесь своего хода.')); return false;
        }
        this.planAction('save', EUPlanning.fromCommand(command, this.view)); return true;
    },
    _myNavies() {
        const mat = this.view?.mats?.[String(this.playerSeat)];
        const out = [];
        for (const f of mat?.armies || []) {
            const ships = (f.units || []).filter(u => ['lightShip', 'heavyShip', 'galley'].includes(u.type) && Number(u.count || 0) > 0);
            if (!ships.length) continue;
            const count = ships.reduce((n, u) => n + Number(u.count || 0), 0);
            const where = String(f.where || '');
            const port = /^port:/i.test(where) && this.map?.provinceByName?.[where.slice(5)];
            const pos = port || (this.map?.seaPositionOf && this.map.seaPositionOf(where)) || this.map?.areaPositionByName?.[where] || null;
            out.push({ where, ships, count, hasLight: ships.some(u => u.type === 'lightShip'),
                province: port ? port.name : null, x: pos ? pos.x : 0, z: pos ? pos.z : 0 });
        }
        return out;
    },
    _seaLabel(where) {
        if (this.world && typeof this.world.seaLabel === 'function') return this.world.seaLabel(where);
        return String(where || '');
    },
    _navalTargetsFor(where) {
        if (!where) return [];
        return (this.view?.naval || []).filter(r => r.from === where);
    },
    _stopAutoBot() {
        clearTimeout(this._autoBotTimer); this._autoBotTimer = 0;
        if (this._autoBot) {
            this._autoBot = false;
            if (this.hud && this.hud.setAutoBot) this.hud.setAutoBot(false);
        }
    },
    _exitModes(keepPreview = false) {
        this.pendingAreaAct = null;
        if (this.moveMode) {
            this.moveMode = false;
            this.hud.setModeButton('move', false);
        }
        if (this.navalMode) {
            this.navalMode = false;
            this.hud.setModeButton('naval', false);
        }
        if (this.world.setTargetCursor) this.world.setTargetCursor(null);
        if (this.hud.setTargetState) this.hud.setTargetState(null);
        if (!keepPreview) {
            this._showMoveTargets([]);
            if (this.world.showNavalTargets) this.world.showNavalTargets([]);
        }
    },
    _clearSelection() {
        this._exitModes();
        this.selected = null; this.selectedArea = null; this.selectedArmy = null;
        this.selectedNavy = null; this.selectedTradeNode = null; this.selectedSea = null;
        this.world.select(null);
        if (this.world.selectToken) this.world.selectToken(null);
        if (this.hud.hideInfo) this.hud.hideInfo();
        this._refreshGuide();
    },

    init({ map, world, hud, client }) {
        this.map = map; this.world = world; this.hud = hud; this.client = client;
        if (hud.bindMapHints && world._labelRoot) hud.bindMapHints(world._labelRoot);
        // The confirm popup opens under the cursor: remember where the pointer
        // is, so the window never has to guess from a stale province anchor.
        if (typeof document !== 'undefined' && document.addEventListener && !this._pointerBound) {
            this._pointerBound = true;
            document.addEventListener('pointermove', ev => { this._pointer = { x: ev.clientX, y: ev.clientY }; }, { passive: true });
        }
        this.selected = null; this.selectedArea = null; this.selectedArmy = null;
        this.selectedNavy = null; this.selectedTradeNode = null; this.selectedSea = null;
        this._eventDraft = null;
        this.moveMode = false; this.navalMode = false; this._eventMapKey = ''; this._eventMapTargets = null;
        clearTimeout(this._startTimer); this._startTimer = 0; this._pendingStart = null; this._entered = false; this._feedSeen = null; this._lastLogSeq = 0; this._plan = null; this._planOwner = null; this._planPrompted = false; this._planSent = null; this._planUncertain = false; this._planCheck = null; this._planCheckedSeq = null; this._stopAutoBot();
        hud.onAction(action => this.action(action));
        if (hud.onPlan) hud.onPlan((action, draft) => this.planAction(action, draft));
        if (hud.onViewAction) hud.onViewAction((action, payload) => {
            if (action === 'zoom-in') world.zoomBy(0.82);
            else if (action === 'zoom-out') world.zoomBy(1.22);
            else if (action === 'home') { this._worldMode = false; world.resetView(); }
            else if (action === 'world' && world.setWorldMode) { this._worldMode = !this._worldMode; world.setWorldMode(this._worldMode); }
            else if (action === 'center') this._center();
            else if (action === 'tilt' && world.toggleTilt) world.toggleTilt();
            else if (action === 'layer' && world.setLayer) world.setLayer(payload);
            else if (action === 'save-game') { if (!this.client.save?.()) hud.toast(this._T('reason.offline', null, 'Нет связи с сервером.')); }
            else if (action === 'undo') { this._stopAutoBot(); this.client.send({ t: 'undo', steps: 1 }); }
            else if (action === 'autobot') {
                if (this._autoBot) this._stopAutoBot();
                else if (this.view?.bots?.canStep) {
                    this._autoBot = true;
                    if (this.hud.setAutoBot) this.hud.setAutoBot(true);
                    this.client.send({ t: 'botTurnAll' });
                }
            } else if (action === 'province') {
                const p = this.map.provinceByName[payload];
                if (p) { this.select({ kind: 'province', name: p.name }); world.focus(p.x, p.z, 2400); }
            } else if (action === 'area') {
                const p = this.map.provinces.find(x => x.area === payload);
                this.select({ kind: 'area', name: payload });
                if (p) world.focus(p.x, p.z, 3000);
            } else if (action === 'tradeNode') {
                if (world.setLayer) world.setLayer('trade');
                if (hud.setMapLayer) hud.setMapLayer('trade');
                this.select({ kind: 'tradeNode', id: payload });
            } else if (action === 'sea') {
                const pos = this.map.seaPositionOf && this.map.seaPositionOf(payload);
                this._showSeaZone(payload, true);
                if (pos) world.focus(pos.x, pos.z, 3200);
            } else if (action === 'force' && payload) {
                this._focusForce(payload.type, payload.where);
            } else if (action === 'infoAct' && payload) {
                this._handleInfoAction(payload);
            } else if (action === 'pickArea' && payload) {
                this._startAreaPick(payload);
            } else if (action === 'realm') this._focusRealm(payload);
            else if (action === 'realmDetails') this._showRealm(payload, true, true);
            else if (action === 'focusRealmMap') {
                const ok = world.highlightEntity && world.highlightEntity({ kind: 'realm', id: payload });
                if (!ok && hud.toast) {
                    const name = EUPresentation.realm(payload);
                    const ru = typeof EUI18n === 'undefined' || EUI18n.lang !== 'en';
                    hud.toast(ru ? `«${name}» сейчас нет на карте сценария.` : `${name} is not currently on this scenario's map.`);
                }
            }
            else if (action === 'mapLink' && payload) {
                // A text hint only moves the camera: close any confirm chip it
                // may hover over. The «… · на карте» chips keep picking armed.
                if (!payload.pick) this._closeMapConfirm();
                const ok = world.highlightEntity && world.highlightEntity(payload);
                // A Realm link is a request to look at that Realm: the camera
                // flies there and its dossier opens in the inspector too.
                if (payload.kind === 'realm' && payload.id && this.view && this.view.phase !== 'lobby') {
                    try { this._showRealm(payload.id, true); } catch (e) { console.error('realm dossier', e); }
                }
                if (!ok && hud.toast) {
                    const isRu = typeof EUI18n === 'undefined' || EUI18n.lang !== 'en';
                    hud.toast(isRu ? `«${payload.label || payload.id}» сейчас нет на карте сценария.` : `${payload.label || payload.id} is not currently on this scenario's map.`);
                }
            }
            else if (action === 'cancel') {
                if (this.moveMode || this.navalMode || this.pendingAreaAct) {
                    this._exitModes();
                    this._refreshGuide();
                    if (this.view && this.hud.setControls && this.hud._lastControls) this.hud.setControls(this.hud._lastControls);
                } else {
                    this._clearSelection();
                    if (this.view) this.applyView(this.view);
                }
            }
        });
        hud.onLobby((action, payload) => this.lobbyAction(action, payload));
        hud.onCard(card => this.client.send(card.drawDeck ? { t: 'drawCards', deck: card.drawDeck }
            : card.skipBonus ? { t: 'drawCards', skipBonus: true }
            : card.finishMissions ? { t: 'finishMissionChoice' }
            : card.discard ? { t: 'discardCard', instance: card.instance }
            : { t: 'keepCard', instance: card.instance, keep: card.keep }));
        hud.onEvent(event => this._order({ t: 'takeEvent', ...event, option: event.option || undefined }));
        if (hud.onContent) hud.onContent(command => this._order(command));
        // Card dialogs, the realm window and the deal window render outside
        // applyView; after each of them the map must re-learn which realms,
        // areas and cities answer the open forms.
        hud._onDomSync = () => this._syncGenericMapTargets(this._liveView || this.view || {});
        world.onSelect(meta => this.select(meta));
        if (world.onHover && hud.showHover) world.onHover((p, point, row) => hud.showHover(p, point, row));
        hud.onHoverDismiss = () => world._hover(null, null);
        if (world.onCancel) world.onCancel(() => { if (hud._onViewAction) hud._onViewAction('cancel'); });
        // The lobby frame depends on the window: a resize (or the first real
        // layout after load) frames the Scenario's theatre again.
        if (world.onResize) world.onResize(() => {
            if (this.view && this.view.phase !== 'lobby') return;
            clearTimeout(this._reframeTimer);
            this._reframeTimer = setTimeout(() => { this._lobbyFrameKey = ''; this._applyScenarioPreview(this.view, false); }, 120);
        });
        if (typeof EUI18n !== 'undefined' && typeof EUI18n.onChange === 'function') {
            EUI18n.onChange(() => {
                if (this.world && typeof this.world.refreshLabels === 'function') this.world.refreshLabels();
                if (this.player && this.hud.setRealm) this.hud.setRealm({ id: this.player, name: EUPresentation.realm(this.player) });
                this._refreshGuide();
                if (this.selected) this._showProvince(this.selected, false);
                else if (this.selectedArea) this._showArea(this.selectedArea, false);
                else if (this.selectedTradeNode) this._showTradeNode(this.selectedTradeNode, false);
                else if (this.selectedNavy) this._showNavy(this.selectedNavy, false);
                else if (this.selectedSea) this._showSeaZone(this.selectedSea, false);
                else if (this.selectedRealm) this._showRealm(this.selectedRealm, false);
            });
        }
        if (hud.setMapLayer) hud.setMapLayer('political', map);
        try { hud.showLobby(null, false); } catch (e) { console.error('lobby', e); }
        hud.setControls({ canAct: false, phase: 'подключение' });
        client.init({
            onView: view => this.applyView(view),
            onAck: ack => { this._planAcknowledged(ack); if (ack.cmd === 'load') hud.toast(this._T('notice.loadSeat', null, 'Партия загружена. Выберите своё место.')); },
            onSave: data => {
                if (!data || typeof data.save !== 'string') { hud.toast(this._T('notice.noSave', null, 'Игра не получила файл сохранения.')); return; }
                try {
                    const link = document.createElement('a'), url = URL.createObjectURL(new Blob([data.save], { type: 'application/json' }));
                    link.href = url; link.download = String(data.name || 'eu4-save.json').replace(/[^a-zA-Z0-9._-]/g, '_');
                    document.body.appendChild(link); link.click(); link.remove();
                    setTimeout(() => URL.revokeObjectURL(url), 1000);
                    hud.toast(this._T('notice.savedFile', null, 'Файл сохранён. Не передавайте его другим игрокам. В нём есть скрытые карты.'));
                } catch { hud.toast(this._T('notice.downloadFailed', null, 'Не удалось скачать файл сохранения.')); }
            },
            onIntentCheck: result => this._planCheckResult(result),
            onReject: reject => { if (['drawCards', 'finishMissionChoice'].includes(reject.cmd) && hud.setHand) hud.setHand(this.view?.hand || []); this._planRejected(reject); this._cancelStart(); this._stopAutoBot(); if (hud.clearLobbyPending) hud.clearLobbyPending(); // The server's reason IS the explanation («нужно 2 УПР» etc.): never swallow it behind a bare «Действие недоступно».
                hud.toast((typeof EUI18n !== 'undefined' && EUI18n.refusal ? EUI18n.refusal(reject.message,reject.cmd) : reject.message) || this._T('notice.rejected', null, 'Сервер отклонил команду.')); },
            onConnect: () => { hud.showLobby(this.view, client.connected); if (hud.setConnection) hud.setConnection(true); },
            onDisconnect: () => { if (hud.setHand) hud.setHand(this.view?.hand || []); this._planCheck = null; const uncertain = !!this._planSent; if (uncertain) { this._planSent = null; this._planUncertain = true; this._planPrompted = true; if (hud.setPlanUncertain) hud.setPlanUncertain(true); if (hud.closePlanPrompt) hud.closePlanPrompt(); } this._cancelStart(); this._stopAutoBot(); if (hud.clearLobbyPending) hud.clearLobbyPending(); hud.showLobby(this.view, false); if (hud.setConnection) hud.setConnection(false); hud.toast(uncertain ? this._T('notice.uncertain', null, 'После отправки команды пропала связь. Перед повторной отправкой проверьте журнал.') : this._T('reason.offline', null, 'Нет связи с сервером.')); },
        });
        this._joinInvitation();
    },

    _joinInvitation() {
        const hud = this.hud;
        // An invitation joins this exact room, using the name from the lobby.
        try {
            const code = new URL(location.href).searchParams.get('room');
            // After F5 this tab is already on its way back to its own seat there.
            if (typeof EUNet !== 'undefined' && EUNet.resuming) return;
            if (/^[A-Z0-9]{4}$/i.test(code || '')) {
                if (hud._els?.lobbyCode) hud._els.lobbyCode.value = code.toUpperCase();
                this.lobbyAction('join', { code: code.toUpperCase(), name: hud.lobbyName?.() || 'Игрок' });
            }
        } catch { /* no valid invitation */ }
    },

    // Draft and confirmation are strictly client-local. The only network write
    // is the explicitly confirmed intent; normal server validation remains final.
    planAction(action, draft) {
        if (action === 'save') {
            const v = this.view, seat = this.playerSeat;
            if (!v || v.phase !== 'play' || !Number.isInteger(seat) || !this.player ||
                v.turn?.phase === 'action' && Number(v.turn.seat) === seat || this._planSent) {
                this.hud.toast(this._T('notice.editDraft', null, 'Изменяйте черновик во время хода другого игрока.')); return;
            }
            if (!draft?.command || typeof draft.command.t !== 'string') return;
            this._plan = JSON.parse(JSON.stringify(draft));
            this._planOwner = { code: typeof EUNet !== 'undefined' ? EUNet.code : null, seat, realm: this.player };
            this._planPrompted = false; this._planUncertain = false; this._planCheck = null; this._planCheckedSeq = null;
            if (this.hud.setPlan) this.hud.setPlan(this._plan);
            if (this.hud.setPlanUncertain) this.hud.setPlanUncertain(false);
            this.hud.toast(this._T('notice.draft', {name:draft.title}, 'Вы заготовили действие: ' + draft.title));
        } else if (action === 'delete' || action === 'decline') {
            if (this._planSent) return;
            this._plan = null; this._planOwner = null; this._planPrompted = false; this._planUncertain = false;
            if (this.hud.closePlanPrompt) this.hud.closePlanPrompt();
            if (this.hud.setPlanRestore) this.hud.setPlanRestore(false);
            this._planCheck = null; this._planCheckedSeq = null;
            if (this.hud.setPlan) this.hud.setPlan(null);
            if (this.hud.setPlanUncertain) this.hud.setPlanUncertain(false);
        } else if (action === 'minimize') {
            if (this.hud.closePlanPrompt) this.hud.closePlanPrompt();
            if (this.hud.setPlanRestore) this.hud.setPlanRestore(true);
        } else if (action === 'restore') {
            if (!this._plan || !this._isActive()) return;
            this._planPrompted = false; if (this.hud.setPlanRestore) this.hud.setPlanRestore(false); this._syncPlan(this.view);
        } else if (action === 'confirm') {
            if (!this._plan || this._planSent || this._planUncertain || this._planCheckedSeq !== this.view?.seq || !this._isActive() || !this.client.connected) {
                if (this.hud.closePlanPrompt) this.hud.closePlanPrompt();
                this.hud.toast(this._T('notice.notSent', null, 'Ход или соединение изменились. Игра не отправила команду.')); return;
            }
            // Set a marker before sending; EUNet's monotonic number identifies
            // the exact acknowledgement, not another unrelated command.
            const command = JSON.parse(JSON.stringify(this._plan.command));
            const expected = typeof EUNet !== 'undefined' && Number.isInteger(EUNet.n) ? EUNet.n + 1 : null;
            this._planSent = { n: expected, command: command.t };
            if (this.client.send(command) === false) { this._planSent = null; this.hud.toast(this._T('notice.offlineUnsent', null, 'Нет связи. Игра не отправила команду.')); return; }
            if (this.hud.closePlanPrompt) this.hud.closePlanPrompt();
        }
    },
    _planAcknowledged(ack) {
        if (!this._planSent || ack?.n !== this._planSent.n) return;
        this._planSent = null; this._plan = null; this._planOwner = null; this._planPrompted = false; this._planUncertain = false;
        if (this.hud.setPlan) this.hud.setPlan(null);
        if (this.hud.setPlanRestore) this.hud.setPlanRestore(false);
        this._planCheck = null; this._planCheckedSeq = null;
        if (this.hud.setPlanUncertain) this.hud.setPlanUncertain(false);
    },
    _planRejected(reject) {
        if (!this._planSent || reject?.n !== this._planSent.n) return;
        this._planSent = null; this._planPrompted = true;
        // Keep the failed draft visible for inspection; never silently retry it.
        if (this.hud.setPlan) this.hud.setPlan(this._plan);
    },
    _syncPlan(view) {
        if (!this._plan) return;
        const owner = this._planOwner, code = typeof EUNet !== 'undefined' ? EUNet.code : null;
        if (!owner || view.phase !== 'play' || owner.seat !== this.playerSeat || owner.realm !== this.player || owner.code !== code) {
            this._plan = null; this._planOwner = null; this._planSent = null; this._planPrompted = false; this._planUncertain = false;
            if (this.hud.closePlanPrompt) this.hud.closePlanPrompt();
            if (this.hud.setPlan) this.hud.setPlan(null); return;
        }
        if (this._planSent || this._planUncertain) return;
        const myTurn = view.turn?.phase === 'action' && Number(view.turn.seat) === Number(owner.seat);
        if (!myTurn) { this._planPrompted = false; this._planCheck = null; this._planCheckedSeq = null; if (this.hud.setPlanRestore) this.hud.setPlanRestore(false); if (this.hud.closePlanPrompt) this.hud.closePlanPrompt(); return; }
        if (!this._isActive() || !this.client.connected) {
            if (this.hud._els?.planConfirm?.open) this._planPrompted = false;
            if (this.hud.closePlanPrompt) this.hud.closePlanPrompt(); return;
        }
        if (this._planCheckedSeq === view.seq) {
            if (!this._planPrompted && this.hud.showPlanPrompt) { this._planPrompted = true; this.hud.showPlanPrompt(this._plan); }
            return;
        }
        if (this._planCheck?.seq === view.seq) return;
        if (this._planPrompted && this._planCheckedSeq !== view.seq) { this._planPrompted = false; if (this.hud.closePlanPrompt) this.hud.closePlanPrompt(); }
        if (typeof this.client.checkIntent !== 'function') return;
        const n = this.client.checkIntent(this._plan.command);
        if (n != null) this._planCheck = { n, seq:view.seq };
    },
    _planCheckResult(result) {
        if (!this._plan || !this._planCheck || result?.n !== this._planCheck.n) return;
        this._planCheck = null;
        if (!this._isActive() || result.seq !== this.view?.seq) { this._syncPlan(this.view); return; }
        if (!result.ok) {
            this.planAction('delete');
            this.hud.toast(this._T('notice.stale', null, 'Действие из черновика больше недоступно.')); return;
        }
        this._planCheckedSeq = result.seq;
        this._syncPlan(this.view);
    },

    lobbyAction(action, payload = {}) {
        // An empty lobby renders before any scenario is chosen: the payload
        // may be null and must not crash the first render.
        const scenario = (payload && payload.scenario) || this.client.scenario || '';
        if (action === 'load-save') { if (!this.client.load?.(payload.text, this.hud.lobbyName?.())) this.hud.toast(this._T('reason.offline', null, 'Нет связи с сервером.')); return; }
        const mine = this.view && (this.view.seats || []).find(s => s.you);
        if (this.view?.resume) {
            if (action === 'resume-seat') this.client.send({ t: 'chooseResumeSeat', seat: payload.seat });
            if (action === 'resume-ready') this.client.send({ t: 'setReady', ready: !mine?.ready });
            return;
        }
        if (action === 'create' || action === 'start' && !this.client.connected) {
            if (this._pendingStart) return;
            if (!/^(S[1-4]-|QA-E[1-4]$)/.test(scenario)) return this.hud.toast(this._T('notice.book', null, 'Выберите сценарий из книги I, II, III или IV.'));
            this._pendingStart = { realm: payload.realm || 'england', scenario, variants: payload.variants || [], dnprs: payload.dnprs || null, optionalRules: payload.optionalRules ? (payload.optionalRules.codes || payload.optionalRules) : null, start: action === 'start', waiting: { t: 'room' } };
            if (this.hud.setLobbyBusy) this.hud.setLobbyBusy(true);
            this._watchStart();
            try {
                if (this.client.createRoom(payload.name || 'Игрок', scenario) === false) return this._cancelStart('Не удалось создать комнату: проверьте соединение и сценарий.');
            } catch (error) {
                console.error('create room', error);
                return this._cancelStart('Не удалось отправить запрос на создание комнаты. Проверьте соединение.');
            }
            this.hud.toast(this._T('notice.setup', {name:scenario}, 'Готовим ' + scenario));
        } else if (action === 'preview') {
            // A preview problem must never block the lobby itself.
            try { this._applyScenarioPreview(this.view); } catch (e) { console.error('lobby preview', e); }
        } else if (action === 'name') {
            try { this._applyScenarioPreview(this.view); } catch (e) { console.error('lobby preview', e); }
            if (this.client.connected && payload && payload.name && this.view && this.view.phase === 'lobby') this.client.send({ t: 'setName', name: payload.name });
        } else if (action === 'join') {
            if (!payload.code) return this.hud.toast(this._T('notice.code', null, 'Введите код комнаты.'));
            this._cancelStart();
            EUNet.join(payload.code, payload.name);
            this.hud.toast(this._T('notice.joining', null, 'Игра подключается к комнате.'));
        } else if (action === 'scenario') {
            if (!/^(S[1-4]-|QA-E[1-4]$)/.test(scenario)) return;
            this.client.scenario = scenario;
            if (this.client.connected) this._startCampaign(payload.realm, scenario, false, payload.variants, payload.dnprs, payload.optionalRules);
        } else if (action === 'dnprs') {
            if (this.client.connected && !this._pendingStart && mine && mine.host && this.view?.phase === 'lobby') this.client.send({ t: 'setDnprs', on: !!payload.on, dnprs: payload.dnprs || [], colours: payload.colours || {} });
        } else if (action === 'optionalRules') {
            if (this.client.connected && !this._pendingStart && mine && mine.host && this.view?.phase === 'lobby') this.client.send({ t: 'setOptionalRules', codes: (payload && (payload.codes || payload)) || [] });
        } else if (action === 'drop') {
            try { this._applyScenarioPreview(this.view); } catch (e) { console.error('lobby preview', e); }
            if (this.client.connected && !this._pendingStart && mine && mine.realm) this.client.send({ t: 'dropRealm' });
        } else if (action === 'pick') {
            // Your name goes to the capital of the Realm you pick at once, not
            // only when the table confirms the seat.
            try { this._applyScenarioPreview(this.view); } catch (e) { console.error('lobby preview', e); }
            if (!this.client.connected || this._pendingStart) return;
            if (this.view?.opts?.scenario !== scenario) {
                if (mine && mine.host) this._startCampaign(payload.realm, scenario, false, payload.variants, payload.dnprs, payload.optionalRules);
                else this.hud.toast(this._T('reason.hostScenario', null, 'Сценарий выбирает ведущий'));
            } else this.client.send({ t: 'pickRealm', realm: payload.realm });
        } else if (action === 'missions') {
            if (this._pendingStart || !mine) return;
            if (mine.ready && this.view?.phase === 'lobby') this.client.send({ t: 'setReady', ready: false });
            this.client.send({ t: 'pickMissions', ids: payload.ids });
        } else if (action === 'confirmMissions') {
            this.client.send({ t: 'confirmMissions' });
        } else if (action === 'provinces') {
            this.client.send({ t: 'pickProvinces', index: payload.index });
        } else if (action === 'power') {
            this.client.send({ t: 'pickSetupPower', power: payload.power });
        } else if (action === 'ready') {
            if (!mine || !mine.realm) return this.hud.toast(this._T('reason.selectRealm', null, 'Сначала выберите державу'));
            if (!mine.ready && this.view.provinceChoice?.picked === null) {
                if (this.view.opts?.scenario && this.hud.enterSetupStage) return this.hud.enterSetupStage();
                return this.hud.toast(this._T('notice.setupFirst', null, 'Сначала выберите миссии и начальные параметры.'));
            }
            this.client.send({ t: 'setReady', ready: !mine.ready });
        } else if (action === 'start') {
            if (!payload.realm && !(mine && mine.realm)) return this.hud.toast(typeof EUI18n !== 'undefined' && EUI18n.t ? EUI18n.t('lobby.noRealm') : 'Держава не выбрана');
            this._startCampaign(payload.realm || mine.realm, scenario, true, payload.variants, payload.dnprs, payload.optionalRules);
        }
    },

    /** While in the lobby the board shows the chosen Scenario's table: who sits
     *  where (people by name, bots), which Realms are out, which Areas are closed. */
    _applyScenarioPreview(view, repaint = true) {
        if (!this.world || typeof this.world.setScenarioPreview !== 'function') return;
        const pv = this.hud && typeof this.hud.lobbyPreview === 'function' ? this.hud.lobbyPreview() : null;
        const inLobby = !view || view.phase === 'lobby';
        const board = view || { phase: 'lobby', seats: [], mats: {} };
        if (view?.resume || !pv || !inLobby) { this.world.setScenarioPreview(null); if (repaint) this.world.applyView(board); return; }
        // The lobby board shows the side of the map the Scenario is played on
        // (1618 for Napoleon Rising: Russia exists there), not always 1444.
        const side = Number(pv.year || 0);
        if (side && this.map && this.map.year !== side && typeof EUMap !== 'undefined' && EUMap.build) {
            this.map = EUMap.build(side);
            if (this.world.setMap) this.world.setMap(this.map);
            if (this.hud.setMapLayer) this.hud.setMapLayer(this.world._layer || 'political', this.map);
            repaint = true;
        }
        const sc = view && view.scenarioLobby && view.scenarioLobby.id === pv.scenario ? view.scenarioLobby : null;
        const realms = sc && Array.isArray(sc.roster) && sc.roster.length ? sc.roster.map(r => r.realm) : pv.realms;
        const offLimits = sc ? sc.offLimitsAreas || [] : pv.offLimits;
        const seats = {};
        const botTag = typeof EUI18n !== 'undefined' && EUI18n.t ? EUI18n.t('lobby.bot') : 'Бот';
        const you = typeof EUI18n !== 'undefined' && EUI18n.t ? EUI18n.t('lobby.you') : 'Вы';
        for (const id of realms) if (pv.bots.includes(id)) seats[id] = { name: botTag, bot: true };
        for (const row of sc && sc.roster || []) if (row.bot) seats[row.realm] = { name: botTag, bot: true };
        for (const s of view && view.seats || []) {
            if (!s.realm) continue;
            const bot = (sc && sc.roster || []).some(r => r.seat === s.seat && r.bot);
            const typed = s.you && typeof this.hud.lobbyName === 'function' ? this.hud.lobbyName() : '';
            seats[s.realm] = bot ? { name: botTag, bot: true } : { name: (s.you && typed) || s.name || (s.you ? you : ''), bot: false };
        }
        // Your name stands at exactly one capital: the Realm picked in the lobby
        // box (yours at once, before the table confirms it), else the seat the
        // table already gave you. The other one goes back to being a bot.
        const ownSeat = (view && view.seats || []).find(s => s.you);
        const picked = this.hud._realmChoice;
        const takenByOther = id => (view && view.seats || []).some(s => !s.you && s.realm === id && s.connected !== false);
        const mine = picked && realms.includes(picked) && !pv.bots.includes(picked) && !takenByOther(picked) ? picked : (ownSeat && ownSeat.realm) || null;
        if (mine) {
            const typed = typeof this.hud.lobbyName === 'function' ? this.hud.lobbyName() : '';
            if (ownSeat && ownSeat.realm && ownSeat.realm !== mine && seats[ownSeat.realm] && !seats[ownSeat.realm].bot) seats[ownSeat.realm] = { name: botTag, bot: true };
            seats[mine] = { name: typed || (ownSeat && ownSeat.name) || you, bot: false };
        }
        for (const id of realms) if (!seats[id]) seats[id] = { name: botTag, bot: true };
        // DNPRs in play hold their lands as minor powers: their capital
        // signature says so, instead of a bot tag.
        const minorTag = typeof EUI18n !== 'undefined' && EUI18n.t ? EUI18n.t('roster.minor') : 'Малая держава';
        for (const id of pv.dnprs || []) if (!seats[id]) seats[id] = { name: minorTag, bot: false, minor: true };
        const holdings = this._previewHoldings(pv.scenario, realms, side || (this.map && this.map.year) || 1444, pv.dnprs || [], offLimits);
        this.world.setScenarioPreview({ realms, offLimits, seats, holdings, dnprs: pv.dnprs || [], offLimitsSeas: sc && sc.offLimitsSeas || pv.offLimitsSeas || [] });
        if (repaint) this.world.applyView(board);
        // A ticked variant can replace the whole board (the HRE & Italy map):
        // the closed Areas and Seas change, so the lobby re-frames its theatre
        // too — the frame key follows the preview's effective closure.
        const frameSeas = sc && sc.offLimitsSeas || pv.offLimitsSeas || [];
        const frameKey = pv.scenario + '|' + side + '|' + offLimits.length + '|' + frameSeas.length + '|' + realms.join(',');
        if (frameKey !== this._lobbyFrameKey) {
            this._lobbyFrameKey = frameKey;
            this._frameLobbyScenario(realms, offLimits, holdings);
            // Once more after layout: panels measured at their final size.
            // Never after the table started: the play entry has its own
            // theatre frame (a replaced board's open Areas), and a stale
            // lobby reframe must not fly over it.
            if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => {
                if (this._lobbyFrameKey === frameKey && (!this.view || this.view.phase === 'lobby')) this._frameLobbyScenario(realms, offLimits, holdings);
            });
        }
    },
    /** Province → Realm from the printed setup cards of the Realms at the table
     *  (the Scenario's own setups row first, then the card of the board side), so
     *  Persia on the 1444 side or Castile on the 1618 side are shown on the lands
     *  their card deals them, not left grey because the atlas prints another owner. */
    _previewHoldings(scenarioId, realms, year, dnprs, offLimits) {
        const out = {};
        if (typeof EU_DATA === 'undefined' || !EU_DATA.realms || !Array.isArray(EU_DATA.realms.realms)) return out;
        const sc = (EU_DATA.scenarios && EU_DATA.scenarios.scenarios || []).find(x => x.id === scenarioId) || null;
        const G = typeof EUGeography !== 'undefined' ? EUGeography : null;
        const nameOf = raw => { try { return (G && typeof G.provinceName === 'function' && G.provinceName(raw, year)) || null; } catch (e) { return null; } };
        // §2 "Boards and Areas in play": Areas the Scenario closes are out of
        // play — a Province there belongs to nobody. The lobby board never
        // paints a city there as held, not even a DNPR's (S4-04: France's
        // Seine towns, the off-map Ottomans' Balkan cities).
        const closedAreas = new Set(offLimits || []);
        const outOfPlay = name => { const p = this.map && this.map.provinceByName && this.map.provinceByName[name]; return !!(p && closedAreas.has(p.area)); };
        // DNPR lands are painted first (inactive in the lobby): a seated
        // Realm's own setup card wins any overlap.
        for (const id of [...(dnprs || []), ...(realms || [])]) {
            const realm = EU_DATA.realms.realms.find(r => r.id === id);
            if (!realm) continue;
            const card = (sc && sc.setups && sc.setups[id]) || (year === 1618 ? realm.setup1618 : realm.setup) || null;
            if (!card) continue;
            // A card with a Province choice (Netherlands) lists its options: the
            // lobby shows every option, the pick is made at the table.
            const options = Array.isArray(card.provinceOptions) ? card.provinceOptions.flat() : [];
            const listed = (card.provinces || []).concat(card.distantProvinces || [], options, card.capital ? [{ name: card.capital }] : []);
            for (const p of listed) {
                const raw = p && (p.name || p);
                if (!raw) continue;
                const name = nameOf(raw) || String(raw);
                if (this.map && this.map.provinceByName && !this.map.provinceByName[name]) continue;
                if (outOfPlay(name)) continue;
                out[name] = id;
            }
            for (const area of card.areas || []) {
                if (closedAreas.has(area)) continue;
                let members = [];
                try { members = (G && typeof G.area === 'function' && G.area(area, year) || {}).provinces || []; } catch (e) { members = []; }
                for (const name of members) if ((!this.map || !this.map.provinceByName || this.map.provinceByName[name]) && !outOfPlay(name)) out[name] = id;
            }
        }
        return out;
    },
    /** Point the lobby camera at the Scenario's theatre: the lands of its Realms
     *  framed in the part of the screen the lobby panels leave open. */
    /** The open European Areas of a replaced board: the theatre the first play
     *  view must frame (the HRE & Italy map and its kin). Null when the board
     *  is the standard Europe — the default home view already fits it. */
    _playTheatrePoints(view) {
        const sl = view && view.scenarioLobby;
        if (!sl || !sl.board || !this.map || !this.world) return null;
        const off = this.world._offLimits;
        if (!off || !off.size) return null;
        const pts = this.map.provinces.filter(p => p.board === 'europe' && !off.has(p.area)).map(p => [p.x, p.z]);
        return pts.length ? pts : null;
    },
    _frameLobbyScenario(realms, offLimits, holdings = null) {
        try { this._frameLobbyScenarioUnsafe(realms, offLimits, holdings); } catch (e) { console.error('lobby frame', e); }
    },
    _frameLobbyScenarioUnsafe(realms, offLimits, holdings = null) {
        if (!this.map || !this.world || typeof this.world.focus !== 'function') return;
        const closed = new Set(offLimits || []);
        const set = new Set(realms || []);
        const ownerOf = p => (holdings && holdings[p.name]) || p.owner;
        // The lobby shows the Europe that is in play: every open Area of the
        // European board (closed Areas and the distant boards stay out of the
        // frame), and the Realms at the table are always inside that.
        const europe = this.map.provinces.filter(p => p.board === 'europe');
        let pts = europe.filter(p => !closed.has(p.area));
        if (!pts.length) pts = europe.filter(p => set.has(ownerOf(p)));
        if (!pts.length) return;
        const points = pts.map(p => [p.x, p.z]);
        const eye = this._lobbyEye();
        const pose = typeof this.world.fitPoints === 'function' ? this.world.fitPoints(points, eye.rect, .5, { px: eye.x, py: eye.y }) : null;
        if (!pose) {
            const xs = points.map(p => p[0]), zs = points.map(p => p[1]);
            const minX = Math.min(...xs), maxX = Math.max(...xs), minZ = Math.min(...zs), maxZ = Math.max(...zs);
            const aspect = typeof window !== 'undefined' && window.innerHeight ? window.innerWidth / window.innerHeight : 1.7;
            const fovTan = Math.tan((this.world.camera && this.world.camera.fov || .68) / 2);
            const needW = (maxX - minX) * 1.35 + 900, needH = (maxZ - minZ) * 1.35 + 900;
            const radius = Math.max(1400, Math.min(26000, Math.max(needW / (2 * fovTan * aspect * .45), needH / (2 * fovTan * .78))));
            const viewW = radius * 2 * fovTan * aspect;
            return this.world.focus((minX + maxX) / 2 - viewW * .05, (minZ + maxZ) / 2, radius);
        }
        // Then check against the picture that will really be drawn: the
        // theatre's box is measured on screen for that pose (without drawing)
        // and the pose corrected until its centre sits on the eye point and it
        // fits. All of it before the first frame: the camera moves once.
        const settled = this._settleLobbyPose(points, pose, eye);
        // The first lobby picture is simply there; a change of Scenario glides
        // straight to its final pose (one flight, no corrections on the way).
        if (!this._lobbyFramed && typeof this.world.jumpTo === 'function') this.world.jumpTo(settled.x, settled.z, settled.radius, settled.beta);
        else this.world.focus(settled.x, settled.z, settled.radius, settled.beta);
        this._lobbyFramed = true;
    },
    _settleLobbyPose(points, pose, eye) {
        const w = this.world;
        let cur = { x: pose.x, z: pose.z, radius: pose.radius, beta: typeof pose.beta === 'number' ? pose.beta : .5 };
        if (!w || typeof w.projectAt !== 'function' || !w.camera) return cur;
        const rect = eye.rect;
        const availW = rect.right - rect.left - 2 * eye.pad, availH = rect.bottom - rect.top - 2 * eye.pad;
        for (let tries = 0; tries < 8; tries++) {
            let proj;
            try { proj = w.projectAt(cur, points.concat([[cur.x, cur.z], [cur.x + 100, cur.z], [cur.x, cur.z + 100]])); } catch (e) { return cur; }
            if (!proj) return cur;
            const pz = proj.pop(), px = proj.pop(), p0 = proj.pop();
            let l = Infinity, t = Infinity, r = -Infinity, b = -Infinity;
            for (const p of proj) {
                if (!p || !p.visible || !Number.isFinite(p.x) || !Number.isFinite(p.y)) return cur;
                l = Math.min(l, p.x); r = Math.max(r, p.x); t = Math.min(t, p.y); b = Math.max(b, p.y);
            }
            const f = Math.max((r - l) / Math.max(40, availW), (b - t) / Math.max(40, availH));
            // After the zoom the box is (r-l)/f wide: it sits on the eye point when
            // it can, otherwise as close to it as the window allows.
            const hw = (r - l) / Math.max(f, 1) / 2, hh = (b - t) / Math.max(f, 1) / 2;
            const gx = Math.min(Math.max(eye.x, rect.left + eye.pad + hw), rect.right - eye.pad - hw);
            const gy = Math.min(Math.max(eye.y, rect.top + eye.pad + hh), rect.bottom - eye.pad - hh);
            const dx = gx - (l + r) / 2, dy = gy - (t + b) / 2;
            const zoom = f > 1.02 || f < .92;
            if (Math.abs(dx) < 2 && Math.abs(dy) < 2 && !zoom) return cur;
            if (!p0 || !px || !pz) return cur;
            // Screen offset of a world step, inverted: how far the target must move
            // for the picture to shift by (dx, dy) — the picture moves against the target.
            const a = (px.x - p0.x) / 100, c = (pz.x - p0.x) / 100, bb = (px.y - p0.y) / 100, d = (pz.y - p0.y) / 100;
            const det = a * d - bb * c;
            if (!Number.isFinite(det) || Math.abs(det) < 1e-9) return cur;
            const scale = zoom ? f : 1;
            const wx = (d * dx - c * dy) / det, wz = (-bb * dx + a * dy) / det;
            const cam = w.camera;
            const radius = Math.max(cam.lowerRadiusLimit || 700, Math.min(cam.upperRadiusLimit || 29000, cur.radius * scale));
            cur = { x: cur.x - wx * scale, z: cur.z - wz * scale, radius, beta: cur.beta };
        }
        return cur;
    },
    /** The eye point of the lobby: where a person looks between the title column
     *  and the panel, and the window the theatre must stay inside. Fractions of
     *  the screen, with the panel's real left edge when it can be measured. */
    _lobbyEye() {
        const W = typeof window !== 'undefined' && window.innerWidth || 1920, H = typeof window !== 'undefined' && window.innerHeight || 1080;
        let right = W * .745;
        const root = this.hud && this.hud.root && typeof this.hud.root.querySelectorAll === 'function' ? this.hud.root : (typeof document !== 'undefined' ? document : null);
        if (root && typeof root.querySelectorAll === 'function') {
            const panels = Array.from(root.querySelectorAll('#eu-lobby .lobby-panel') || []).map(el => typeof el.getBoundingClientRect === 'function' ? el.getBoundingClientRect() : null).filter(r => r && r.width > 0);
            if (panels.length) right = Math.min(right, ...panels.map(r => r.left));
        }
        const rect = { left: W * .30, top: H * .08, right, bottom: H * .95 };
        return { rect, x: Math.min(rect.right - 60, W * .40), y: H * .52, pad: 24 };
    },
    _lobbyFreeRect() { return this._lobbyEye().rect; },
    /** Lobby: a press on a town of a Realm at the table takes that Realm (a
     *  press on your own takes it back), the same as pressing its tile. */
    _lobbyPickFromBoard(meta) {
        if (this.view?.resume) return true;
        const inLobby = !this.view || this.view.phase === 'lobby';
        if (!inLobby || !this.hud || typeof this.hud._chooseRealm !== 'function') return false;
        const name = typeof meta === 'string' ? meta : meta && (meta.kind === 'province' ? meta.name : meta.token && meta.token.province);
        if (!name) return inLobby && meta && meta.kind !== 'empty';
        const pv = typeof this.hud.lobbyPreview === 'function' ? this.hud.lobbyPreview() : null;
        const province = this.map && this.map.provinceByName && this.map.provinceByName[name];
        if (!pv || !province) return true;
        const preview = this.world && this.world._preview;
        // A city in a closed Area is out of play: clicking it picks nobody.
        const owner = (preview && preview.offLimits && preview.offLimits.has(province.area)) ? null
            : (preview && preview.holdings && preview.holdings[name]) || province.owner;
        const L = (k, f) => (typeof EUI18n !== 'undefined' && EUI18n.t ? EUI18n.t(k) : f);
        // A DNPR capital clicked on the board toggles the minor faction —
        // ticked or not (the ticked set is pv.dnprs, the full printed list
        // is the HUD's current DNPR list). Only the host (or the local
        // pre-room lobby) may flip it, like the grid checkboxes.
        if (owner && !(pv.realms || []).includes(owner)
            && ((pv.dnprs || []).includes(owner) || ((this.hud._dnprListNow || []).some(d => d.realm === owner)))) {
            const mineSeat = this.view && (this.view.seats || []).find(s => s.you);
            if ((!mineSeat || mineSeat.host) && typeof this.hud._toggleDnpr === 'function') this.hud._toggleDnpr(owner);
            return true;
        }
        if (!owner || !(pv.realms || []).includes(owner)) { this.hud.toast(L('lobby.notAtTable', 'Эта держава не участвует в сценарии')); return true; }
        if ((pv.bots || []).includes(owner)) { this.hud.toast(L('lobby.botTag', 'бот')); return true; }
        const mine = this.view && (this.view.seats || []).find(s => s.you);
        const takenByOther = (this.view && this.view.seats || []).some(s => !s.you && s.realm === owner && s.connected !== false);
        if (takenByOther) { this.hud.toast(L('lobby.occupied', 'Держава уже занята')); return true; }
        if (owner === this.hud._realmChoice || (mine && mine.realm === owner && !this.hud._realmChoice)) this.hud._dropRealm();
        else this.hud._chooseRealm(owner);
        return true;
    },
    _watchStart() {
        clearTimeout(this._startTimer);
        const pending = this._pendingStart;
        this._startTimer = setTimeout(() => {
            if (this._pendingStart !== pending) return;
            this._cancelStart(this.client.connected
                ? 'Сервер не подтвердил настройку комнаты. Проверьте состояние лобби и попробуйте снова.'
                : 'Сервер не подтвердил создание комнаты. Проверьте соединение и попробуйте снова.');
        }, 20000);
        if (this._startTimer && typeof this._startTimer.unref === 'function') this._startTimer.unref();
    },
    _cancelStart(message) {
        clearTimeout(this._startTimer); this._startTimer = 0;
        if (this._pendingStart?.waiting?.t === 'room' && typeof EUNet !== 'undefined' && Array.isArray(EUNet.queue)) {
            EUNet.queue = EUNet.queue.filter(message => message.t !== 'create');
        }
        this._pendingStart = null;
        if (this.hud.setLobbyBusy) this.hud.setLobbyBusy(false);
        if (message) this.hud.toast(message);
    },
    _startCampaign(realm, scenario = 'S2-01', start = true, variants = null, dnprs = null, optionalRules = null) {
        if (this._pendingStart) return;
        if (!/^(S[1-4]-|QA-E[1-4]$)/.test(scenario)) return this.hud.toast(this._T('notice.book', null, 'Выберите сценарий из книги I, II, III или IV.'));
        const own = this.view && (this.view.seats || []).find(s => s.you);
        if (!this.view || this.view.phase !== 'lobby' || !this.client.connected) return this.hud.toast(this._T('notice.roomFirst', null, 'Сначала создайте комнату или войдите в существующую.'));
        if (!own || !own.host) return this.hud.toast(this._T('notice.hostStart', null, 'Только организатор может начать партию.'));
        this._pendingStart = { realm: realm || own.realm || 'england', scenario, variants: Array.isArray(variants) ? variants : null, dnprs: dnprs || null, optionalRules: optionalRules ? (optionalRules.codes || optionalRules) : null, start, waiting: null };
        if (this.hud.setLobbyBusy) this.hud.setLobbyBusy(true);
        this._watchStart();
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
            if (wait.t === 'setScenario' && (v.opts?.scenario !== pending.scenario || sc?.id !== pending.scenario || (((EU_DATA.scenarios.scenarios.find(x => x.id === pending.scenario) || {}).realms || []).length > (v.opts?.maxSeats || 0)))) return;
            if (wait.t === 'setVariants' && JSON.stringify(v.opts?.variants || []) !== JSON.stringify(wait.ids)) return;
            if (wait.t === 'setDnprs' && JSON.stringify(((sc && sc.dnprs && sc.dnprs.chosen) || []).map(r => r.realm).sort()) !== JSON.stringify([...(wait.dnprs || [])].sort())) return;
            if (wait.t === 'setOptionalRules' && JSON.stringify(v.opts?.optionalRules || []) !== JSON.stringify(wait.codes || [])) return;
            if (wait.t === 'pickRealm' && own.realm !== pending.realm) return;
            if (wait.t === 'botSeat' && !(v.seats || []).some(s => s.seat === wait.seat && s.realm === wait.realm)) return;
            if (wait.t === 'setReady' && !own.ready) return;
            if (wait.t === 'start') return;
            pending.waiting = null;
        }
        const send = cmd => {
            pending.waiting = cmd;
            this._watchStart();
            if (this.client.send(cmd) === false) this._cancelStart('Соединение потеряно. Попробуйте снова после подключения.');
        };
        // The room is created with the scenario's id already set, so the id alone
        // cannot tell that the seat cap was never raised: a scenario with more
        // Realms than seats (QA scenarios) must still be applied by setScenario.
        const realmCount = ((EU_DATA.scenarios.scenarios.find(x => x.id === pending.scenario) || {}).realms || []).length;
        if (v.opts?.scenario !== pending.scenario || realmCount > (v.opts?.maxSeats || 0)) return send({ t: 'setScenario', id: pending.scenario });
        // The printed variants the host ticked: the table is re-dealt by the server.
        if (pending.variants && JSON.stringify(v.opts?.variants || []) !== JSON.stringify(pending.variants)) return send({ t: 'setVariants', ids: pending.variants });
        if (pending.dnprs && JSON.stringify(((sc && sc.dnprs && sc.dnprs.chosen) || []).map(r => r.realm).sort()) !== JSON.stringify([...(pending.dnprs.dnprs || [])].sort())) return send({ t: 'setDnprs', on: pending.dnprs.on, dnprs: pending.dnprs.dnprs, colours: pending.dnprs.colours });
        if (pending.optionalRules && JSON.stringify(v.opts?.optionalRules || []) !== JSON.stringify(pending.optionalRules)) return send({ t: 'setOptionalRules', codes: pending.optionalRules });
        if (!sc || sc.id !== pending.scenario || !sc.roster?.length) return this._cancelStart('Сервер ещё не передал состав сценария');
        if (!sc.roster.some(row => row.realm === pending.realm)) return this._cancelStart('Этой державы нет в выбранном сценарии');
        if (own.realm !== pending.realm) return send({ t: 'pickRealm', realm: pending.realm });
        // A scenario/realm change (start = false) ends here: the table is set.
        if (!pending.start) return this._cancelStart();
        if (v.provinceChoice?.picked === null) {
            // The lobby is done: missions and the Realm's setup are chosen over
            // the open map, then the host starts from there.
            this._cancelStart();
            if (this.hud.enterSetupStage) this.hud.enterSetupStage();
            else if (this.hud.focusMissions) this.hud.focusMissions();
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
        // Any open confirm window belonged to the previous decision state.
        this._closeMapConfirm();
        const previousNotice = this._noticeKey || '';
        this.view = view; this._liveView = view;
        const draftSeat = (view.seats || []).find(s => s.you);
        if (this._eventDraft && (this._eventDraft.event !== view.eventResolution?.id
            || this._eventDraft.code !== (typeof EUNet !== 'undefined' ? EUNet.code : null)
            || (draftSeat && (draftSeat.seat !== this._eventDraft.seat || draftSeat.realm !== this._eventDraft.realm))
            || (this._eventDraft.sent && (!view.eventResolution?.decision || view.eventResolution.decision.token !== this._eventDraft.sentToken)))) this._eventDraft = null;
        if ((view.resume || view.phase !== 'lobby') && this._pendingStart) this._cancelStart();
        const year = Number(view.opts?.startYear || 1444);
        const asianBoard = typeof EUGeography !== 'undefined' && !!EUGeography.scenarioRules(view).asianBoardExtra;
        if (this.map.year !== year || !!this.map.asianBoard !== asianBoard) {
            this.map = EUMap.build(view);
            if (this.world.setMap) this.world.setMap(this.map);
            this.selected = null; this.selectedArea = null; this.selectedArmy = null;
            if (this.hud.setMapLayer) this.hud.setMapLayer(this.world._layer || 'political', this.map);
        }
        try { this._applyScenarioPreview(view, false); } catch (e) { console.error('lobby preview', e); }
        // A map-rendering problem in the lobby must not strand a confirmed
        // room forever in the busy state: the network setup can still proceed.
        if (view.phase === 'lobby') {
            try { this.world.applyView(view); } catch (error) { console.error('lobby map', error); }
        } else this.world.applyView(view);
        this.playerSeat = EUNet.seat;
        const seat = (view.seats || []).find(s => s.you) || (view.seats || []).find(s => s.seat === this.playerSeat);
        this.player = seat && seat.realm || null;
        if (view.planning && this.player) { view = { ...view, ...view.planning, planningMode: true }; this.view = view; }
        const noticeRoom = EUNet.code && (EUNet.token ? EUNet.code + ':' + EUNet.token.split('.').pop() : EUNet.code);
        const feedContext = JSON.stringify([noticeRoom, seat?.seat ?? -1]);
        if (feedContext !== this._feedContext || view.phase === 'lobby') {
            this._feedContext = feedContext; this._feedSeen = null;
            this.hud.hideRebelReport?.(); this.hud.clearMortalityNotices?.();
        }
        if (this.hud.setPlanningNoticeContext) this.hud.setPlanningNoticeContext(noticeRoom, view.phase);
        if (this.hud.setPlanningMode) this.hud.setPlanningMode(!!view.planningMode);
        if (view.phase === 'lobby' && this._pendingStart) this._advanceStart();
        this.hud.showLobby(view, this.client.connected);
        const saveButton = this.hud.root?.querySelector('[data-view-act="save-game"]');
        if (saveButton) saveButton.hidden = !(this.client.connected && view.phase !== 'lobby' && seat?.host);
        if (this.hud.setTurn) this.hud.setTurn(view);
        if (this.player && this.map.realms[this.player]) this.hud.setRealm(this.map.realms[this.player]);

        if (view.phase === 'lobby' || !this.player) {
            this._syncEventMapTargets({});
            this._syncPlan(view);
            this._stopAutoBot();
            this.hud.setStats({ ducats: '—', manpower: '—', stability: '—', prestige: '—', army: '—', provinces: '—', adm: '—', dip: '—', mil: '—' });
            this.hud.setHand([]);
            this.hud.setEvents([], false);
            this.hud.setControls({ phase: view.phase });
            if (this.hud.setGuide) this.hud.setGuide(null, []);
            if (this.hud.setForces) this.hud.setForces([]);
            this._entered = false;
            return;
        }
        const mat = view.mats && view.mats[String(this.playerSeat)] || {};
        const provinces = view.sieges && view.sieges.provinces || [];
        const myProvinces = provinces.filter(p => p.owner === this.player && !p.vassal).length;
        // «Войска 4/8»: land units in armies on the map over that plus the units
        // standing in Supply and the Reserve available to recruit. Ships are no
        // part of the troop count the board prints as Army strength. The numbers
        // come from the server view (view.army) — EURulesData/EUBudget are
        // server-only modules and do not exist in the browser, which is why the
        // pill used to read 4/4.
        const shipTypes = new Set(['lightShip', 'heavyShip', 'galley']);
        const landUnits = units => (units || []).reduce((n, unit) => n + (shipTypes.has(unit.type) ? 0 : (Number(unit.count) || 0)), 0);
        const armyUnits = ((view.army && view.army.mine) || mat.armies || []).reduce((sum, army) => sum + landUnits(army.units), 0);
        const supplyUnits = landUnits(view.army && view.army.supply);
        const reservePool = (view.army && view.army.reserve && view.army.reserve.available) || 0;
        const stab = mat.stability == null ? '—' : (Number(mat.stability) > 0 ? '+' + mat.stability : mat.stability);
        this.hud.setStats({
            ducats: mat.ducats == null ? '—' : Math.round(mat.ducats),
            manpower: mat.manpowerAvailable == null ? '—' : Math.round(mat.manpowerAvailable),
            stability: stab,
            prestige: mat.prestige == null ? '—' : Math.round(mat.prestige),
            army: `${armyUnits}/${armyUnits + supplyUnits + reservePool}`,
            provinces: myProvinces,
            adm: mat.monarch?.adm == null ? '—' : mat.monarch.adm,
            dip: mat.monarch?.dip == null ? '—' : mat.monarch.dip,
            mil: mat.monarch?.mil == null ? '—' : mat.monarch.mil,
        });
        const turnPhase = view.turn && view.turn.phase || '';
        const active = this._isActive();
        const canAct = active || this._canPrepare();
        if (this.world.setCanAct) this.world.setCanAct(canAct);
        if (!canAct && (this.moveMode || this.navalMode)) {
            this._exitModes();
            this.selectedArmy = null; this.selectedNavy = null;
            if (this.world.selectToken) this.world.selectToken(null);
        }
        const mark = `${view.turn && view.turn.age}.${view.turn && view.turn.round}`;
        const drawTaken = mat.drawnFor === mark;
        const pendingDecision = view.eventResolution && view.eventResolution.decision;
        let notice = '';
        if (pendingDecision) notice = `decision:${pendingDecision.token || view.eventResolution.id || mark}`;
        else if (turnPhase === 'draw' && !drawTaken && Number(view.turn?.seat) === Number(this.playerSeat)) notice = `draw:${mark}`;
        else if (turnPhase === 'action' && Number(view.turn?.seat) === Number(this.playerSeat) && !mat.hasPassed) notice = `turn:${mark}:${view.turn.seat}`;
        if (notice && notice !== previousNotice) {
            this.hud.toast(pendingDecision ? this._T('notice.answer', null, 'Выберите ответ.') : turnPhase === 'draw' ? this._T('notice.draw', null, 'Начался раунд. Возьмите карты.') : this._T('notice.turn', null, 'Ваш ход.'));
            // One chime when the turn starts, a different one for a mandatory
            // popup (an event answer, a ruler swap) — never the same signal.
            if (typeof Sound3D !== 'undefined' && Sound3D.play) {
                if (pendingDecision) Sound3D.play('assets/sounds/decision.wav', { volume: 0.35 });
                else Sound3D.play('assets/sounds/turn.wav', { volume: 0.35 });
            }
        }
        this._noticeKey = notice;
        const isHost = !!(seat && seat.host);
        const battles = view.battles || [];
        const ownBattle = battles.find(b => b.open && b.mine);
        const attackBattle = battles.find(b => b.open && Number(b.attacker) === Number(this.playerSeat));
        const ownArmies = (view.sieges && view.sieges.armies || []).filter(a => a.mine);
        const ownNavies = this._myNavies();
        if (this.selectedArmy && !ownArmies.some(a => a.where === this.selectedArmy.area)) {
            this.selectedArmy = null;
            if (this.world.selectToken) this.world.selectToken(null);
            if (this.moveMode) this._exitModes();
        }
        if (this.selectedNavy && !ownNavies.some(n => n.where === this.selectedNavy.where)) {
            this.selectedNavy = null;
            if (this.world.selectToken) this.world.selectToken(null);
            if (this.navalMode) this._exitModes();
        }
        const selectedArea = this.selectedArea || this.selected && this.map.provinceByName[this.selected] && this.map.provinceByName[this.selected].area;
        const ownArmyInSelectedArea = selectedArea && ownArmies.some(a =>
            String(a.where).toLocaleLowerCase('ru') === String(selectedArea).toLocaleLowerCase('ru'));
        const selectedRow = this.selected && provinces.find(p => p.name === this.selected);
        const canBuildHere = !!canAct && !!selectedRow && selectedRow.owner === this.player;
        const eventsNeeded = view.events && Number(view.events.perRound) || 1;
        const eventsTaken = view.action && view.action.events && Number(view.action.events[this.playerSeat]) || 0;
        const canBot = !!isHost && !!(view.bots && view.bots.canStep);
        this.hud.setHand(view.hand || []);
        const waitingRealms = view.action?.events ? (view.seats || []).filter(s => s.realm && (view.action.events[s.seat] || 0) < eventsNeeded).map(s => s.realm) : null;
        this.hud.setEvents(view.events && view.events.cards || [], !!canAct && eventsTaken < eventsNeeded, view.events?.played, waitingRealms);
        this.hud.setDrawTaken(drawTaken);
        if (this.hud.setContent) this.hud.setContent(this._eventContentView(view));
        this._syncEventMapTargets(view);
        this._syncGenericMapTargets();
        this.hud.setControls({
            canAct: !!canAct, phase: turnPhase, isHost,
            canDraw: turnPhase === 'draw' && !drawTaken,
            canCollect: turnPhase === 'income' && !(view.income && view.income.collected),
            incomeCollected: !!(view.income && view.income.collected),
            canPass: !!canAct && !view.action?.final && eventsTaken >= eventsNeeded,
            canFight: !!attackBattle && !!attackBattle.canFight,
            canRetreat: !!ownBattle && !!ownBattle.retreatOptions?.length,
            canSiege: !!canAct && !!ownArmyInSelectedArea,
            canMove: !!canAct && ownArmies.length > 0,
            canNaval: !!canAct && ownNavies.length > 0 && (view.naval || []).length > 0,
            canTrade: !!canAct && !!view.trade?.canStart,
            canExplore: !!canAct && (!!view.explore?.number || ((mat.monarch?.dip || 0) >= (view.economy?.exploreDip ?? 0) && (mat.monarch?.mil || 0) >= (view.economy?.exploreMil ?? 0))),
            canColonize: !!canAct && (mat.monarch?.adm || 0) >= Math.max(0, (view.economy?.colonizeCost ?? 4) - Math.min(view.economy?.colonizeCost ?? 4, mat.colonists || 0)),
            canBuild: canBuildHere,
            canRecruitAny: !!canAct && provinces.some(p => p.owner === this.player),
            hasArmy: ownArmies.length > 0,
            hasNavy: ownNavies.length > 0,
            canBot,
        });
        if (this.selected) this._showProvince(this.selected, false);
        else if (this.selectedArea) this._showArea(this.selectedArea, false);
        else if (this.selectedNavy) this._showNavy(this.selectedNavy, false);
        else if (this.selectedTradeNode) this._showTradeNode(this.selectedTradeNode, false);
        else if (this.selectedSea) this._showSeaZone(this.selectedSea, false);
        else if (this.selectedRealm) this._showRealm(this.selectedRealm, false);
        // A rolled Explore die with several Territories asks for one of them at once.
        const rolled = view.explore ? `${view.turn?.round}:${view.explore.number}:${view.explore.options}` : '';
        if (rolled && rolled !== this._exploreAsked && !this.pendingAreaAct && this._canInteract()) this._startAreaPick('explore');
        this._exploreAsked = rolled;
        this._refreshGuide();
        this._emitBotFeed(view);
        this._syncPlan(view);
        if (!this._entered) {
            this._entered = true;
            // A replaced board (the HRE & Italy map) plays on its own theatre:
            // the first play view frames the open European Areas, not the
            // standard Europe home that would centre on closed lands.
            const theatre = this._playTheatrePoints(view);
            if (!(theatre && typeof this.world.frameTheatre === 'function' && this.world.frameTheatre(theatre))
                && this.world.resetView) this.world.resetView();
        }
        if (this.hud.setConnection) this.hud.setConnection(this.client.connected);
        clearTimeout(this._autoBotTimer); this._autoBotTimer = 0;
        // While the toggle is on but the table is not ready for a bot step
        // (the human's turn, an open decision, a battle or a trade), just
        // pause: the flag survives and the next ready view resumes the chain.
        if (this._autoBot && canBot && !active && !view.eventResolution && !ownBattle && !view.trade?.pending?.length) {
            this._autoBotTimer = setTimeout(() => {
                // The whole bot turn in one command: a per-Tick chain (botTurn × N
                // views, 750 ms each) turned every round into a minute of waiting —
                // the engine runs the same turn server-side in about a second.
                if (this._autoBot && this.client.connected) this.client.send({ t: 'botTurnAll' });
            }, 300);
        }
    },

    _emitBotFeed(view) {
        const log = view && view.log || [];
        const interesting = new Set(['bot', 'covert', 'draw', 'keep', 'event', 'eventPending', 'influence', 'move', 'recruit', 'naval', 'declareWar', 'warOnNpr', 'diplomacy', 'alliance', 'marriage', 'peace', 'playCard', 'trade', 'pass', 'research', 'swapIdea', 'claim', 'core', 'convert', 'religion', 'focus', 'siege', 'fight', 'subjugate', 'displayAction', 'surrender', 'colonize', 'colony', 'explore', 'exploreRoll', 'appoint', 'relocate', 'fire', 'retire', 'characterDeath', 'characterIllHealth', 'rulerChange', 'leaderChange', 'battleEnd', 'retreat', 'disband', 'mission', 'milestone', 'loan', 'repay', 'stability', 'rebels', 'unrest', 'suppressUnrest', 'election', 'papal', 'cardinal', 'tradePay', 'tradeDecline', 'tradePending', 'fabricateClaims', 'powerStruggle', 'eventAction', 'eventBattle', 'botPeace', 'alliedReturn', 'war', 'botNaval', 'nprBattle', 'occupied', 'tradeGold', 'tradeDraw', 'scenarioResolution', 'imperialSolidarity', 'nprEmperor', 'ruleProcedure', 'peaceAftermath', 'stabilityOverflow', 'battle', 'movementResolution', 'phase', 'round', 'income', 'prestige', 'refresh', 'refreshManpower', 'peaceStep', 'peacePass', 'over', 'peaceDeclined', 'peaceWithdrawn', 'diplomacyDeclined', 'diplomacyWithdrawn']);
        // Entries created by a single command share a sequence number. Count
        // each occurrence, not just seq, so an Event and the Bot card that
        // triggered it both survive duplicate broadcasts and reconnects.
        const counts = new Map();
        const current = log.map(row => {
            const seq = Number(row.seq) || 0;
            const n = (counts.get(seq) || 0) + 1; counts.set(seq, n);
            return { row, seq, n };
        });
        if (!this._feedSeen || (log.length && Math.max(...counts.keys()) < this._lastLogSeq)) {
            this.hud?.hideRebelReport?.();
            this._feedPendingEvent = null; this._feedSeen = counts; this._lastLogSeq = log.length ? Math.max(...counts.keys()) : 0; return;
        }
        for (const [index, { row, seq, n }] of current.entries()) {
            if (n <= (this._feedSeen.get(seq) || 0) || !interesting.has(row.kind)) continue;
            if (this.hud?._isNestedBotPass?.(row, index, log)) continue;
            const d = row.data || {};
            if (row.kind === 'religion' && d.action === 'convertArea' && d.seat === view.you?.seat && !d.rebel?.rolls?.length) {
                this.hud?.showRebelReport?.({...row,data:{conversion:d,steps:[]}}); continue;
            }
            if (row.kind === 'ruleProcedure' && d.conversion) { this.hud?.showRebelReport?.(row); continue; }
            if (row.kind === 'peaceStep' && d.step === 'I') { this.hud?.showRebelReport?.(row); continue; }
            if (row.kind === 'characterDeath' || row.kind === 'characterIllHealth') {
                const me = view.you?.seat ?? this.playerSeat;
                if (Number.isInteger(me) && me >= 0 && row.seat === me) this.hud?.showMortalityNotice?.(row.kind === 'characterDeath', d);
            }
            // A bot's naval trade: tell each human who earned income from it, once, at the bottom.
            if (row.kind === 'bot' && d.action === 'NavalTrade' && Array.isArray(d.notices)) {
                const me = Number.isInteger(view.you?.seat) ? view.you.seat : this.playerSeat;
                for (const notice of d.notices) {
                    if (notice.seat !== me || !this.hud?.toast) continue;
                    const k = notice.ducats, word = k % 10 === 1 && k % 100 !== 11 ? 'дукат' : (k % 10 >= 2 && k % 10 <= 4 && (k % 100 < 12 || k % 100 > 14)) ? 'дуката' : 'дукатов';
                    this.hud.toast(`${notice.bot ? 'Бот «' + notice.bot + '»' : 'Бот'} сыграл торговлю на узле «${notice.node}», вы получили ${k} ${word}.`, true);
                }
            }
            // The action phase is already visible in the phase bar; do not
            // announce its start in the activity feed.
            if (row.kind === 'phase' && d.phase === 'action') continue;
            if (row.kind === 'event') this._feedPendingEvent = null;
            if (row.kind === 'eventPending') {
                const key = JSON.stringify([d.event, d.seat]);
                if (this._feedPendingEvent === key) continue;
                this._feedPendingEvent = key;
            }
            // The nested research command already recorded this exact action.
            if (row.kind === 'bot' && d.action === 'Research' && d.researched && current.some(item => item.row.kind === 'research' && item.row.seat === row.seat && item.row.data?.idea === d.researched.idea && item.seq <= seq && item.seq >= seq - 2)) continue;
            // botTurn wraps the actual logged command; it is not another action.
            if (row.kind === 'bot' && d.action === 'Event' && current.some(item => item.seq === seq && item.row.kind === 'eventPending')) continue;
            if (row.kind === 'keep' || row.kind === 'draw' || row.kind === 'bot' && (d.cmd || d.card && d.action !== 'NavalTrade' || ['EndChart','End Turn','END TURN','EndTurn','Unrest'].includes(d.action))) continue;
            const authorSeat = Number.isInteger(d.seat) && row.kind !== 'eventPending' ? d.seat : row.seat;
            const mine = Number.isInteger(view.you?.seat) ? view.you.seat : this.playerSeat;
            const expedition = (row.kind === 'explore' || row.kind === 'exploreRoll') && Number.isInteger(d.number);
            if (authorSeat === mine && !expedition && row.kind !== 'event' && row.kind !== 'battleEnd' && row.kind !== 'phase' && !(row.kind === 'peaceStep' && d.step === 'H')) continue;
            const systemKinds = new Set(['election', 'nprEmperor', 'scenarioResolution', 'peaceAftermath', 'ruleProcedure', 'alliedReturn', 'phase', 'round', 'income', 'prestige', 'refresh', 'refreshManpower', 'peaceStep', 'peacePass', 'over']);
            if (!view.mats?.[authorSeat] && row.kind !== 'eventPending' && !systemKinds.has(row.kind)) continue;
            if (this.hud && typeof this.hud.formatLogEntry === 'function' && typeof this.hud.pushBotFeed === 'function') {
                this.hud.pushBotFeed(this.hud.formatLogEntry(row, view.seats || [], view));
            }
        }
        this._feedSeen = counts;
        if (log.length) this._lastLogSeq = Math.max(...counts.keys());
    },

    _showMoveTargets(names, opts = {}) {
        if (this.world && typeof this.world.showMoveTargets === 'function') {
            const source = this.selectedArmy && this.map.provinceByName[this.selectedArmy.province];
            this.world.showMoveTargets(names, source, opts);
        }
    },
    _showNavalTargets(targets, where, opts = {}) {
        if (this.world && typeof this.world.showNavalTargets === 'function') {
            this.world.showNavalTargets(targets, where, opts);
        }
    },

    _moveTargetsFor(army) {
        if(!army)return [];
        const areas=new Set((this.view?.movement||[]).filter(r=>r.from===army.area).map(r=>r.to));
        return [...areas].map(area=>this.map.provinces.find(p=>p.area===area)?.name).filter(Boolean);
    },

    _sendNaval(from, to, slot = false) {
        const fleet = this._myNavies().find(n => n.where === from);
        if (!fleet) return this.hud.toast(this._T('notice.noFleet', null, 'Игра не нашла этот флот.'));
        const lines = fleet.ships
            .filter(u => !slot || u.type === 'lightShip')
            .map(u => ({ from, type: u.type, count: Number(u.count || 0) }));
        if (!lines.length) return this.hud.toast(this._T('notice.lightOnly', null, 'Для защиты торговли выберите лёгкий корабль.'));
        const view = this.view, route = (view.naval || []).find(r=>r.from===from && r.to===to);
        const sail = () => {
            if (view !== this.view) return this.hud.toast(this._T('notice.routeChanged', null, 'Карта изменилась. Выберите маршрут ещё раз.'));
            this._order(Object.assign({ t: 'naval', to, lines }, slot ? { slots: 1 } : {}));
            if (!this._canPrepare()) this.hud.toast(this._T('notice.fleetSent', {name:this._seaLabel(to)}, 'Приказ флоту отправлен · ' + this._seaLabel(to)));
            this._exitModes(); this._refreshGuide();
        };
        if (route?.opposition) {
            if (slot) return this.hud.toast(this._T('notice.navalBattle', null, 'Корабль в морском бою не может защищать торговлю.'));
            this.hud.openNavalForecast(route, lines.reduce((n,l)=>n+l.count,0), this._seaLabel(from), this._seaLabel(to), sail);
        } else sail();
    },

    _focusForce(type, where) {
        if (type === 'army') {
            const army = (this.view?.sieges?.armies || []).find(a => a.mine && a.where === where);
            const p = this.map.provinces.find(x => String(x.area).toLowerCase() === String(where).toLowerCase());
            if (p) this.world.focus(p.x, p.z, 2600);
            if (army && p) {
                this.select({ kind: 'token', token: { type: 'army', realm: this.player, province: p.name, area: army.where, strength: army.strength, mine: true } });
            }
        } else if (type === 'navy') {
            const fleet = this._myNavies().find(n => n.where === where);
            if (!fleet) return;
            if (fleet.x || fleet.z) this.world.focus(fleet.x, fleet.z, 2800);
            this.select({ kind: 'token', token: { type: 'navy', realm: this.player, province: fleet.province, area: fleet.where, count: fleet.count, mine: true, x: fleet.x, z: fleet.z } });
        }
    },

    _refreshGuide() {
        const v = this.view;
        if (v?.phase === 'over') {
            // The table is counted: nothing waits for an answer any more, the result is shown once.
            if (this.hud.setGuide) this.hud.setGuide(null, []);
            if (!this._finalShown && this.hud.openFinal) { this._finalShown = true; this.hud.openFinal(v); }
            return;
        }
        this._finalShown = false;
        if (!v || v.phase !== 'play' || !this.player) return;
        const T = (k, vars, fb) => this._T(k, vars, fb);
        const mat = v.mats?.[String(this.playerSeat)] || {};
        const ownArmies = (v.sieges?.armies || []).filter(a => a.mine);
        const ownNavies = this._myNavies();
        if (this.hud.setForces) {
            const list = [
                ...ownArmies.map(a => ({ type: 'army', where: a.where, label: EUPresentation.area(a.where), sub: T('info.army', null, 'Войско'), value: a.strength })),
                ...ownNavies.map(n => ({ type: 'navy', where: n.where, label: this._seaLabel(n.where), sub: T('info.fleet', null, 'Флот'), value: n.count })),
            ];
            const selKey = this.selectedArmy ? `army:${this.selectedArmy.area}` : this.selectedNavy ? `navy:${this.selectedNavy.where}` : null;
            this.hud.setForces(list, selKey);
        }
        if (!this.hud.setGuide) return;
        const phase = v.turn?.phase || '';
        const active = this._canInteract();
        const mark = `${v.turn?.age}.${v.turn?.round}`;
        const drawTaken = mat.drawnFor === mark;
        const unpaid = (v.hand || []).filter(c => !c.paid).length;
        const eventsNeeded = Number(v.events?.perRound) || 1;
        const eventsTaken = Number(v.action?.events?.[this.playerSeat]) || 0;
        const ownBattle = (v.battles || []).find(b => b.open && b.mine);
        const attackBattle = (v.battles || []).find(b => b.open && Number(b.attacker) === Number(this.playerSeat));
        const currentSeat = (v.seats || []).find(s => Number(s.seat) === Number(v.turn?.seat));
        const allPassed = v.action && (v.action.passed || []).length === (v.seats || []).filter(s => s.realm).length;
        let banner = null;
        const steps = [];
        if (this.moveMode) {
            banner = {
                tone: 'mode', icon: 'flag',
                text: this.selectedArmy ? T('guide.marchPickDest', { where: EUPresentation.area(this.selectedArmy.area), cost: mat.freeActivations?.move ? 0 : v.army?.recruitMP ?? 1 }) : T('guide.marchPickArmy'),
                buttons: [{ label: T('guide.cancel', null, 'Отмена'), viewAct: 'cancel' }],
            };
        } else if (this.navalMode) {
            banner = {
                tone: 'mode', icon: 'ship',
                text: this.selectedNavy ? T('guide.navalPickDest', { where: this._seaLabel(this.selectedNavy.where), cost: v.economy?.navalMP ?? 1 }) : T('guide.navalPickNavy'),
                buttons: [{ label: T('guide.cancel', null, 'Отмена'), viewAct: 'cancel' }],
            };
        } else if (v.explore && this._canInteract()) {
            // The die is rolled and paid: nothing else is allowed until its Territory is named.
            const spec = this._areaPickSpec('explore');
            banner = { tone: 'urgent', icon: 'compass', text: this._areaPickGoal(spec),
                buttons: this.pendingAreaAct === 'explore' ? [] : [{ label: T('pick.showOnMap', null, 'Показать на карте'), act: 'explore', primary: true }] };
        } else if (active && mat.freeActivations?.move && !v.eventResolution) {
            const remaining = mat.freeActivations.move, canMarch = !!v.movement?.length;
            banner = {tone:'mode', icon:'flag', text:`Мастер снабжения · осталось перемещений: ${remaining}. ` + (canMarch ? 'Выберите армию. Марш не требует военной власти.' : 'Нет доступных маршрутов для другой армии.'),
                buttons:[...(canMarch ? [{label:'Выбрать армию', act:'move', primary:true}] : []), {label:'Завершить перемещения', act:'finishArmyMoves'}]};
        } else if (ownBattle) {
            /** @type {Array<{label:string,act?:string,viewAct?:string,openTab?:string,primary?:boolean}>} */
            const btns = [{ label: T('guide.openEvents', null, 'Открыть'), openTab: 'events' }];
            if (attackBattle?.canFight) btns.unshift({ label: T('action.fight', null, 'Бой'), act: 'fight', primary: true });
            if (ownBattle.retreatOptions?.length) btns.push({ label: T('action.retreat', null, 'Отступить'), act: 'retreat' });
            banner = { tone: 'urgent', icon: 'swords', text: T('guide.battle', { where: EUPresentation.area(ownBattle.where) }), buttons: btns };
        } else if (v.eventResolution?.decision) {
            // The decision itself is a centered dialog — the banner only reminds.
            banner = { tone: 'urgent', icon: 'book', text: T('guide.eventDecision') };
        } else if (v.trade?.pending?.length) {
            banner = { tone: 'urgent', icon: 'coin', text: T('guide.tradePending'), buttons: [{ label: T('guide.openTrade'), act: 'trade', primary: true }] };
        } else if (v.eventResolution?.canWithdraw) {
            banner = { tone: 'info', icon: 'quill', text: T('guide.eventOffer'), buttons: [{ label: T('guide.openEvents'), openTab: 'events' }] };
        } else if (phase === 'draw' && v.draw?.flow) {
            const f = v.draw.flow, chooser = (v.seats || []).find(s => Number(s.seat) === Number(f.seat));
            const name = chooser?.realm ? EUPresentation.realm(chooser.realm) : chooser?.name || 'игрок';
            banner = { tone: 'info', icon: 'cards', text: f.stage === 'waiting' ? 'Сначала завершите ожидающее решение.' : f.stage === 'missions' ? (f.canFinishMissions ? 'При желании выберите или замените миссии, затем подтвердите выбор.' : 'Ожидаем завершения выбора миссий и стартовых решений.') : (f.stage === 'settle' || f.canKeep)
                ? (unpaid ? (f.initial ? 'Оставьте бесплатно до четырёх карт, остальные сбросьте. Персонажей можно назначить до завершения выбора.' : 'Оставьте или сбросьте взятые карты.') : 'Ожидаем, пока остальные игроки решат, какие карты оставить.')
                : f.canChoose ? (f.stage === 'bonus' ? 'Можно взять дополнительную карту за 1 административную власть или пропустить.' : `Выберите колоду для карты. Осталось: ${f.remaining}.`)
                : f.parallel ? 'Ожидаем, пока остальные игроки закончат выбирать карты.' : `Колоду выбирает ${name}.` };
        } else if (phase === 'draw') {
            if (!drawTaken) banner = { tone: 'info', icon: 'cards', text: T('guide.draw1'), buttons: [{ label: T('action.draw', null, 'Взять карты'), act: 'draw', primary: true }] };
            else if (unpaid) banner = { tone: 'info', icon: 'cards', text: T('guide.draw2', { cost: v.draw?.cost ?? 0, n: unpaid }) };
            else banner = { tone: 'info', icon: 'check', text: T('guide.draw3') };
        }
        if (phase === 'draw' && v.draw?.flow) {
            steps.push({ text: v.draw.flow.stage === 'missions' ? 'Игроки завершают выбор миссий' : v.draw.flow.stage === 'settle' ? 'Игроки оставляют или сбрасывают карты' : v.draw.flow.parallel ? 'Игроки одновременно выбирают колоды' : 'Игроки выбирают колоды по очереди', active: true });
            steps.push({ text: 'Переход к действиям — автоматически' });
        } else if (phase === 'draw') {
            steps.push({ text: T('guide.stepDraw'), done: drawTaken, active: !drawTaken, act: !drawTaken ? 'draw' : '' });
            steps.push({ text: T('guide.stepKeep', { n: unpaid }), done: drawTaken && !unpaid, active: drawTaken && unpaid > 0 });
            steps.push({ text: T('guide.stepNextAction'), done: false, active: drawTaken && !unpaid, act: drawTaken && !unpaid ? 'phase' : '' });
        } else if (phase === 'action') {
            if (allPassed) {
                steps.push({ text: T('guide.allPassed'), active: true, act: 'phase' });
            } else if (active) {
                const evDone = eventsTaken >= eventsNeeded;
                // The Event of the Round is owed some time this Round, not before
                // the first Action: both steps are open at once.
                if (!v.action?.requiredAction) steps.push({ text: T('guide.stepAct'), active: true, act: 'catalog' });
                steps.push({ text: T(evDone ? 'guide.stepEventDone' : 'guide.stepEvent'), done: evDone, active: !evDone, openTab: 'events' });
                if (evDone && !v.action?.final) steps.push({ text: T('action.pass'), active: true, act: 'pass' });
            } else if (v.bots?.canStep) {
                steps.push({ text: T('guide.stepBot', { name: EUPresentation.realm(currentSeat?.realm) }), active: true, act: 'bot' });
                steps.push({ text: T(eventsTaken >= eventsNeeded ? 'guide.stepEventDone' : 'guide.stepEvent'), done: eventsTaken >= eventsNeeded, openTab: 'events' });
            } else {
                steps.push({ text: T('guide.stepWait', { name: EUPresentation.realm(currentSeat?.realm) }), active: true });
            }
        } else if (phase === 'peace') {
            steps.push({ text: T('guide.stepPeace'), active: true, openTab: 'events' });
        } else if (phase === 'income') {
            const done = !!v.income?.collected;
            steps.push({ text: T('guide.stepIncome'), done, active: !done, act: !done ? 'collect' : '' });
        } else if (phase === 'cleanup') {
            steps.push({ text: T('guide.stepCleanup'), active: true });
        }
        this.hud.setGuide(banner, steps);
    },

    _syncEventMapTargets(view) {
        const pending = view.eventResolution;
        const command = pending?.decision ? 'answerEvent' : 'prepareEventAnswer';
        const decision = pending?.decision || (!this._eventDraft ? pending?.preview : null);
        const variants = decision?.variants || [];
        // Highlight the selected variant only; selecting another variant in the
        // event form updates the map without sending or resolving the decision.
        const selected = this.hud.activeEventVariant?.(decision?.token, command);
        const variant = variants.find(v => v.id === selected) || (selected == null ? variants[0] : null);
        const choices = variant?.choices || [];
        const targets = choices.filter(c => !c.when && c.count > 0 && c.options?.length).map(c => {
            const grouped = new Map();
            for (const id of c.options) {
                // Scripted Towns use opaque ids like `0:London` or `0:v:1:York`,
                // while legacy selectors often use the printed Province name.
                const name = this.map.provinceByName[id] ? id : String(c.labels?.[id] || '').split(' · ')[0];
                if (!this.map.provinceByName[name]) continue;
                if (!grouped.has(name)) grouped.set(name, []);
                grouped.get(name).push(id);
            }
            // If one physical city represents two legal ids, the list is needed
            // to disambiguate. Never guess which game token the user meant.
            return { key: c.key, options: Object.fromEntries([...grouped].filter(([, ids]) => ids.length === 1).map(([name, ids]) => [name, ids[0]])) };
        }).filter(t => Object.keys(t.options).length);
        // Stability relief is an explicit choice per province (plus decline),
        // not a select field. Keep the buttons and expose those same map picks.
        const relief = command === 'answerEvent' && decision?.kind === 'stabilityRelief';
        const names = relief ? variants.map(v => v.id).filter(id => id !== 'decline' && this.map.provinceByName[id])
            : [...new Set(targets.flatMap(t => Object.keys(t.options)))];
        if (this.hud.setMapTargetFields) this.hud.setMapTargetFields(targets.map(t => t.key));
        const key = names.length ? JSON.stringify([view.eventResolution.id, command, decision.token, names, targets]) : '';
        if (key === this._eventMapKey) return;
        if (this._eventMapKey && this.world.showMoveTargets) this.world.showMoveTargets([]);
        this._eventMapKey = key;
        this._eventMapTargets = key ? { names: new Set(names), decision: decision.token, targets, command, reliefEvent: relief ? pending.id : null } : null;
        if (key && this.world.showMoveTargets) {
            this.world.showMoveTargets(names, null, { provinceTargets: true });
            this.hud.toast?.('Выберите подсвеченный город на карте или в списке события.');
        }
    },

    /** Every place already filled in a pending target form is marked on the map
     * at once, so a pick is visible before (and without) the server's answer. */
    _syncPickedMarks() {
        const root = this.hud && this.hud.root;
        if (!root || !root.querySelectorAll || !this.world || !this.world.setPickedMarks) return;
        const items = [];
        for (const select of root.querySelectorAll('[data-content-target],select[data-action-value]')) {
            if (select.disabled || select.closest('[hidden]') || !select.value || this._inClosedDialog(select)) continue;
            const option = select.options && select.options[select.selectedIndex];
            if (!option || !option.value || !option.dataset) continue;
            if (option.dataset.mapArea) items.push({ kind: 'area', name: option.dataset.mapArea });
            else if (option.dataset.mapName) items.push({ kind: 'province', name: option.dataset.mapName });
        }
        const key = JSON.stringify(items);
        if (key === this._pickedKey) return;
        this._pickedKey = key;
        this.world.setPickedMarks(items);
    },

    /** A closed window keeps its last form in the DOM: nothing on the map answers it. */
    _inClosedDialog(el) {
        const dialog = el.closest('dialog');
        return !!dialog && dialog.open === false;
    },
    _syncGenericMapTargets() {
        const root = this.hud && this.hud.root;
        if (!root || !root.querySelectorAll) return;
        const fields = [];
        for (const form of root.querySelectorAll('[data-content-form]')) {
            for (const select of form.querySelectorAll('[data-content-target],select[data-action-value]')) {
                if (select.disabled || select.closest('[hidden]') || this._inClosedDialog(select)) continue;
                const targetKey = select.dataset.contentTarget || select.closest('[data-action-field]')?.dataset.actionField;
                if (!targetKey) continue;
                const options = {}, ambiguous = new Set(), areas = new Set(), realms = new Set();
                for (const option of Array.from(select.options || [])) {
                    if (!option.value) continue;
                    const name = option.dataset && (option.dataset.mapName || option.dataset.mapArea || option.dataset.mapRealm);
                    if (!name) continue;
                    // If two legal game tokens share one printed place, never guess.
                    if (ambiguous.has(name)) continue;
                    if (Object.hasOwn(options, name)) {
                        delete options[name]; areas.delete(name); realms.delete(name); ambiguous.add(name); continue;
                    }
                    options[name] = option.value;
                    if (option.dataset.mapArea) areas.add(name);
                    if (option.dataset.mapRealm) realms.add(name);
                }
                if (!Object.keys(options).length) continue;
                fields.push({ command: form.dataset.contentForm, id: form.dataset.contentId,
                    decision: form.dataset.contentDecision == null ? null : Number(form.dataset.contentDecision), areas, realms,
                    select, targets: [{ key: targetKey, options, realms }] });
            }
        }
        const old = this._genericMapKey || '';
        const names = new Set();
        // Realms whose name cannot be answered with a click: their list stays.
        const unreachable = new Set();
        for (const field of fields) {
            field.realmAt = this._realmCities(field.realms);
            const reached = new Set(field.realmAt.values());
            for (const realm of field.realms) if (!reached.has(realm)) unreachable.add(realm);
        }
        for (const field of fields) for (const place of Object.keys(field.targets[0].options)) {
            if (field.realms.has(place)) {
                for (const [city, realm] of field.realmAt) if (realm === place) names.add(city);
            } else if (field.areas.has(place)) {
                const cities = this.map.provinces.filter(p => String(p.area).toLowerCase() === String(place).toLowerCase());
                for (const province of cities) names.add(province.name);
                // A Territory has no printed Province: it lights up under its own name.
                if (!cities.length) names.add(place);
            } else if (this.map.provinceByName[place]) names.add(place);
        }
        const key = JSON.stringify([fields.map(field => ({ command: field.command, id: field.id, decision: field.decision,
            areas: [...field.areas].sort(), realms: [...field.realms].sort(), options: field.targets[0].options })), [...names].sort()]);
        this._genericMapKey = key;
        this._genericMapTargets = fields.length ? { fields, names } : null;
        if (root.addEventListener && !this._pickedListening) { this._pickedListening = true; root.addEventListener('change', () => this._syncPickedMarks()); }
        this._syncPickedMarks();
        const mapKeys = [...(this._eventMapTargets?.targets || []).map(t => t.key), ...fields.map(f => f.targets[0].key)];
        if (this.hud.setMapTargetFields) this.hud.setMapTargetFields(mapKeys, unreachable);
        if (key !== old) {
            // Disarmed picking lights nothing up: highlights advertise that a
            // click answers a form, which a text hint explicitly cancelled.
            if (!(this.hud && this.hud._mapPickDisarmed)) {
                const names = new Set([...(this._eventMapTargets?.names || []), ...(this._genericMapTargets?.names || [])]);
                if (this.world.showMoveTargets) this.world.showMoveTargets([...names], null, { provinceTargets: true });
            }
        }
    },
    /** Which city answers for which Realm of a list: the owner's towns first; a
     *  Realm that holds no town now (a Vassal on its overlord's land) answers
     *  through its printed Provinces that no other listed Realm owns. */
    _realmCities(realms) {
        const at = new Map(), rows = this.view?.sieges?.provinces || [];
        const holders = new Set();
        for (const row of rows) {
            const owner = EUPresentation.owner(row);
            if (realms.has(owner)) { at.set(row.name, owner); holders.add(owner); }
        }
        for (const province of this.map.provinces || []) {
            if (realms.has(province.owner) && !holders.has(province.owner) && !at.has(province.name)) at.set(province.name, province.owner);
        }
        return at;
    },
    /** The province a confirm chip hangs over: the picked city itself, else any
     *  province of the Area, else the Realm's town (its capital first). */
    _mapAnchor(name) {
        const map = this.map || {}, key = String(name || '').toLowerCase();
        if (name && map.provinceByName && map.provinceByName[name]) return map.provinceByName[name];
        const provinces = map.provinces || [];
        const inArea = provinces.find(p => String(p.area).toLowerCase() === key);
        if (inArea) return inArea;
        const owned = provinces.filter(p => String(p.owner || '').toLowerCase() === key);
        return owned.find(p => p.capital) || owned[0] || null;
    },
    /** The in-game replacement for window.confirm(): a small chip above the
     *  province that was clicked. It covers only its own pixels — the map and
     *  the panels behind stay clickable — and any press elsewhere (or Escape)
     *  closes it without acting. Without a DOM the choice is taken at once,
     *  the way the old window.confirm-less path always did. */
    _mapConfirm(anchorName, ask, proceed) {
        if (typeof document === 'undefined' || !document.createElement || !document.body) { proceed(); return; }
        this._closeMapConfirm();
        // A small window: the question, then a real Confirm button inside it.
        const chip = document.createElement('div');
        chip.className = 'eu-map-confirm';
        const line = document.createElement('span');
        line.className = 'emc-text';
        line.textContent = ask;
        const go = document.createElement('button');
        go.type = 'button';
        go.className = 'emc-go primary';
        go.textContent = EUI18n.lang === 'en' ? 'Confirm' : 'Подтвердить';
        if (typeof chip.appendChild === 'function') { chip.appendChild(line); chip.appendChild(go); }
        else chip.textContent = ask;
        let x = null, y = null;
        // Anchor at the pointer where the click happened; the province is only
        // a fallback for keyboard/programmatic picks with no cursor position.
        if (this._pointer && this._pointer.x != null) { x = this._pointer.x; y = this._pointer.y; }
        const province = x == null ? this._mapAnchor(anchorName) : null;
        const canvas = this.world && this.world.engine && typeof this.world.engine.getRenderingCanvas === 'function' ? this.world.engine.getRenderingCanvas() : null;
        const rect = canvas && typeof canvas.getBoundingClientRect === 'function' ? canvas.getBoundingClientRect() : { left: 0, top: 0 };
        if (province && this.world && typeof this.world.project === 'function') {
            const p = this.world.project(province.x, province.z, 46);
            if (p && p.x != null) { x = rect.left + p.x; y = rect.top + p.y; }
        }
        const vw = typeof innerWidth !== 'undefined' ? innerWidth : 1920;
        const vh = typeof innerHeight !== 'undefined' ? innerHeight : 1080;
        if (x == null) { x = vw / 2; y = vh - 140; }
        // Keep the window on screen even when its anchor sits off the frame.
        chip.style.left = Math.min(Math.max(x, 130), vw - 130) + 'px';
        chip.style.top = Math.min(Math.max(y, 96), vh - 104) + 'px';
        (go.addEventListener ? go : chip).addEventListener('click', ev => { if (ev && ev.stopPropagation) ev.stopPropagation(); this._closeMapConfirm(); proceed(); });
        document.body.appendChild(chip);
        this._mapConfirmChip = chip;
        // The click that opened the chip is still bubbling: watch for outside
        // presses only on the next tick, so the opening one never closes it.
        setTimeout(() => {
            // A second click may already have replaced this chip: only the live one listens.
            if (this._mapConfirmChip !== chip) return;
            this._mapConfirmAway = ev => {
                const t = ev && ev.target;
                if (!t || !this._mapConfirmChip || t === this._mapConfirmChip || (typeof this._mapConfirmChip.contains === 'function' && this._mapConfirmChip.contains(t))) return;
                this._closeMapConfirm();
            };
            this._mapConfirmEsc = ev => { if (ev && ev.key === 'Escape') this._closeMapConfirm(); };
            if (document.addEventListener) {
                document.addEventListener('pointerdown', this._mapConfirmAway, true);
                document.addEventListener('keydown', this._mapConfirmEsc, true);
            }
        }, 0);
    },
    _closeMapConfirm() {
        if (this._mapConfirmAway && typeof document !== 'undefined' && document.removeEventListener) {
            document.removeEventListener('pointerdown', this._mapConfirmAway, true);
            document.removeEventListener('keydown', this._mapConfirmEsc, true);
        }
        this._mapConfirmAway = null;
        this._mapConfirmEsc = null;
        const chip = this._mapConfirmChip;
        this._mapConfirmChip = null;
        if (!chip) return;
        if (typeof chip.remove === 'function') chip.remove();
        else if (chip.parentNode && typeof chip.parentNode.removeChild === 'function') chip.parentNode.removeChild(chip);
    },
    /** Does an open Event decision accept the place this army stands on? */
    _eventAsksFor(token) {
        const name = token.province, area = this.map.provinceByName[name]?.area;
        if (!area) return false;
        if (this._eventMapTargets?.names.has(name)) return true;
        return (this._genericMapTargets?.fields || []).some(field => field.command === 'answerEvent'
            && (field.realmAt?.has(name) || [name, area].some(key => Object.hasOwn(field.targets[0].options, key))));
    },
    _pickGenericMapTarget(logical, label = '') {
        // Two fields may accept the same place (from / to): the next click
        // belongs to the one that is still empty.
        const fits = (this._genericMapTargets?.fields || []).filter(field => Object.hasOwn(field.targets[0].options, logical));
        const candidate = fits.find(field => !field.select?.value) || fits[0];
        if (!candidate) return false;
        const text = label || (candidate.realms.has(logical) ? EUPresentation.realm(logical)
            : candidate.areas.has(logical) ? EUPresentation.area(logical) : EUPresentation.city(logical));
        const ask = EUI18n.lang === 'en' ? `Confirm: ${text}` : `Подтвердите: ${text}`;
        this._mapConfirm(logical, ask, () => {
            const ok = this.hud.pickEventProvince?.(logical, candidate.decision, candidate.targets, candidate.command, candidate.id);
            this.hud.toast(ok ? (EUI18n.lang === 'en' ? 'Marked: ' : 'Отмечено: ') + text
                : (EUI18n.lang === 'en' ? 'Already chosen: ' : 'Уже выбрано: ') + text);
        });
        return true;
    },
    select(meta) {
        if (!meta) return;
        // A text hint disarms map-target picking: city clicks select cities
        // again until the player touches the open form (EUContentUI.bind).
        const pickReady = !(this.hud && this.hud._mapPickDisarmed);
        // An army standing on the asked place must not swallow the click: while
        // an Event waits for a target the piece answers for the city under it.
        if (meta.kind === 'token' && meta.token?.type === 'army' && this._eventAsksFor(meta.token)) {
            meta = { kind: 'province', name: meta.token.province };
        }
        if (meta.kind === 'realm' && meta.id) {
            if (pickReady && this._genericMapTargets && (this._genericMapTargets.fields || []).some(field => field.realms.has(meta.id))) {
                this._pickGenericMapTarget(meta.id, EUPresentation.realm(meta.id)); return;
            }
            this._focusRealm(meta.id); return;
        }
        if (this._lobbyPickFromBoard(meta)) return;
        // A highlighted target always answers a click, even after a text hint disarmed
        // picking: the hint only means «look at that place» for places that are not targets.
        if (this._eventMapTargets && ['eventProvince', 'province'].includes(meta.kind) && this._eventMapTargets.names.has(meta.name)) {
            const cityName = EUPresentation.city(meta.name);
            const ask = EUI18n.lang === 'en' ? `Confirm: ${cityName}` : `Подтвердите: ${cityName}`;
            const source = this._eventMapTargets;
            this._mapConfirm(meta.name, ask, () => {
                if (source !== this._eventMapTargets) return;
                if (source.reliefEvent) { this._order({t:'answerEvent', event:source.reliefEvent, decision:source.decision, reward:meta.name}); return; }
                if (this.hud.pickEventProvince?.(meta.name, this._eventMapTargets.decision, this._eventMapTargets.targets, this._eventMapTargets.command)) this.hud.toast(this._T('notice.marked', {name:cityName}, 'Отмечено: ' + cityName));
                else this.hud.toast(this._T('notice.optionFirst', null, 'Сначала выберите вариант события. Затем выберите город.'));
            });
            return;
        }
        // A march, a sail or an Area order in progress takes the click before the optional
        // forms of the side panels; only an open Event decision comes first.
        const ordering = !!(this.moveMode || this.navalMode || this.pendingAreaAct);
        if (this._genericMapTargets && ['eventProvince', 'province', 'area'].includes(meta.kind)
            && (!ordering || this._genericMapTargets.fields.some(field => field.command === 'answerEvent'))) {
            const province = meta.kind === 'area' ? this.map.provinces.find(p => String(p.area).toLowerCase() === String(meta.name).toLowerCase()) : this.map.provinceByName[meta.name];
            const cityName = province?.name || '';
            const areaName = meta.kind === 'area' ? meta.name : province?.area || '';
            if (meta.kind === 'area' && this._pickGenericMapTarget(areaName, EUPresentation.area(areaName))) return;
            if (cityName && this._genericMapTargets.names.has(cityName)) {
                if (this._pickGenericMapTarget(cityName, EUPresentation.city(cityName))) return;
            }
            if (meta.kind !== 'area' && cityName) {
                const owner = this._genericMapTargets.fields.map(field => field.realmAt?.get(cityName)).find(Boolean);
                // A city click answers an Area option with that Area — the exact
                // picked city names the confirmation, never the owning realm.
                if (areaName && this._genericMapTargets.fields.some(field => field.areas.has(areaName))) {
                    this._pickGenericMapTarget(areaName, EUPresentation.city(cityName)); return;
                }
                if (owner) {
                    this._pickGenericMapTarget(owner, EUPresentation.realm(owner)); return;
                }
            }
        }
        if (meta.kind === 'empty') {
            if (this.moveMode || this.navalMode || this.pendingAreaAct) {
                this._exitModes();
                this._refreshGuide();
                if (this.hud._lastControls) this.hud.setControls(this.hud._lastControls);
            } else if (this.selected || this.selectedArea || this.selectedArmy || this.selectedNavy || this.selectedTradeNode || this.selectedSea) {
                this._clearSelection();
            }
            return;
        }
        if (meta.kind === 'navalTarget') {
            if (this.navalMode && this.selectedNavy) this._sendNaval(this.selectedNavy.where, meta.to, false);
            return;
        }
        if (meta.kind === 'tradeNode') {
            this._exitModes();
            this.selected = null; this.selectedArea = null; this.selectedArmy = null;
            this.selectedNavy = null; this.selectedSea = null; this.selectedTradeNode = meta.id;
            this.world.select(null);
            if (this.world.selectToken) this.world.selectToken(null);
            const info = this._showTradeNode(meta.id, true);
            if (info && !this._worldMode && Number.isFinite(info.x) && Number.isFinite(info.z)) this.world.focus(info.x, info.z);
            this._refreshGuide();
            return;
        }
        const token = meta.kind === 'token' ? meta.token : null;
        if (token && token.type === 'navy') {
            if (this.moveMode) this._exitModes();
            this.selected = null; this.selectedArea = null; this.selectedArmy = null;
            this.selectedTradeNode = null; this.selectedSea = null;
            this.world.select(null);
            if (Number.isFinite(token.x) && Number.isFinite(token.z)) this.world.focus(token.x, token.z);
            if (token.mine || token.realm === this.player) {
                const fleet = this._myNavies().find(n => n.where === token.area) || { where: token.area, ships: [], count: token.count || 0, hasLight: false, x: token.x, z: token.z };
                this.selectedNavy = fleet;
                if (this.world.selectToken) this.world.selectToken(fleet.where, 'navy');
                const targets = this._navalTargetsFor(fleet.where);
                if (this.navalMode) {
                    this._showNavalTargets(targets, fleet.where, { preview: false });
                    if (this.hud.setTargetState) this.hud.setTargetState('naval', [], targets.map(t => t.to));
                    this.hud.toast(targets.length ? this._T('notice.fleetSelected', null, 'Флот выбран. Выберите подсвеченное море или порт.') : this._T('notice.noSea', null, 'Нет доступного морского маршрута.'));
                } else if (this._canInteract() && targets.length) {
                    this._showNavalTargets(targets, fleet.where, { preview: true });
                }
                this._showNavy(fleet, true);
            } else {
                this.selectedNavy = null;
                if (this.world.selectToken) this.world.selectToken(null);
                this.hud.showInfo(this._seaLabel(token.area || 'Флот'), [
                    ['Держава', EUPresentation.realm(token.realm)],
                    ['Корабли', token.count || 0],
                ], [], { eyebrow: this._T('info.navyEyebrow', null, 'ФЛОТ · ') + EUPresentation.realm(token.realm), rawTitle: true, owner: token.realm });
            }
            this._refreshGuide();
            return;
        }
        const areaOnly = meta.kind === 'area' || token?.type === 'rebels';
        const areaName = token?.type === 'rebels' ? token.area : meta.name;
        const name = meta.kind === 'province' ? meta.name : token && token.province;
        // A Territory of a Distant Continent has no printed Province: the Area
        // itself answers the click, or Explore and Colonize could never reach it.
        const province = areaOnly ? this.map.provinces.find(p => p.area === areaName) || (this.map.areaByName?.[areaName] ? { name: '', area: areaName } : null)
            : name && this.map.provinceByName[name];
        if (!province) return;

        // An order picked in the catalog waits for its target: the first Area
        // clicked on the map receives it and the pick ends.
        if (this.pendingAreaAct) {
            const act = this.pendingAreaAct;
            const spec = this._areaPickSpec(act);
            if (spec?.strict && !spec.areas.some(a => String(a).toLowerCase() === String(province.area).toLowerCase())) {
                this.hud.toast(this._areaPickGoal(spec));
                return;
            }
            const label = EUPresentation.area(province.area);
            const ask = EUI18n.lang === 'en' ? `Confirm: ${label} for ${spec?.label || act}` : `Подтвердите: ${label} — ${spec?.label || act}`;
            this._mapConfirm(province.name || province.area, ask, () => {
                this._exitModes();
                this._refreshGuide();
                this._runAreaAct(act, province.area);
            });
            return;
        }

        if (this.navalMode && !token) this._exitModes();
        if (token && token.type === 'army' && token.realm === this.player) {
            this.selectedArmy = token;
            this.selectedNavy = null;
            if (this.world.showNavalTargets) this.world.showNavalTargets([]);
            if (this.world.selectToken) this.world.selectToken(token.area, 'army');
            const names = this._moveTargetsFor(token);
            if (this.moveMode) {
                this._showMoveTargets(names, { preview: false });
                if (this.hud.setTargetState) this.hud.setTargetState('march', (this.view?.movement || []).filter(r => r.from === token.area).map(r => r.to), [], token.area);
                this.hud.toast(this._T('notice.armySelected', null, 'Армия выбрана. Доступные области подсвечены.'));
            } else if (this._canInteract() && names.length) {
                this._showMoveTargets(names, { preview: true });
            }
        } else if (this.moveMode) {
            if (!this.selectedArmy) {
                this.hud.toast(this._T('notice.pickArmy', null, 'Сначала выберите свою армию на карте.'));
                return;
            }
            const sourceArea = this.selectedArmy.area;
            const route=(this.view?.movement||[]).find(r=>r.from===sourceArea&&r.to===province.area);
            if ((this.view?.scenarioLobby?.offLimitsAreas || []).includes(province.area)) return this.hud.toast(this._T('notice.outside', null, 'Эта область вне сценария.'));
            if (route && province.area !== sourceArea) {
                this._requestMarch(route);
                return;
            } else {
                this.hud.toast(this._T('notice.outOfReach', null, 'Цель вне досягаемости. Выберите подсвеченную область.'));
                return;
            }
        }

        this.selected = areaOnly ? null : name;
        this.selectedArea = province.area;
        this.selectedNavy = null; this.selectedTradeNode = null; this.selectedSea = null;
        if (!token && !this.moveMode) {
            if (this.world.showNavalTargets) this.world.showNavalTargets([]);
            const ownHere = (this.view?.sieges?.armies || []).find(a => a.mine && String(a.where).toLowerCase() === String(province.area).toLowerCase());
            if (!ownHere && this.selectedArmy && this.selectedArmy.area !== province.area) {
                // Keep subtle preview when inspecting a neighbor if army already selected.
            } else if (!this.selectedArmy) {
                this._showMoveTargets([]);
            }
        }
        if (areaOnly) this.world.selectArea(province.area);
        else this.world.select(name);
        const active = this._canInteract();
        const hasArmy = active && (this.view.sieges && this.view.sieges.armies || []).some(a =>
            a.mine && String(a.where).toLocaleLowerCase('ru') === String(province.area).toLocaleLowerCase('ru'));
        const ownerRow = this.view && this.view.sieges && this.view.sieges.provinces.find(p => p.name === name);
        if (this.moveMode && this.selectedArmy) {
            this._showMoveTargets(this._moveTargetsFor(this.selectedArmy), { preview: false });
        }
        if (areaOnly) this._showArea(province.area);
        else this._showProvince(name);
        this.hud.setActionEnabled('siege', !!hasArmy, hasArmy ? this._T('action.siege') : this._T('action.needSiege'));
        this.hud.setActionEnabled('build', !!active && !!ownerRow && ownerRow.owner === this.player, !active ? this._T('action.notYourTurn') : ownerRow?.owner !== this.player ? 'Выберите собственную провинцию.' : this._T('action.build'));
        this._refreshGuide();
    },

    /** Area-targeted orders the catalog can start: label and the Areas worth lighting up. */
    _areaPickSpec(act) {
        const v = this.view || {}, T = (k, x, d) => this._T(k, x, d);
        const lower = s => String(s || '').toLowerCase();
        const ownArmyAreas = (v.sieges?.armies || []).filter(a => a.mine).map(a => a.where);
        const specs = {
            siege: { label: T('pick.siege', null, 'Осада'), areas: ownArmyAreas },
            influence: { label: T('pick.influence', null, 'Влияние'), areas: (v.diplo?.influenceAction?.areas || []).map(r => r.area) },
            fabricate: { label: T('pick.fabricate', null, 'Претензия'), areas: [] },
            convert: { label: T('pick.convert', null, 'Обращение области'), areas: (v.religion?.areas || []).map(a => a.area) },
            core: { label: T('pick.core', null, 'Щитовая область'), areas: [] },
            explore: { roll: v.explore, label: T('pick.explore', null, 'Исследование'), areas: (v.explore?.options || []), strict: true },
            colonize: { label: T('pick.colonize', null, 'Колонизация'), areas: (v.colonizeAreas || []), strict: true },
            declareWar: { label: T('pick.declareWar', null, 'Объявление войны'), areas: [] },
        };
        const spec = specs[act];
        if (!spec) return null;
        spec.areas = spec.areas.filter(Boolean).filter((a, i, arr) => arr.findIndex(b => lower(b) === lower(a)) === i);
        return spec;
    },

    /** Start an Area-targeted order from the catalog: if an Area is already
     *  selected the order goes out at once, otherwise the next Area clicked on
     *  the map receives it. */
    _startAreaPick(act) {
        const spec = this._areaPickSpec(act);
        if (!spec) return;
        if (!this._canInteract()) return this.hud.toast(this._T('action.notYourTurn', null, 'Сейчас действие недоступно: ход не ваш'));
        if (spec.strict && !spec.areas.length) return this.hud.toast(this._T('pick.none', null, 'Сейчас нет ни одной подходящей области'));
        const selectedArea = this.selectedArea || (this.selected && this.map.provinceByName[this.selected]?.area) || '';
        // An Area left selected from earlier is the target only if the order can go there.
        const same = a => String(a).toLowerCase() === selectedArea.toLowerCase();
        const fits = spec.strict ? spec.areas.some(same) : !['declareWar', 'fabricate'].includes(act)
            || (this.view.sieges?.provinces || []).some(p => same(p.area) && p.owner && p.owner !== this.player);
        if (selectedArea && fits) {
            const label = EUPresentation.area(selectedArea);
            const ask = EUI18n.lang === 'en' ? `Confirm: ${label} for ${spec.label}` : `Подтвердите: ${label} — ${spec.label}`;
            this._mapConfirm(this.selected || selectedArea, ask, () => this._runAreaAct(act, selectedArea));
            return;
        }
        this._exitModes();
        this.pendingAreaAct = act;
        if (this.world.setTargetCursor) this.world.setTargetCursor('pick');
        if (spec.areas.length) {
            const names = spec.areas.map(a => this.map.provinces.find(p => String(p.area).toLowerCase() === String(a).toLowerCase())?.name || a).filter(Boolean);
            this._showMoveTargets(names, { preview: false });
        }
        if (spec.strict) {
            const spot = this.world._distantPosition?.(spec.areas[0]);
            if (spot && this.world.focus) this.world.focus(spot.x, spot.z);
            this.hud.toast(this._areaPickGoal(spec));
        } else this.hud.toast(`${spec.label}: ${this._T('pick.clickArea', null, 'щёлкните по области на карте')}${spec.areas.length ? ' · ' + this._T('pick.lit', null, 'подходящие подсвечены') : ''} · Esc — ${this._T('pick.cancel', null, 'отмена')}`);
        this._refreshGuide();
    },

    /** What a pick with a closed list of Areas is waiting for, by name. */
    _areaPickGoal(spec) {
        const roll = spec.roll;
        const face = roll ? ` · ${roll.number}${roll.hazard ? ' ☠' : ''}` : '';
        return `${spec.label}${face} — ${this._T('pick.oneOf', null, 'выберите на карте')}: ${spec.areas.map(a => EUPresentation.area(a)).join(', ')}`;
    },

    /** Send an Area-targeted order picked in the catalog to the chosen Area. */
    _runAreaAct(act, area) {
        if (act === 'declareWar') {
            const v = this.view || {};
            const row = (v.sieges?.provinces || []).find(p => String(p.area).toLowerCase() === String(area).toLowerCase() && p.owner && p.owner !== this.player);
            if (!row) return this.hud.toast(this._T('pick.noEnemyHere', null, 'В этой области нет чужих провинций'));
            const isNpr = row.owner === 'npr';
            const owner = isNpr ? row.npr : row.owner;
            if (!owner) return;
            if (this.hud.openConfirmWar) this.hud.openConfirmWar(owner, EUPresentation.realm(owner), isNpr);
            return;
        }
        this._handleInfoAction({ act, area });
    },

    _requestMarch(route) {
        const march = () => {
            if (route.opposition) {
                const current = this.view?.movement?.find(r=>r.from===route.from && r.to===route.to && r.via===route.via);
                if (!current || current.mil!==route.mil || JSON.stringify(current.opposition)!==JSON.stringify(route.opposition)) {
                    this.hud.toast(this._T('notice.marchChanged', null, 'Карта изменилась. Выберите цель марша ещё раз.')); return;
                }
            }
            this._order({t:'move', from:route.from, to:route.to, ...(route.via ? {via:route.via} : {})});
            this._exitModes(); this.selectedArmy = null;
            this.world.selectToken?.(null);
            if (!this._canPrepare()) this.hud.toast(this._T('notice.marchSent', {name:EUPresentation.area(route.to)}, 'Марш отправлен · ' + EUPresentation.area(route.to)));
        };
        if (route.opposition) this.hud.openMarchForecast(route, march);
        else march();
    },

    _handleInfoAction(payload) {
        const { act, area, province, to, slot } = payload || {};
        if (act === 'suppressUnrest') return this.hud.openSuppression(this.view,province);
        if (act === 'recruit') {
            if (this.hud.openRecruit) this.hud.openRecruit(this.view, { area: area || this.selectedArea || '', province: province || this.selected || '' });
            return;
        }
        if (act === 'quickInf' && area) {
            this._order({ t: 'recruit', lines: [{ type: 'infantry', where: area, count: 1 }] });
            return;
        }
        if (act === 'marchFrom' && area) {
            const army = (this.view?.sieges?.armies || []).find(a => a.mine && a.where === area);
            const p = this.map.provinces.find(x => x.area === area);
            if (army && p) {
                this.selectedArmy = { type: 'army', realm: this.player, area: army.where, province: p.name, strength: army.strength, mine: true };
                if (this.world.selectToken) this.world.selectToken(area, 'army');
                if (!this.moveMode) this.action('move');
                else {
                    const names = this._moveTargetsFor(this.selectedArmy);
                    this._showMoveTargets(names, { preview: false });
                    if (this.hud.setTargetState) this.hud.setTargetState('march', (this.view?.movement || []).filter(r => r.from === area).map(r => r.to), [], area);
                }
                this._refreshGuide();
            }
            return;
        }
        if (act === 'marchTo' && area) {
            const route = (this.view?.movement || []).find(r => r.to === area && (!this.selectedArmy || r.from === this.selectedArmy.area))
                || (this.view?.movement || []).find(r => r.to === area);
            if (route) this._requestMarch(route);
            return;
        }
        if (act === 'siege' && area) {
            // The Siege window picks the Participants and the Provinces; only a
            // plain order without it goes out for an Area with no Army of mine.
            const besieged = (this.view?.sieges?.armies || []).find(a => a.mine && a.where === area);
            if (besieged && this.hud.openSiege) { this.hud.openSiege(this.view, { where: area, provinces: province ? [province] : null }); return; }
            this._order({ t: 'siege', where: area, ...(province ? { provinces: [province] } : {}) });
            return;
        }
        if (act === 'sailFrom' && area) {
            const fleet = this._myNavies().find(n => n.where === area);
            if (fleet) {
                this.selectedNavy = fleet;
                if (this.world.selectToken) this.world.selectToken(fleet.where, 'navy');
                if (!this.navalMode) this.action('naval');
                this._refreshGuide();
            }
            return;
        }
        if (act === 'sailTo' && area && to) { this._sendNaval(area, to, !!slot); return; }
        if (act === 'influence' && area) {
            this._order({ t: 'influence', area, count: 1 });
            return;
        }
        if (act === 'fabricate' && area) {
            this._order({ t: 'fabricateClaims', area, count: 1 });
            return;
        }
        if (act === 'convert' && area) { this._order({ t: 'convertArea', area }); return; }
        if (act === 'core' && area) { this._order({ t: 'coreToken', area }); return; }
        if (act === 'exploreRoll') { this._order({ t: 'explore' }); return; }
        if (act === 'explore' && area) { this._order({ t: 'explore', area }); return; }
        if (act === 'colonize' && area) { if (this.hud.openColonize) this.hud.openColonize(this.view, area); return; }
        if (act === 'openArea' && area) { this.select({ kind: 'area', name: area }); return; }
        if (act === 'openDiplo') { if (this.hud.setTab) this.hud.setTab('diplo'); return; }
        if (act === 'openEvents') { if (this.hud.setTab) this.hud.setTab('events'); return; }
        if (act === 'trade') { this.action('trade'); return; }
        if (act === 'tradeLayer') {
            if (this.world.setLayer) this.world.setLayer('trade');
            if (this.hud.setMapLayer) this.hud.setMapLayer('trade');
        }
    },

    _showTradeNode(id, open = true) {
        const info = this.world.tradeNodeInfo ? this.world.tradeNodeInfo(id) : null;
        if (!info) return null;
        const T = (k, fb) => this._T(k, null, fb);
        const rows = [[T('trade.type', 'Тип'), T(info.maritime ? 'trade.maritime' : 'trade.inland', info.maritime ? 'Морской торговый узел' : 'Сухопутный торговый узел')]];
        if (info.expanded) rows.push([T('trade.status', 'Статус'), T('trade.expanded', 'Расширенный')]);
        const mText = (info.merchants || []).length
            ? info.merchants.map(m => `${EUPresentation.realm(m.realm)} (${T(m.used ? 'trade.used' : 'trade.ready', m.used ? 'использован' : 'готов')})`).join(', ')
            : T('trade.none', 'Нет');
        rows.push([T('trade.merchants', 'Купцы'), mText]);
        if (info.zones && info.zones.length) {
            rows.push([T('trade.zones', 'Морские зоны'),
                info.zones.map(z => {
                    const zl = this._seaLabel(z.name || z.label);
                    return z.slots ? `${zl} (${z.ships}/${z.slots})` : zl;
                }).join(', ')]);
        }
        if (info.pirates > 0) rows.push([T('trade.pirates', 'Пираты'), String(info.pirates)]);
        if (info.provinces && info.provinces.length) rows.push([T('trade.provinces', 'Провинции'), info.provinces.slice(0, 6).map(p => EUPresentation.city(p)).join(', ')]);
        const actions = [];
        if (this.view?.trade?.pending?.length) actions.push({ act: 'trade', icon: 'coin', label: T('guide.openTrade', 'Выбрать узел'), primary: true });
        if (this.world._layer !== 'trade') actions.push({ act: 'tradeLayer', icon: 'globe', label: T('info.openTradeLayer', 'Слой торговли') });
        const nodeTitle = EUPresentation.tradeNode(id) !== id ? EUPresentation.tradeNode(id) : EUPresentation.tradeNode(info.name);
        this.hud.showInfo(nodeTitle, rows, [], { eyebrow: T('info.tradeEyebrow', 'ТОРГОВЫЙ УЗЕЛ'), rawTitle: true, actions, open });
        return info;
    },

    _showNavy(fleet, open = true) {
        const P = EUPresentation, T = (k, vars, fb) => this._T(k, vars, fb);
        const active = this._canInteract();
        const targets = this._navalTargetsFor(fleet.where);
        const mp = this.view?.economy?.navalMP ?? 1;
        const unitLabel = u => `${T('recruit.' + u.type, null, u.type)} × ${u.count}`;
        const rows = [
            [T('info.shipComposition', null, 'Состав флота'), (fleet.ships || []).map(unitLabel).join(', ') || String(fleet.count || 0)],
            ['Всего кораблей', String(fleet.count || 0)],
        ];
        const actions = [
            { act: 'sailFrom', area: fleet.where, icon: 'ship', label: T('info.sailFrom', null, 'Отправить флот'), cost: `${mp} MIL`, primary: true, disabled: !active || !targets.length, title: !active ? T('action.notYourTurn') : !targets.length ? T('info.noReachableSeas') : '' },
            { act: 'tradeLayer', icon: 'globe', label: T('info.openTradeLayer', null, 'Слой торговли') },
        ];
        const destHtml = `<div class="naval-dest-wrap"><div class="section-heading"><span>${P.esc(T('info.reachableSeas', null, 'ДОСТУПНЫЕ МОРЯ И ПОРТЫ'))}</span><small>${targets.length}</small></div>
            ${targets.length ? `<div class="naval-dest-list">${targets.map(tr => {
                const lbl = this._seaLabel(tr.to);
                const canGuard = tr.slots > 0 && fleet.hasLight && !tr.battle;
                return `<div class="naval-dest-row">
                    <button type="button" data-info-act="sailTo" data-area="${P.esc(fleet.where)}" data-to="${P.esc(tr.to)}" ${active ? '' : 'disabled'}>${P.icon('ship')}<span>${P.esc(lbl)}${tr.opposition ? ` ⚔ ${P.esc(tr.opposition.total)}` : tr.battle ? ' ⚔' : ''}</span></button>
                    ${canGuard ? `<button type="button" class="guard-btn" data-info-act="sailTo" data-area="${P.esc(fleet.where)}" data-to="${P.esc(tr.to)}" data-slot="1" ${active ? '' : 'disabled'} title="${P.esc(T('info.sailGuard', null, 'Охранять торговлю'))}">⚓</button>` : ''}
                </div>`;
            }).join('')}</div>` : `<p class="muted small-note">${P.esc(T('info.noReachableSeas', null, 'Нет доступных морских переходов.'))}</p>`}</div>`;
        this.hud.showInfo(this._seaLabel(fleet.where), rows, [], {
            eyebrow: T('info.navyEyebrow', null, 'ФЛОТ · ') + P.realm(this.player),
            rawTitle: true, owner: this.player, actions, extraHtml: destHtml, open,
        });
    },

    _showSeaZone(zoneName, open = true) {
        const T = (k, vars, fb) => this._T(k, vars, fb);
        this.selected = null; this.selectedArea = null; this.selectedNavy = null;
        this.selectedTradeNode = null; this.selectedSea = zoneName; this.selectedRealm = null;
        const G = typeof EUGeography !== 'undefined' ? EUGeography : null;
        const slots = Number(G && G.sea && G.sea(zoneName)?.slots) || 0;
        const prot = (this.view?.protection || {})[zoneName] || {};
        const guardText = Object.entries(prot).filter(([, n]) => n > 0).map(([r, n]) => `${EUPresentation.realm(r)} × ${n}`).join(', ') || 'Нет';
        const fleets = Object.values(this.view?.mats || {}).flatMap(m => (m.armies || []).filter(a => a.where === zoneName)
            .map(a => `${EUPresentation.realm(m.id)} (${(a.units || []).reduce((s, u) => s + Number(u.count || 0), 0)})`));
        const actions = [];
        const active = this._canInteract();
        const reach = (this.view?.naval || []).find(r => r.to === zoneName);
        if (reach && active) actions.push({ act: 'sailTo', area: reach.from, to: zoneName, icon: 'ship', label: T('info.sailTo', { to: this._seaLabel(zoneName) }), cost: `${this.view?.economy?.navalMP ?? 1} MIL`, primary: true });
        actions.push({ act: 'tradeLayer', icon: 'globe', label: T('info.openTradeLayer', null, 'Слой торговли') });
        this.hud.showInfo(this._seaLabel(zoneName), [
            ['Слоты охраны торговли', slots ? `${guardText} (${slots})` : 'Нет'],
            ['Флоты в зоне', fleets.join(', ') || 'Нет'],
        ], [], { eyebrow: T('info.seaEyebrow', null, 'МОРСКАЯ ЗОНА'), rawTitle: true, actions, open });
    },

    _areaBadges(area) {
        const v = this.view, mat = v?.mats?.[String(this.playerSeat)];
        if (!v || !mat || !area) return [];
        const T = (k, vars, fb) => this._T(k, vars, fb);
        const up = String(area).toUpperCase(), low = String(area).toLowerCase();
        const badges = [];
        if ((v.sieges?.armies || []).some(a => a.mine && String(a.where).toLowerCase() === low)) badges.push({ icon: 'flag', label: T('info.yourArmyHere', null, 'Ваше войско'), tone: 'gold' });
        if ((mat.claims || []).some(c => String(c).toUpperCase() === up)) badges.push({ icon: 'scroll', label: T('info.yourClaim', null, 'Претензия'), tone: 'teal' });
        if ((mat.cores || []).some(c => String(c).toUpperCase() === up)) badges.push({ icon: 'seal', label: T('info.yourCore', null, 'Щитовая'), tone: 'green' });
        const inf = (mat.influence || []).find(i => String(i.area || '').toLowerCase() === low);
        if (inf && inf.value > 0) badges.push({ icon: 'cube', label: T('info.yourInfluence', { n: inf.value }), tone: 'teal' });
        return badges;
    },

    _areaActions(area, province, ownerRow) {
        const v = this.view, P = EUPresentation, T = (k, vars, fb) => this._T(k, vars, fb);
        if (!v || !this.player || !area) return [];
        const off = (v.scenarioLobby?.offLimitsAreas || []).includes(area);
        if (off) return [];
        const active = this._canInteract();
        const econ = v.economy || {};
        const actions = [];
        const provRows = (v.sieges?.provinces || []).filter(p => String(p.area).toLowerCase() === String(area).toLowerCase());
        const ownsAny = provRows.some(p => p.owner === this.player);
        const ownsAll = provRows.length > 0 && provRows.every(p => p.owner === this.player);
        const hasForeign = provRows.some(p => p.owner !== this.player);
        const ownArmy = (v.sieges?.armies || []).find(a => a.mine && String(a.where).toLowerCase() === String(area).toLowerCase());
        const infRow = (v.diplo?.influenceAction?.areas || []).find(r => String(r.area).toLowerCase() === String(area).toLowerCase());
        const dissent = (v.religion?.areas || []).some(a => String(a.area).toLowerCase() === String(area).toLowerCase());
        const printedArea = this.map.areaByName?.[area];
        const isDistant = !!(printedArea && (printedArea.distant || printedArea.territory || printedArea.board && printedArea.board !== 'europe'));
        const owner = ownerRow ? (ownerRow.owner === 'npr' ? ownerRow.npr : ownerRow.owner) : province?.owner;
        const isNpr = !!(ownerRow && ownerRow.owner === 'npr');
        const myId = this.player;
        const atWarWithOwner = !!(owner && owner !== myId && (
            (v.diplo?.wars || []).some(w => !w.ended && ((w.attacker === myId && w.defender === owner) || (w.defender === myId && w.attacker === owner)))
            || (v.npr?.enemies || []).some(e => e.id === owner)));

        const unrestHere = (v.suppression?.rows || []).filter(r => province ? r.name === province.name : String(r.area).toUpperCase() === String(area).toUpperCase());
        if (unrestHere.length) {
            const target = unrestHere.find(r=>!r.blocked) || unrestHere[0];
            const reason = target.blocked || v.suppression.blocked;
            actions.push({act:'suppressUnrest', area, province:target.name, label:T('action.suppressUnrest'), icon:'flame', cost:'1 MIL',
                primary:!reason, disabled:!!reason, title:reason || 'Выбрать провинции · основное действие'});
        }
        if (!v.suppression && province && owner === myId && EUPresentation.cityStatus?.(v, province.name, owner, ownerRow)?.unrest) {
            actions.push({act:'suppressUnrest', area, province:province.name, label:T('action.suppressUnrest'),
                icon:'flame', disabled:true, title:T('hud.oldRulesServer')});
        }
        if (ownArmy) {
            // The march is always ordered FROM the Area where the army stands; the
            // targets light up on the map. The chip shows the cheapest route and
            // "+" when a mountain border or Military Access can ask for more.
            const routes = (v.movement || []).filter(r => r.from === ownArmy.where);
            const costs = routes.map(r => Number(r.mil ?? 1));
            const base = costs.length ? Math.min(...costs) : (v.army?.recruitMP ?? 1);
            const more = costs.some(c => c > base);
            actions.push({ act: 'marchFrom', area: ownArmy.where, icon: 'flag', label: T('info.marchFrom', null, 'Переместить войска'), cost: `${base}${more ? '+' : ''} MIL`, primary: active, disabled: !active, title: active ? '' : T('action.notYourTurn') });
            if (hasForeign) actions.push({ act: 'siege', area, province: atWarWithOwner ? province?.name : '', icon: 'castle', label: T('info.siegeHere', null, 'Начать осаду'), disabled: !active, title: active ? '' : T('action.notYourTurn') });
        }
        if (ownsAny) {
            actions.push({ act: 'recruit', area, province: province?.name || '', icon: 'reserve', label: T('info.recruitHere', null, 'Нанять войска / флот'), cost: `${v.army?.recruitMP ?? 1} MIL`, primary: active && !ownArmy, disabled: !active, title: active ? '' : T('action.notYourTurn') });
        }
        if (infRow && active) {
            const cubes = v.diplo?.cubes;
            const cubesTip = cubes && cubes.max ? `${cubes.free}/${cubes.max} ${T('info.cubesLeft', null, 'куб. в запасе')}` : '';
            actions.push({ act: 'influence', area, icon: 'cube', label: T('info.influenceOne', null, 'Добавить влияние в провинции'), cost: '1 DIP', title: cubesTip });
        }
        if (hasForeign && active) actions.push({ act: 'fabricate', area, icon: 'scroll', label: T('info.fabricate', null, 'Заявить претензию'), cost: `${econ.fabricateDip ?? 2} DIP` });
        if (dissent && ownsAny && v.religion?.canConvert && active) actions.push({ act: 'convert', area, icon: 'cross', label: T('info.convert', null, 'Обратить область'), cost: `${v.religion.steps?.convert?.power ?? ''} ADM · ${v.religion.steps?.convert?.ducats ?? ''} дук.` });
        if (!printedArea?.territory || provRows.length) {
            const mat = v.mats?.[String(this.playerSeat)];
            const hasCore = (mat?.cores || []).some(c => String(c).toUpperCase() === String(area).toUpperCase());
            const coreCost = Math.max(1, (mat?.cores || []).length);
            const coreReason = !active ? T('action.notYourTurn', null, 'Доступно только в ваш ход в фазе действий')
                : hasCore ? T('info.coreAlready', null, 'Здесь уже стоит ваш жетон')
                    : !ownsAll ? T('info.coreNeedAll', null, 'Нужны все провинции области')
                        : (mat?.monarch?.adm || 0) < coreCost ? T('info.coreNeedAdm', { cost: coreCost }, `Нужно ${coreCost} УПР`) : '';
            actions.push({ act: 'core', area, icon: 'seal', cost: `${coreCost} ADM`,
                label: T('info.coreArea', null, 'Сделать щитовой'), disabled: !!coreReason,
                title: coreReason || T('info.coreAreaTip', { cost: coreCost }, `Владейте всеми провинциями области. Стоимость: ${coreCost} УПР — растёт с каждым следующим жетоном.`) });
        }
        if (isDistant && active) {
            // rules/05: the die comes first; only then does a Territory light up.
            const roll = this.view?.explore;
            if (!roll) actions.push({ act: 'exploreRoll', area, icon: 'compass', label: T('info.exploreRoll', null, 'Исследовать: бросок кубика'), cost: `${econ.exploreDip ?? 0}D/${econ.exploreMil ?? 0}M` });
            else if ((roll.options || []).some(o => String(o).toUpperCase() === String(area).toUpperCase()))
                actions.push({ act: 'explore', area, icon: 'compass', primary: true,
                    label: T('info.exploreOpen', null, 'Открыть территорию') + ' · ' + roll.number + (roll.hazard ? ' ☠' : '') });
            const settle = this.view?.colonizeAreas;
            if (!settle || settle.some(o => String(o).toUpperCase() === String(area).toUpperCase())) actions.push({ act: 'colonize', area, icon: 'castle', label: T('info.colonize', null, 'Колонизовать'), cost: `${econ.colonizeCost ?? 4} ADM` });
        }
        if (province && owner && owner !== myId) {
            if (!atWarWithOwner && active && (isNpr || Object.values(v.mats || {}).some(m => m && m.id === owner))) {
                actions.push({ confirmWar: owner, warName: P.realm(owner), npr: isNpr, icon: 'swords', label: T('info.declareWar', null, 'Объявить войну'), cost: `${v.diplo?.warPower ?? 1} MIL`, danger: true });
            }
            // Monetary and territorial deals require a second player Realm.
            if (!isNpr && Object.values(v.mats || {}).some(m => m && m.id === owner && !m.bot))
                actions.push({ act: 'openDiplo', icon: 'quill', label: T('info.openDiplo', null, 'Дипломатия') });
        }
        return actions;
    },

    _showArea(area, open = true) {
        this.selectedRealm = null;
        const rows = this.view?.sieges?.provinces || [];
        const cities = this.map.provinces.filter(p => p.area === area).map(p => {
            const row = rows.find(r => r.name === p.name);
            return { ...p, owner: row ? EUPresentation.provinceRealm(row) : this.view?.phase === 'play' ? null : p.owner,
                size: row ? (row.size === 'large' ? 'large' : 'small') : (p.size ? 'large' : 'small') };
        });
        const armies = (this.view?.sieges?.armies || []).filter(a => String(a.where).toLowerCase() === area.toLowerCase());
        const printed = this.map.areaByName && this.map.areaByName[area];
        const colony = printed?.territory && rows.find(r => r.name === area);
        if (this.hud.showArea) this.hud.showArea(area, cities, armies, { open,
            faith: EUPresentation.areaFaith(area, this.view, printed?.religion), hre: printed?.hre, gold: !!(printed?.territory && printed?.gold),
            hreLeft: EUPresentation.leftHre(area, this.view), offLimits: (this.view?.scenarioLobby?.offLimitsAreas || []).includes(area),
            territoryRealm: colony ? EUPresentation.provinceRealm(colony) : null, colonySize: colony?.size,
            actions: this._areaActions(area, null, null), badges: this._areaBadges(area) });
    },

    _showProvince(name, open = true) {
        this.selectedRealm = null;
        const province = this.map.provinceByName[name];
        if (!province) return;
        const row = this.view && this.view.sieges && this.view.sieges.provinces.find(p => p.name === name);
        const owner = row ? EUPresentation.provinceRealm(row) : this.view?.phase === 'play' ? null : province.owner;
        const ownerCities = owner && this.view?.sieges?.provinces ? this.view.sieges.provinces.filter(p => EUPresentation.provinceRealm(p) === owner).length : 0;
        const st = EUPresentation.cityStatus ? EUPresentation.cityStatus(this.view, name, owner, row) : {};
        // The live size wins: action cards develop towns and events shrink them,
        // so the panel must read the table, not the printed atlas.
        const isLarge = row ? row.size === 'large' : !!province.size;
        const portG = typeof EUGeography !== 'undefined' && EUGeography.port ? EUGeography.port(province.name, this.map.year) : null;
        const hasPort = !!(portG || province.port);
        const closedSeas = new Set(this.view?.scenarioLobby?.offLimitsSeas || []);
        const seaText = (portG && portG.seas || []).map((z, i) => {
            const label = EUPresentation.sea ? EUPresentation.sea(z) : z;
            return closedSeas.has(String(z).toUpperCase()) ? label + ' (вне игры)' : label;
        }).join(', ');
        const rows = [
            ['Владелец', owner ? EUPresentation.realm(owner) + (ownerCities > 1 ? ` (${ownerCities} гор.)` : '') : 'нейтральная'],
            ['Область', province.area ? EUPresentation.area(province.area) : '—'],
            ['Размер', isLarge ? 'Большая' : 'Малая'],
            ['Религия области', EUPresentation.religion(EUPresentation.areaFaith(province.area, this.view, province.religion)).label,
                typeof EUGlossary !== 'undefined' && EUGlossary.faithTerm ? EUGlossary.faithTerm(EUPresentation.areaFaith(province.area, this.view, province.religion)) : null],
        ];
        // A port speaks only when there is one: no «нет» line, just the seas
        // the city exits to.
        if (hasPort && seaText) rows.push(['Порт', 'Выход в: ' + seaText]);
        // Only a capital says so; other cities carry no capital line at all.
        if (row ? row.capital : province.capital) rows.push(['Столица', 'Является столицей']);
        if (province.gold) rows.push([this._T('info.goldProvince', null, 'Золотая провинция'), this._T('info.goldPresent', null, 'Есть'), 'goldProvince']);
        const nprManpower = Math.max(0, Number(this.view?.nprManpower?.[province.name]) || 0);
        if (nprManpower) rows.push([this._T('info.nprManpowerToken', null, 'Жетон военной мощи малой державы'), '+' + nprManpower, 'nprManpowerToken']);
        if (st.overlord) rows[0] = [this._T('info.overlord', null, 'Сюзерен'), EUPresentation.realm(st.overlord)];
        if (st.overlord && owner) rows.push([this._T('info.vassal', null, 'Вассал'), EUPresentation.realm(owner)]);
        if (st.allies && st.allies.length) rows.push([this._T('info.allies', null, 'Союзник'), st.allies.map(a => EUPresentation.realm(a)).join(', ')]);
        const ownerMat = Object.values(this.view?.mats || {}).find(m => m?.id === owner);
        const marriedTo = (ownerMat?.marriages || []).map(m => typeof m === 'object' ? m.realm : m).filter(Boolean);
        if (marriedTo.length) rows.push([this._T('info.marriage', null, 'Династический брак'), marriedTo.map(id => EUPresentation.realm(id)).join(', ')]);
        const armies = this.view && this.view.sieges && this.view.sieges.armies.filter(a =>
            String(a.where).toLocaleLowerCase('ru') === String(province.area).toLocaleLowerCase('ru')) || [];
        const tags = [];
        if ((this.view?.scenarioLobby?.offLimitsAreas || []).includes(province.area)) tags.push('Вне игры по выбранному сценарию');
        if (EUPresentation.leftHre(province.area, this.view)) tags.push('Жетон «Вне СРИ»');
        else if (province.hre) tags.push('Земли Священной Римской империи');
        if (st.occupiedBy) tags.push('Оккупация: ' + EUPresentation.realm(st.occupiedBy));
        if (st.rebel) tags.push(this._T('info.rebel', null, 'Мятежники'));
        else if (st.unrest) tags.push({label:this._T('info.unrest', null, 'Беспорядки'), term:'unrest'});
        const warRealm = st.overlord || owner;
        const atWar = warRealm && warRealm !== this.player && ((this.view?.diplo?.wars || []).some(w => !w.ended && (w.attacker === warRealm || w.defender === warRealm) && (w.attacker === this.player || w.defender === this.player))
            || (this.view?.npr?.enemies || []).some(e => e.id === warRealm));
        if (atWar) tags.push(this._T('info.atWar', null, 'Вы в состоянии войны с этой державой'));
        for (const army of armies) tags.push((army.mine ? 'Ваше войско' : EUPresentation.realm(army.realm)) + ' · сила ' + army.strength);
        const defenceHtml = this._cityDefence(province.area, warRealm, st, atWar, armies);
        const relText = EUI18n.lang === 'en'
            ? '<p><b>Suzerain:</b> a realm that governs this vassal realm; the vassal remains a distinct realm.</p><p><b>Royal marriage:</b> a dynastic diplomatic tie. It is not an alliance and does not make either realm the other’s subject.</p>'
            : '<p><b>Сюзерен:</b> держава, которой подчинён вассал; вассал остаётся отдельной державой.</p><p><b>Брак:</b> династическая дипломатическая связь. Это не союз и не подчинение одной державы другой.</p>';
        this.hud.showInfo(province.name, rows, tags, {
            owner, area: province.area, open,
            extraHtml: defenceHtml + (st.overlord || marriedTo.length ? `<section class="province-relations">${relText}</section>` : ''),
            actions: this._areaActions(province.area, province, row),
            badges: this._areaBadges(province.area),
        });
    },

    // A march preview is a battle side. A realm's local capacity is only its own
    // contribution. Do not fill a missing forecast with guesses about enemies.
    _cityDefence(area, realm, status, atWar, armies) {
        const view = this.view, P = EUPresentation;
        if (view?.phase !== 'play') return '';
        const T = (k, args) => this._T('defence.' + k, args), esc = P.esc;
        const panel = (title, lines, details = '') => `<section class="city-defence"><b>${esc(title)}</b>${lines.map(line => `<p>${esc(line)}</p>`).join('')}${details}</section>`;
        const routes = (view.movement || []).filter(m => m.to === area && (!this.selectedArmy || m.from === this.selectedArmy.area));
        if (routes.length === 1 && routes[0].opposition?.forces?.length) {
            const {from, opposition} = routes[0];
            return panel(T('march', {area:P.area(from)}), opposition.forces.map(f =>
                `${P.realm(f.realm)} · ${T(f.npr ? 'infantry' : 'units', {n:f.units})}`));
        }
        const local = view.npr?.localDefence?.[realm]?.find(f => f.area === area);
        if (local && realm !== this.player && !status.occupiedBy) {
            const sources = (local.contributions || []).map(p => `${p.name.startsWith('off-map:') ? T('offMap') : P.city(p.name)}: ${p.value}`);
            const details = sources.length ? `<details><summary>${esc(T('calculation'))}</summary><p>${esc(sources.join(' · '))}</p>${local.ally ? `<p>${esc(T('half'))}</p>` : ''}</details>` : '';
            return panel(T(atWar ? 'inBattle' : 'ifWar', {realm:P.realm(realm)}), [T('infantry', {n:local.units})], details);
        }
        const target = status.occupiedBy || realm;
        if (!target || target === this.player) return '';
        const stationed = armies.filter(a => a.realm === target && a.strength > 0);
        if (stationed.length) return panel(T('stationed', {realm:P.realm(target)}), stationed.map(a =>
            Object.entries(a.units || {}).filter(([,n]) => n > 0).map(([kind,n]) => `${this._T('recruit.' + kind)}: ${n}`).join(' · ')));
        return panel(T('defenders'), [T('unknown')]);
    },

    action(action) {
        if (!this.view) return this.hud.toast(this._T('reason.offline', null, 'Нет соединения с сервером'));
        const active = this._canInteract();
        if (action === 'center') return this._center();
        if (action === 'bot') return this.client.send({ t: 'botTurnAll' });
        if (action === 'draw') return this.client.send({ t: 'drawCards' });
        if (action === 'collect') {
            const power = this._liveView?.income?.power;
            if (power?.bonus) return this.hud.openIncomePowerChoice?.(power);
            return this.client.send({ t: 'collect' });
        }
        if (action === 'phase' && this.view.phase === 'over') return this.hud.openFinal?.(this.view);
        if (action === 'phase') return this.client.send({ t: this.view.turn?.phase === 'peace' ? this.view.peace?.phaseCommand || 'peaceStep' : 'nextPhase' });
        if (action === 'finishArmyMoves') return this._order({t:'finishArmyMoves'});
        if (action === 'pass') return this._order({ t: 'pass' });
        if (action === 'explore') {
            // A rolled die waits for its Territory; an unrolled one rolls now.
            if ((this.view.explore || {}).number) return this._startAreaPick('explore');
            return this._order({ t: 'explore' });
        }
        if (action === 'suppressUnrest') return this.hud.openSuppression(this.view);
        if (action === 'colonize') return this._startAreaPick('colonize');
        if (action === 'catalog') {
            if (this.hud.openCatalog) {
                const ownArmies = (this.view.sieges?.armies || []).filter(a => a.mine);
                const ownNavies = this._myNavies();
                this.hud.openCatalog(this.view, { canMove: !!active && ownArmies.length > 0, canNaval: !!active && ownNavies.length > 0 && (this.view.naval || []).length > 0 });
            }
            return;
        }
        if (action === 'trade') {
            if (this.view.trade?.pending?.length) { this.hud.focusTradeTable?.(); return; }
            if (this.view.trade?.canStart) { this._order({ t: 'trade' }); return; }
            return this.hud.toast(this._T('action.noTrade', null, 'Торговля сейчас недоступна'));
        }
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
            if (area) {
                const besieged = (this.view?.sieges?.armies || []).find(a => a.mine && a.where === area);
                if (besieged && this.hud.openSiege) { this.hud.openSiege(this.view, { where: area }); return; }
                return this._order({ t: 'siege', where: area });
            }
            return this._startAreaPick('siege');
        }
        if (action === 'naval') {
            if (!active) return this.hud.toast(this._T('action.notYourTurn', null, 'Поход флота доступен только в вашу фазу действий'));
            const turningOn = !this.navalMode;
            this._exitModes();
            if (!turningOn) {
                this._refreshGuide();
                if (this.hud._lastControls) this.hud.setControls(this.hud._lastControls);
                return;
            }
            this.navalMode = true;
            this.hud.setModeButton('naval', true);
            if (this.world.setTargetCursor) this.world.setTargetCursor('naval');
            const navies = this._myNavies();
            if (!this.selectedNavy && navies.length === 1) this.selectedNavy = navies[0];
            if (this.selectedNavy) {
                const targets = this._navalTargetsFor(this.selectedNavy.where);
                if (this.world.selectToken) this.world.selectToken(this.selectedNavy.where, 'navy');
                this._showNavalTargets(targets, this.selectedNavy.where, { preview: false });
                if (this.hud.setTargetState) this.hud.setTargetState('naval', [], targets.map(t => t.to));
                this._showNavy(this.selectedNavy, true);
                this.hud.toast(targets.length ? this._T('notice.selectSea', null, 'Выберите подсвеченное море или порт.') : this._T('notice.noSea', null, 'Нет доступного морского маршрута.'));
            } else {
                this.hud.toast(this._T('notice.navalOrder', null, 'Выберите свой флот. Затем выберите подсвеченное море или порт.'));
            }
            this._refreshGuide();
            return;
        }
        if (action === 'move') {
            if (!active) return this.hud.toast(this._T('action.notYourTurn', null, 'Марш доступен только в вашу фазу действий'));
            if (this.navalMode) this._exitModes();
            this.moveMode = !this.moveMode;
            this.hud.setModeButton('move', this.moveMode);
            if (!this.moveMode) {
                this._showMoveTargets([]);
                if (this.world.setTargetCursor) this.world.setTargetCursor(null);
                if (this.hud.setTargetState) this.hud.setTargetState(null);
                this._refreshGuide();
                if (this.hud._lastControls) this.hud.setControls(this.hud._lastControls);
                this.hud.toast(this._T('notice.marchOff', null, 'Марш отменён.'));
                return;
            }
            if (this.world.setTargetCursor) this.world.setTargetCursor('march');
            const armies = (this.view.sieges && this.view.sieges.armies || []).filter(a => a.mine);
            if (!this.selectedArmy && armies.length === 1) {
                const own = armies[0];
                const p = this.map.provinces.find(x => String(x.area).toLocaleLowerCase('ru') === String(own.where).toLocaleLowerCase('ru'));
                if (p) this.selectedArmy = { type: 'army', realm: this.player, area: own.where, province: p.name };
            }
            if (this.selectedArmy) {
                const names = this._moveTargetsFor(this.selectedArmy);
                if (this.world.selectToken) this.world.selectToken(this.selectedArmy.area, 'army');
                this._showMoveTargets(names, { preview: false });
                if (this.hud.setTargetState) this.hud.setTargetState('march', (this.view?.movement || []).filter(r => r.from === this.selectedArmy.area).map(r => r.to), [], this.selectedArmy.area);
                this.hud.toast(this._T('notice.selectAdjacent', null, 'Выберите подсвеченную соседнюю область.'));
            } else {
                this._showMoveTargets([]);
                if (this.hud.setTargetState) this.hud.setTargetState('march', []);
                this.hud.toast(this._T('notice.marchOrder', null, 'Выберите свою армию. Затем выберите подсвеченную область.'));
            }
            this._refreshGuide();
            return;
        }
        if (!active) return this.hud.toast(this._T('action.notYourTurn', null, 'Сейчас действие недоступно: ход не ваш'));
        if (action === 'build') {
            if (typeof this.hud.openRecruit === 'function') {
                const area = this.selectedArea || (this.selected && this.map.provinceByName[this.selected]?.area) || '';
                this.hud.openRecruit(this.view, { area, province: this.selected || '' });
                return;
            }
            const province = this.selected && this.map.provinceByName[this.selected];
            const row = province && (this.view.sieges && this.view.sieges.provinces || []).find(p => p.name === province.name);
            if (!province) return this.hud.toast(this._T('notice.recruitWhere', null, 'Для набора выберите свою провинцию.'));
            if (!row || row.owner !== this.player) return this.hud.toast(this._T('notice.ownedOnly', null, 'Набор возможен только в вашей провинции.'));
            this._order({ t: 'recruit', lines: [{ type: 'infantry', where: province.area, count: 1 }] });
            this.hud.toast(this._T('notice.recruitSent', null, 'Игра отправила запрос на набор 1 пехотного отряда.'));
        }
    },

    _focusRealm(id) {
        if (!id) return;
        const rows = (this.view && this.view.sieges && this.view.sieges.provinces) || [];
        const owned = new Set(rows.filter(p => EUPresentation.provinceRealm(p) === id).map(p => p.name));
        if (!owned.size && this.map) {
            for (const p of this.map.provinces) if (p.owner === id) owned.add(p.name);
        }
        const p = this.map && (this.map.provinces.find(x => owned.has(x.name) && x.capital)
            || this.map.provinces.find(x => owned.has(x.name)));
        if (p && this.world) this.world.focus(p.x, p.z, 3400);
        this._showRealm(id, true);
    },

    _showRealm(id, open = true, full = false) {
        const v = this.view, P = EUPresentation, T = (k, vars, fb) => this._T(k, vars, fb);
        if (!v || !id || !this.hud || typeof this.hud.showRealm !== 'function') return;
        this.selected = null; this.selectedArea = null; this.selectedArmy = null;
        this.selectedNavy = null; this.selectedTradeNode = null; this.selectedSea = null;
        this.selectedRealm = id;
        const ru = !P._isRu || P._isRu();
        const seatEntry = Object.entries(v.mats || {}).find(([, m]) => m && m.id === id);
        const seatKey = seatEntry ? seatEntry[0] : null;
        const mat = seatEntry ? seatEntry[1] : null;
        const seatObj = (v.seats || []).find(s => s && s.realm === id);
        const isPr = !!mat;
        const isMine = id === this.player;
        const rows = (v.sieges && v.sieges.provinces) || [];
        // PR Vassal tokens sit on the Overlord's mat, so the public siege row's
        // owner is the Overlord. Attribute those Provinces to the Vassal when its
        // Realm dossier is opened; NPR Vassals already have their own `npr` owner.
        const vassalTokens = new Map(Object.values(v.mats || {}).flatMap(overlord => (overlord.vassals || [])
            .filter(token => token && token.realm === id).map(token => [token.name, { ...token, overlord: overlord.id }])));
        const cities = rows.filter(r => P.provinceRealm(r) === id || vassalTokens.has(r.name)).map(r => {
            const mp = this.map && this.map.provinceByName && this.map.provinceByName[r.name];
            const vassal = vassalTokens.get(r.name);
            return { name: r.name, area: r.area || vassal?.area || (mp && mp.area) || '',
                capital: !!(r.capital || vassal?.capital || (isPr && mp && mp.capital)),
                tax: (mp && mp.tax) || (r.size === 'large' ? 2 : 1), occupiedBy: r.occupiedBy || vassal?.occupiedBy?.realm || null };
        }).sort((a, b) => (b.capital ? 1 : 0) - (a.capital ? 1 : 0) || a.name.localeCompare(b.name));
        const badges = [];
        if (isMine) badges.push({ icon: 'crown', label: T('roster.you', null, 'Вы'), tone: 'gold' });
        else if (mat && mat.bot) badges.push({ icon: 'bot', label: `${T('roster.bot', null, 'Бот')}${mat.botLevel ? ' · ' + mat.botLevel : ''}`, tone: 'teal' });
        if (mat && mat.emperor) badges.push({ icon: 'eagle', label: ru ? 'Император СРИ' : 'HRE Emperor', term: 'emperor', tone: 'gold' });
        if (v.curia?.controller === id) badges.push({ icon: 'cross', label: v.curia.sejm ? (ru ? 'Контроль сейма' : 'Sejm Controller') : (ru ? 'Контроль курии' : 'Papal Controller'), term: v.curia.sejm ? '' : 'cardinal', tone: 'gold' });
        if (mat && mat.hasPassed) badges.push({ label: T('roster.pass', null, 'Пас') });
        const overlord = !isPr && P.overlordOf ? P.overlordOf(v, id) : null;
        const warTarget = overlord || id;
        const warTargetIsPr = Object.values(v.mats || {}).some(other => other && other.id === warTarget);
        const atWarWithMe = !isMine && (
            ((v.diplo && v.diplo.wars) || []).some(w => w && !w.ended && ((w.attacker === this.player && w.defender === warTarget) || (w.defender === this.player && w.attacker === warTarget)))
            || ((v.npr && v.npr.enemies) || []).some(e => e && e.id === warTarget));
        if (atWarWithMe) badges.push({ icon: 'swords', label: T('info.atWar', null, 'Война с вами'), tone: 'danger' });
        const active = this._isActive();
        const actions = [];
        if (!isMine && warTarget !== this.player && !atWarWithMe && active) {
            actions.push({ confirmWar: warTarget, warName: P.realm(warTarget), npr: !warTargetIsPr, icon: 'swords', label: T('info.declareWar', null, 'Объявить войну'), cost: `${v.diplo?.warPower ?? 1} MIL`, danger: true });
        }
        if (isPr && mat) {
            let deployedUnits = 0;
            const armies = (mat.armies || []).map(a => {
                const units = a.units || [];
                const total = units.reduce((n, u) => n + (Number(u.count) || 0), 0);
                deployedUnits += total;
                const isSea = units.length > 0 && units.every(u => ['lightShip', 'heavyShip', 'galley'].includes(u.type));
                const where = String(a.where || '');
                const isPort = isSea && /^port:/i.test(where);
                const label = isPort ? P.city(where.slice(5)) : isSea ? this._seaLabel(where) : P.area(where);
                const summary = units.filter(u => Number(u.count) > 0).map(u => `${P.entity(u.type)} ×${u.count}`).join(', ') || `${total}`;
                return { where: isPort ? where.slice(5) : where, isPort, isSea: isSea && !isPort, label, summary, total };
            }).filter(a => a.total > 0);
            const wars = ((v.diplo && v.diplo.wars) || []).filter(w => w && !w.ended && (w.attacker === id || w.defender === id)).map(w => w.attacker === id ? w.defender : w.attacker);
            const allies = P.alliesOf ? P.alliesOf(v, id) : [];
            const marriages = (mat.marriages || []).map(m => m && typeof m === 'object' ? m.realm : m).filter(Boolean);
            const allIdeas = typeof EU_DATA !== 'undefined' && EU_DATA.ideas
                ? [...(EU_DATA.ideas.ideas || []), ...(EU_DATA.ideas.ddIdeas || []), ...(EU_DATA.ideas.governmentForms || [])] : [];
            const ideas = (mat.ideas || []).map(iid => allIdeas.find(x => x.id === iid) || iid);
            const allMissions = typeof EU_DATA !== 'undefined' && EU_DATA.ideas && Array.isArray(EU_DATA.ideas.missions) ? EU_DATA.ideas.missions : [];
            const missionTitles = Object.fromEntries(allMissions.map(m => [m.id, m.title]));
            const milestones = (v.milestones && Array.isArray(v.milestones.list || v.milestones) ? (v.milestones.list || v.milestones) : [])
                .filter(ms => ms && (ms.owner === id || (Array.isArray(ms.claimedBy) && ms.claimedBy.includes(id)) || (Array.isArray(ms.owners) && ms.owners.includes(id))));
            const handCount = v.hands && seatKey != null ? v.hands[seatKey] : null;
            const cubes = v.diplo && v.diplo.cubesBySeat && seatKey != null ? v.diplo.cubesBySeat[seatKey] : null;
            this.hud.showRealm({
                id, isPr: true, isMine, mat, cities, badges, actions,
                subtitle: seatObj && !isMine && !mat.bot ? seatObj.name : '',
                deployedUnits, armies, wars, allies, marriages, ideas,
                missionsDone: mat.missionsDone || [], missionCount: mat.missionCount ?? 0,
                missionTitles, milestones, handCount, cubes,
            }, open, full);
        } else {
            const allies = (P.alliesOf ? P.alliesOf(v, id) : []).filter(a => a !== overlord);
            const cap = cities.find(c => c.capital) || cities[0];
            const printed = cap && this.map && this.map.provinceByName && this.map.provinceByName[cap.name];
            const religion = cap ? P.areaFaith(cap.area, v, printed && printed.religion) : 'unknown';
            const totalTax = cities.reduce((s, c) => s + (c.tax || 0), 0);
            const unrestList = v.nprUnrest && v.nprUnrest[id];
            const unrestCount = (Array.isArray(unrestList) ? unrestList.length : 0)
                + [...vassalTokens.values()].filter(token => token.unrest).length;
            const mpRaw = v.nprManpower && v.nprManpower[id];
            const manpower = typeof mpRaw === 'number' ? mpRaw : 0;
            this.hud.showRealm({
                id, isPr: false, isVassal: !!overlord && warTargetIsPr, isMine: false, cities, badges, actions,
                overlord, allies, religion, totalTax, unrestCount, manpower, capitalArea: this.map?.realms?.[id]?.capitalArea,
            }, open, full);
        }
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
