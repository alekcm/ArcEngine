// FSUI.js — the interface of Forbidden Stars.
//
// Every element of the interface is a record in UILayout.js (the editor's UI
// tab); the code here only fills them with data and reacts to the clicks.
// The dynamic lists (the buttons of the current action, the rows of the lobby)
// are copies of the template records 'fsBtn' and 'fsRow'.

// Copy text to the clipboard. navigator.clipboard only exists in a secure
// context (HTTPS / localhost); a game on a LAN is plain HTTP, so a hidden
// textarea and execCommand are used there. Resolves to whether the copy worked.
function fsCopyText(text) {
    if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
        return navigator.clipboard.writeText(text).then(() => true, () => fsCopyTextFallback(text));
    }
    return Promise.resolve(fsCopyTextFallback(text));
}

function fsCopyTextFallback(text) {
    try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.top = '0';
        ta.style.left = '0';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        let ok = false;
        try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
        ta.remove();
        return ok;
    } catch (e) { return false; }
}

/** @satisfies {Record<string, any>} */
const FSUI = {
    added: [],          // the ids of the runtime copies
    modernRoot: null,
    modernActions: [],
    currentLobby: null,
    helpOpen: false,
    factionSeat: null,      // the seat of the open faction dossier, or null
    lobbyFactionId: null,   // in the lobby the dossier is addressed by faction id
    drawerMounted: false,   // the slide-in animation plays once per opening
    /** @type {string} the open dossier tab: 'faction' | 'deck' | 'events' */
    drawerTab: 'faction',
    drawerHandIndex: 0,     // the page of the «Рука событий» book in the dossier
    /** @type {any} the last rendered state, so UI-side clicks can re-render */
    renderState: null,
    /** @type {any} the panel context of the last render */
    renderCtx: null,
    playersPanelPosition: null,
    playersPanelPositionLoaded: false,
    playersPanelDrag: null,
    playersPanelDragHandlers: null,

    // The full-screen game shell is deliberately separate from ArcEngine's sample HUD.
    mount() {
        if (this.modernRoot) return this.modernRoot;
        const root = document.createElement('div');
        // Tiny DOM stubs used by the headless runs skip the visual shell.
        if (!root.classList || typeof root.replaceChildren !== 'function') return null;
        if (UI.root) UI.root.style.visibility = 'hidden';
        this.modernRoot = root;
        root.className = 'fs-shell' + (window.innerWidth < 850 || IS_MOBILE ? ' is-mobile' : '');
        document.body.appendChild(root);
        // Keep the pressed button alive until the browser dispatches its click.
        // A remote state can arrive between pointerdown and pointerup.
        root.addEventListener('pointerdown', e => {
            const target = /** @type {Element | null} */ (e.target);
            if (target && target.closest && target.closest('button')) this.pressedPointer = e.pointerId;
        });
        const release = e => {
            if (this.pressedPointer !== e.pointerId) return;
            this.pressedPointer = null;
            setTimeout(() => {
                const pending = this.deferredRender;
                this.deferredRender = null;
                if (pending) this.renderModern(pending.state, pending.ctx);
            }, 0);
        };
        window.addEventListener('pointerup', release);
        window.addEventListener('pointercancel', release);
        // The chips of the combat units (health and morale) are DOM elements:
        // created once, positioned every frame by the 3D pass.
        const chips = document.createElement('div');
        chips.className = 'fs-unit-chips';
        chips.id = 'fs-unit-chips';
        this.chipsEl = chips;
        root.appendChild(chips);
        // Both Alt keys show the unit chips and keep the existing card zoom.
        // Track each key separately so releasing one does not hide the chips
        // while the other is still held (AltRight may report AltGraph).
        const isAlt = e => e.key === 'Alt' || e.key === 'AltGraph' || e.code === 'AltLeft' || e.code === 'AltRight';
        const clearAlt = () => { this.altKeys.clear(); this.setAltZoom(false); };
        window.addEventListener('keydown', e => {
            if (isAlt(e)) { e.preventDefault(); this.altKeys.add(e.code || e.key); this.setAltZoom(true); return; }
            this.closeFactionDrawerOnEscape(e);
        });
        window.addEventListener('keyup', e => {
            if (isAlt(e)) { this.altKeys.delete(e.code || e.key); this.setAltZoom(this.altKeys.size > 0); }
        });
        window.addEventListener('blur', () => {
            clearAlt();
            if (this.pressedPointer != null) release({ pointerId: this.pressedPointer });
            this.finishPlayersPanelDrag();
        });
        document.addEventListener('visibilitychange', () => { if (document.hidden) clearAlt(); });
        window.addEventListener('resize', () => {
            if (this.modernRoot) {
                this.modernRoot.classList.toggle('is-mobile', window.innerWidth < 850 || IS_MOBILE);
                const rail = this.modernRoot.querySelector && this.modernRoot.querySelector('.fs-left-rail');
                if (rail && this.getPlayersPanelPosition()) this.applyPlayersPanelPosition(rail);
            }
        });
        return root;
    },

    el(tag, cls, text) {
        const node = document.createElement(tag);
        if (cls) node.className = cls;
        if (text != null) node.textContent = String(text);
        return node;
    },

    // Alt is held or not: show the chips and zoom the hovered card. The shell
    // keeps the class through a rebuild, and a new hand reads altZoom below.
    altZoom: false,
    altKeys: new Set(),
    setAltZoom(on) {
        if (this.altZoom === !!on) return;
        this.altZoom = !!on;
        const root = this.modernRoot;
        if (root && root.classList) root.classList.toggle('is-alt', this.altZoom);
        const bar = root && root.querySelector ? root.querySelector('.fs-battle-hand') : null;
        if (bar && bar.classList) bar.classList.toggle('is-alt', this.altZoom);
    },

    // An icon of the game: a shape drawn by FSIcons, never a character of a font.
    // A name that is not a shape stays a letter of the interface ('?' or a digit).
    // The CSS clip of a portrait's baked tier frame. Square needs no clip:
    // the PNG's masked corners are already transparent.
    portraitClip(frame) {
        const CLIPS = {
            circle: 'circle(48% at 50% 50%)',
            hexagon: 'polygon(50% 2%, 93% 26%, 93% 74%, 50% 98%, 7% 74%, 7% 26%)',
            cross: 'polygon(23% 2%, 77% 2%, 77% 23%, 98% 23%, 98% 77%, 77% 77%, 77% 98%, 23% 98%, 23% 77%, 2% 77%, 2% 23%, 23% 23%)',
            'tri-up': 'polygon(50% 2%, 98% 98%, 2% 98%)',
            'tri-down': 'polygon(50% 98%, 98% 2%, 2% 2%)',
            trap: 'polygon(2% 23%, 98% 23%, 82% 76%, 17% 76%)',
            pent: 'polygon(2% 23%, 98% 23%, 98% 54%, 50% 76%, 2% 54%)',
            rect: 'polygon(1% 27%, 99% 27%, 99% 73%, 1% 73%)',
        };
        return CLIPS[frame] || '';
    },

    iconEl(name, cls) {
        const node = this.el('span', 'fs-ico' + (cls ? ' ' + cls : ''));
        if (!name) return node;
        const known = typeof FSIcons !== 'undefined' && FSIcons.shape(name);
        if (known) {
            // A painted unit portrait sits on its own dark badge, like the
            // unit icons of strategy games; the glyph icons carry their own.
            const portrait = FSIcons.hasPortrait && FSIcons.hasPortrait(name);
            node.className = 'fs-ico fs-ico-svg' + (portrait ? ' fs-ico-portrait' : '') + (cls ? ' ' + cls : '');
            node.style.backgroundImage = FSIcons.url(name);
            if (portrait) {
                // A portrait is never cover-cropped by its tile: the class
                // cascade left background-size to whichever rule won in this
                // context (cover in the pick tiles, contain in the drawer),
                // and cover shaved the model's lower half off in tiles whose
                // box was not square. Contain, centred, always shows the
                // whole miniature inside its frame.
                node.style.backgroundSize = 'contain';
                node.style.backgroundPosition = '50% 50%';
                node.style.backgroundRepeat = 'no-repeat';
                // The portrait's baked tier frame rules the element: the
                // class rounds every portrait into a disc (tier 0's frame),
                // so a square/hexagon/cross/trap/pent portrait must un-round
                // itself and take its own clip instead.
                const frame = FSIcons.portraitShape ? FSIcons.portraitShape(name) : '';
                if (frame && frame !== 'circle') {
                    node.style.borderRadius = '0';
                    const clip = this.portraitClip(frame);
                    if (clip) node.style.clipPath = clip;
                }
            }
            node.setAttribute('data-icon', name);
            return node;
        }
        node.textContent = String(name);
        return node;
    },

    // A unit action carries the catalogue identity, rather than a generic
    // ground/ship mark. Resolve it here so the rules and the headless panel
    // tests do not need a DOM or a canvas icon implementation.
    actionIcon(action) {
        const ref = action && action.unit;
        if (ref && ref.faction && ref.unit && typeof FSIcons !== 'undefined' && FSIcons.unitIcon) {
            return FSIcons.unitIcon(ref.faction, ref.unit, ref.def || null);
        }
        return action && action.icon;
    },

    unitIcon(factionId, unitId, def) {
        if (typeof FSIcons === 'undefined' || !FSIcons.unitIcon) {
            return def && def.type === 'ship' ? 'mark.ship' : 'mark.ground';
        }
        return FSIcons.unitIcon(factionId, unitId, def);
    },

    // Redraw the open dossier without leaving lobby mode. In a game this is the
    // same update as before; in the lobby there is deliberately no game state
    // to replace the room snapshot with.
    refreshDrawer() {
        if (this.currentLobby) this.renderModern(null, {});
        else if (this.renderState) this.update(this.renderState, this.renderCtx);
    },

    closeFactionDrawer() {
        this.factionSeat = null;
        this.lobbyFactionId = null;
        this.drawerMounted = false;
        this.refreshDrawer();
    },

    // Escape belongs to the open drawer, not to the board underneath it. The
    // game also listens for Escape to undo a march or cancel a choice, so mark
    // the event as handled before closing the drawer. The game checks
    // defaultPrevented: either listener may run first.
    closeFactionDrawerOnEscape(e) {
        if (!e || (e.key !== 'Escape' && e.code !== 'Escape')) return false;
        if (this.factionSeat == null && !this.lobbyFactionId) return false;
        if (e.preventDefault) e.preventDefault();
        if (e.stopImmediatePropagation) e.stopImmediatePropagation();
        else if (e.stopPropagation) e.stopPropagation();
        this.closeFactionDrawer();
        return true;
    },

    // Adapt a lobby faction to the small state-shaped input of the dossier.
    // It contains public catalogue data only: no hand, deck order or private
    // player state is invented for a room that has not started yet.
    lobbyFactionState(factionId, player) {
        const faction = FS_CATALOG.faction(factionId);
        if (!faction) return null;
        // Only identity and public catalogue data belong to a room. In
        // particular, do not turn a lobby record into a player with an empty
        // supply, a hand, or a deck that the server has not dealt yet.
        const p = Object.assign({
            seat: 0,
            name: faction.name,
            faction: faction.id,
            color: faction.color,
        }, player || {});
        p.seat = 0;
        p.faction = faction.id;
        return {
            phase: 'lobby', turn: null, seat: null, lobbyFaction: true,
            players: [p], units: [], structures: [], systems: [],
            order: null, combat: null, event: null,
        };
    },

    // A tactic resolves immediately; a scheme is kept in the player's hand.
    // Use distinct, existing marks so their destinations are recognizable.
    eventCardIcon(type) {
        return type === 'scheme' ? 'ui.card' : 'order.event';
    },

    // The storm icon of an event card, as printed: a diagonal pair shares one
    // S-curve (not two straight arrows), «any» is the eight heads at once.
    stormIcons(storm) {
        const dirs = (storm || []).map(d => String(d));
        if (dirs.length === 1 && dirs[0] === 'any') return [{ icon: 'ui.storm-any', label: 'любая' }];
        if (dirs.length === 2 && dirs[0].length === 2 && dirs[1].length === 2) {
            const key = dirs.slice().sort().join('-').toLowerCase();
            return [{ icon: 'ui.storm-' + key, label: dirs.join('/') }];
        }
        return dirs.map(d => ({ icon: 'ui.storm-' + d.toLowerCase(), label: d }));
    },

    // The text of a card, with its real italics, its real bold and its cubes drawn as
    // cubes: no asterisks, no underscores and no words for a symbol.
    richText(text, cls) {
        const box = this.el('div', 'fs-rich' + (cls ? ' ' + cls : ''));
        if (typeof FSIcons === 'undefined') { box.textContent = String(text || ''); return box; }
        const blocks = FSIcons.runs(text || '');
        blocks.forEach((block, i) => {
            if (i) box.append(this.el('br'));
            for (const run of block) {
                if (run.t === 'icon') { box.append(this.iconEl(FSIcons.fromCardWord(run.name) || 'cube.any', 'fs-rich-ico')); continue; }
                const cls = [run.bold ? 'fs-rich-bold' : '', run.italic ? 'fs-rich-italic' : ''].filter(Boolean).join(' ');
                const span = this.el('span', cls);
                span.textContent = run.v;
                box.append(span);
            }
        });
        return box;
    },

    // The two-panel print of a combat card: the general ability on parchment,
    // the unit-gated one below it, separated by one solid line.
    // Cards without a unit gate get no divider.
    appendCardZones(box, general, unit) {
        const gen = String(general || '').trim();
        const un = String(unit || '').trim();
        if (gen) box.append(this.cardZone(gen, 'is-general', !un));
        if (gen && un) box.append(this.cardDivider());
        if (un) box.append(this.cardZone(un, 'is-unit', !gen));
    },
    cardZone(text, cls, only) {
        const zone = this.el('div', 'fs-card-zone ' + cls + (only ? ' is-only' : ''));
        zone.append(this.richText(text, 'fs-card-zone-text'));
        return zone;
    },
    cardDivider() {
        return this.el('div', 'fs-card-divider');
    },

    // The board furniture the player may put away: the participants
    // and the window with the order tokens of the hand.
    panelState() {
        if (!this.panels) this.panels = { players: true, orders: false, topbar: true, battlePanel: 'third' };
        return this.panels;
    },

    // The roster can be moved out of the way. Its absolute position survives
    // the frequent full UI rebuilds and is kept locally for the next visit.
    getPlayersPanelPosition() {
        if (!this.playersPanelPositionLoaded) {
            this.playersPanelPositionLoaded = true;
            try {
                const storage = typeof window !== 'undefined' ? window.localStorage : null;
                const raw = storage && storage.getItem('forbidden-stars:participants-panel-position');
                const saved = raw ? JSON.parse(raw) : null;
                if (saved && Number.isFinite(Number(saved.x)) && Number.isFinite(Number(saved.y))) {
                    this.playersPanelPosition = { x: Number(saved.x), y: Number(saved.y) };
                }
            } catch (e) { /* local storage can be disabled in a private window */ }
        }
        return this.playersPanelPosition;
    },
    clampPlayersPanelPosition(position, rect) {
        const viewportWidth = Number((typeof window !== 'undefined' && window.innerWidth)
            || (typeof document !== 'undefined' && document.documentElement && document.documentElement.clientWidth) || 0);
        const viewportHeight = Number((typeof window !== 'undefined' && window.innerHeight)
            || (typeof document !== 'undefined' && document.documentElement && document.documentElement.clientHeight) || 0);
        const width = Math.max(0, Number(rect && rect.width) || 0);
        const height = Math.max(0, Number(rect && rect.height) || 0);
        const x = Number(position && position.x);
        const y = Number(position && position.y);
        return {
            x: Math.max(0, Math.min(Math.max(0, viewportWidth - width), Number.isFinite(x) ? x : 0)),
            y: Math.max(0, Math.min(Math.max(0, viewportHeight - height), Number.isFinite(y) ? y : 0)),
        };
    },
    setPlayersPanelPosition(rail, position, rect) {
        if (!rail || !rail.style) return null;
        const box = rect || (rail.getBoundingClientRect ? rail.getBoundingClientRect() : null);
        const next = this.clampPlayersPanelPosition(position, box);
        this.playersPanelPosition = next;
        rail.style.left = next.x + 'px';
        rail.style.top = next.y + 'px';
        rail.style.right = 'auto';
        rail.style.bottom = 'auto';
        return next;
    },
    applyPlayersPanelPosition(rail) {
        const position = this.getPlayersPanelPosition();
        if (!position || !rail) return;
        this.setPlayersPanelPosition(rail, position);
    },
    savePlayersPanelPosition() {
        if (!this.playersPanelPosition) return;
        try {
            const storage = typeof window !== 'undefined' ? window.localStorage : null;
            if (storage) storage.setItem('forbidden-stars:participants-panel-position', JSON.stringify(this.playersPanelPosition));
        } catch (e) { /* positioning still works for this session without storage */ }
    },
    startPlayersPanelDrag(event, rail, handle) {
        if (!event || !rail || this.playersPanelDrag
            || (event.button != null && event.button !== 0) || event.isPrimary === false) return;
        const target = event.target;
        if (target && target.closest && target.closest('button,a,input,select,textarea')) return;
        const rect = rail.getBoundingClientRect ? rail.getBoundingClientRect() : { left: 0, top: 0, width: 0, height: 0 };
        const startX = Number(event.clientX) || 0;
        const startY = Number(event.clientY) || 0;
        const drag = {
            rail, handle, pointerId: event.pointerId,
            startX, startY, left: Number(rect.left) || 0, top: Number(rect.top) || 0,
            width: Number(rect.width) || 0, height: Number(rect.height) || 0, moved: false,
        };
        this.playersPanelDrag = drag;
        if (typeof event.preventDefault === 'function') event.preventDefault();
        if (rail.classList) rail.classList.add('is-dragging');
        try { if (handle && handle.setPointerCapture && event.pointerId != null) handle.setPointerCapture(event.pointerId); } catch (e) { /* capture is optional */ }
        const move = e => {
            if (this.playersPanelDrag !== drag || (drag.pointerId != null && e.pointerId !== drag.pointerId)) return;
            const dx = (Number(e.clientX) || 0) - drag.startX;
            const dy = (Number(e.clientY) || 0) - drag.startY;
            if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true;
            if (!drag.moved) return;
            this.setPlayersPanelPosition(rail, { x: drag.left + dx, y: drag.top + dy }, drag);
        };
        const finish = e => this.finishPlayersPanelDrag(e);
        this.playersPanelDragHandlers = { move, finish };
        window.addEventListener('pointermove', move);
        window.addEventListener('pointerup', finish);
        window.addEventListener('pointercancel', finish);
    },
    finishPlayersPanelDrag(event) {
        const drag = this.playersPanelDrag;
        if (!drag || (event && drag.pointerId != null && event.pointerId != null && event.pointerId !== drag.pointerId)) return;
        const handlers = this.playersPanelDragHandlers;
        if (handlers) {
            window.removeEventListener('pointermove', handlers.move);
            window.removeEventListener('pointerup', handlers.finish);
            window.removeEventListener('pointercancel', handlers.finish);
        }
        try { if (drag.handle && drag.handle.releasePointerCapture && drag.pointerId != null) drag.handle.releasePointerCapture(drag.pointerId); } catch (e) { /* capture is optional */ }
        if (drag.rail && drag.rail.classList) drag.rail.classList.remove('is-dragging');
        this.playersPanelDrag = null;
        this.playersPanelDragHandlers = null;
        if (drag.moved) {
            this.setPlayersPanelPosition(drag.rail, this.playersPanelPosition || { x: drag.left, y: drag.top });
            this.savePlayersPanelPosition();
        }
        const pending = this.deferredRender;
        this.deferredRender = null;
        if (pending) setTimeout(() => this.renderModern(pending.state, pending.ctx), 0);
    },

    // The window of the order tokens: what is still in the hand, what lies on the
    // board and where. A list, not a corner of the right column.
    renderOrdersPop(state) {
        const pop = this.el('section', 'fs-orders-pop');
        const head = this.el('div', 'fs-orders-head');
        const who = Seat.of(state).player;
        head.append(this.el('span', 'fs-eyebrow', 'Жетоны приказов · ' + (who ? who.name : '')));
        const close = this.el('button', 'fs-pop-close');
        close.type = 'button';
        close.title = 'Закрыть';
        close.append(this.iconEl('ui.close'));
        close.addEventListener('click', () => { this.panelState().orders = false; this.update(state, this.lastCtx); });
        head.append(close);
        pop.append(head);
        const me = Seat.of(state).me;
        const p = state.players[me] || {};
        const kinds = Object.keys(FS_RULES_CONFIG.ORDER_NAMES)
            .map(order => [order, this.orderLabel(order)]);
        const rows = [];
        for (const sys of state.systems || []) {
            for (const tok of sys.tokens || []) {
                const owner = (state.players || []).find(player => player.seat === tok.seat) || {};
                const mine = tok.seat === me;
                // A face-down order belongs to its owner and may be known to him,
                // but another player must never learn its type from this panel.
                const known = !!tok.order && (!!tok.faceUp || mine);
                rows.push({
                    tile: sys.tile || sys.id,
                    seat: tok.seat,
                    player: owner.name || ('Игрок ' + (Number(tok.seat) + 1)),
                    color: owner.color || this.factionColor(owner.faction),
                    order: known ? tok.order : null,
                    faceUp: !!tok.faceUp,
                    mine,
                });
            }
        }
        // The hand of the player: one icon per order kind and the number of the
        // tokens that are still there. Two of every kind, never four of one.
        const per = typeof FS_RULES === 'undefined' ? 2 : FS_RULES.ORDER_SUPPLY;
        const hand = this.el('div', 'fs-orders-hand');
        for (const [id, label] of kinds) {
            const left = FS_RULES.orderLeft(state, me, id);
            const chip = this.el('span', 'fs-orders-chip' + (left ? '' : ' is-empty'));
            chip.append(this.iconEl('order.' + id, 'fs-orders-icon'));
            chip.append(this.el('b', 'fs-orders-count', String(left)));
            chip.title = label + ' · осталось ' + left + ' из ' + per;
            hand.append(chip);
        }
        pop.append(hand);
        // What already lies on the board: the same icons, small, one per token.
        const list = this.el('div', 'fs-orders-list');
        if (!rows.length) list.append(this.el('div', 'fs-empty', 'На доске пока ничего.'));
        for (const row of rows) {
            const known = !!row.order;
            const line = this.el('div', 'fs-orders-row'
                + (row.faceUp ? ' is-open' : '')
                + (known ? '' : ' is-hidden')
                + (row.mine ? ' is-mine' : ''));
            line.style.setProperty('--order-owner-color', row.color || '#a9b2b1');
            const dot = this.el('i', 'fs-orders-owner-dot');
            dot.setAttribute('aria-hidden', 'true');
            line.append(dot);
            line.append(this.el('span', 'fs-orders-owner', row.player + (row.mine ? ' · вы' : '')));
            line.append(this.el('span', 'fs-orders-tile', row.tile));
            line.append(this.iconEl(known ? 'order.' + row.order : 'ui.card', 'fs-orders-placed-icon'));
            const label = known
                ? (row.faceUp ? 'Открыт · ' : 'Ваш закрытый · ') + this.orderLabel(row.order)
                : 'Закрытый приказ';
            line.append(this.el('span', 'fs-orders-label', label));
            line.title = row.tile + ' · ' + row.player + ' · ' + label;
            line.setAttribute('aria-label', line.title);
            list.append(line);
        }
        pop.append(list);
        return pop;
    },

    orderLabel(order) {
        // The same names the log uses, only with a capital letter for a panel.
        return fsOrderName(order, true);
    },

    /** @type {((item: any) => void) | null} */
    onHandPlay: null,

    // The undo of the last command, wired by FSGame — it is the server
    // that owns the history; the button just asks it to take one step back.
    /** @type {(() => void) | null} */
    onUndo: null,

    // The end of the party, announced in the middle of the screen to every
    // player at once — not buried in a corner panel or the chronicle. The
    // state arrives synchronised at every client, so rendering the overlay
    // from it shows the same announcement everywhere as soon as the game is
    // over. Closing it is local to this viewer, and remembered for this
    // ending only: a re-render never resurrects it, but the next finished
    // party (or a reopened one, after an undo) announces itself afresh.
    renderGameOver(state) {
        if (!state) return null;
        const outcome = GameOutcome.of(state);
        if (!outcome.over) {
            this.gameOverDismissedKey = null;
            return null;
        }
        const nameOf = seat => (state.players[seat] ? state.players[seat].name : '—');
        const key = (outcome.tied ? outcome.shared : outcome.victors()).join(',')
            + '|' + (outcome.team || '') + '|' + state.players.length;
        if (this.gameOverDismissedKey === key) return null;
        let headline = outcome.headline(nameOf);
        if (!outcome.tied && outcome.team === null && outcome.winner === null) headline = 'Победителя нет';
        const overlay = this.el('div', 'fs-gameover-overlay');
        overlay.setAttribute('role', 'alert');
        overlay.setAttribute('aria-live', 'polite');
        const card = this.el('div', 'fs-gameover-card');
        card.append(this.el('div', 'fs-eyebrow', 'Партия завершена'));
        card.append(this.el('div', 'fs-gameover-title', headline));
        const close = this.el('button', 'fs-gameover-close', 'Понятно');
        close.type = 'button';
        close.addEventListener('click', () => {
            this.gameOverDismissedKey = key;
            if (overlay.remove) overlay.remove();
        });
        card.append(close);
        overlay.append(card);
        return overlay;
    },

    renderModern(state, ctx) {
        const root = this.modernRoot;
        if (!root) return;
        if (this.pressedPointer != null || this.playersPanelDrag) {
            this.deferredRender = { state, ctx };
            return;
        }
        this.deferredRender = null;
        const board = state ? BoardSetup.of(state) : null;
        // Selecting a face changes the interaction mode, not the hand: do not
        // jump back to the top when the player chose a lower row.
        const stageMode = board && board.is(BoardSetup.TILES) ? 'tile' : ctx.mode;
        const stageKey = board && board.active ? [board.stage, board.turn, board.currentSystem, stageMode, ctx.setupCellSelected].join(':') : '';
        const previousActions = root.querySelector ? root.querySelector('.fs-actions') : null;
        const scrollTop = this.actionStage === stageKey && previousActions ? previousActions.scrollTop : 0;
        // A colour or mode change rebuilds the whole shell. The lobby body is
        // its own scroller, so remember where the player was instead of
        // throwing the page back to the top on every settings click.
        const previousLobbyBody = root.querySelector ? root.querySelector('.fs-lobby-body') : null;
        this.lobbyScrollTop = previousLobbyBody && Number.isFinite(previousLobbyBody.scrollTop) ? previousLobbyBody.scrollTop : 0;
        this.pageScrollY = typeof window !== 'undefined' && Number.isFinite(window.scrollY) ? window.scrollY : 0;
        this.actionStage = stageKey;
        root.replaceChildren();
        // A full rebuild just wiped the shell: the unit chips live next to the
        // board, not inside the panel — put them back.
        if (this.chipsEl) root.appendChild(this.chipsEl);
        else {
            const chips = document.createElement('div');
            chips.className = 'fs-unit-chips';
            chips.id = 'fs-unit-chips';
            this.chipsEl = chips;
            root.appendChild(chips);
        }
        root.classList.toggle('is-no-state', !state);
        // Battle has its own score and hand; participants remain available.
        const inBattle = !!(state && state.combat);
        root.classList.toggle('is-battle', inBattle);
        root.classList.toggle('is-deploy', !!(state && state.order && OrderContext.of(state.order).isKind('deploy')));
        root.classList.toggle('is-strategize', !!(state && state.order && OrderContext.of(state.order).isKind('strategize')));
        // Без состояния (лобби, ожидание сервера) фазы ещё нет: GamePhase.of(null)
        // отдаёт null, и спрашивать у неё .is() нельзя — иначе падала вся отрисовка
        // лобби и на экране оставалась только пустая сцена.
        const game = GamePhase.of(state);
        root.classList.toggle('is-planning', !!game && game.is(GamePhase.PLANNING));
        root.classList.toggle('is-setup-tiles', !!(game && game.is(GamePhase.SETUP) && board && board.is(BoardSetup.TILES)));
        if (this.currentLobby) { this.renderModernLobby(); return; }
        // The campaign plaque has no battle toggle: remove it entirely until the fight ends.
        if (!inBattle) {
            const header = this.el('div', 'fs-topbar');
            header.append(this.el('span', 'fs-brand', 'FORBIDDEN STARS'), this.el('i', 'fs-divider'));
            const phaseLabel = game ? game.label : 'Галактическая война';
            header.append(this.el('span', 'fs-phase', game ? (game.is(GamePhase.SETUP)
                ? phaseLabel : 'Раунд ' + game.round + ' из ' + game.rounds + ' · ' + phaseLabel) : phaseLabel));
            const activeSeat = game ? game.active : 0;
            if (state && state.players[activeSeat]) {
                // The active player: clicking the pill opens his faction dossier on the right.
                const pill = this.el('button', 'fs-room-pill', 'ХОД · ' + state.players[activeSeat].name);
                pill.type = 'button';
                pill.title = 'Информация о фракции';
                pill.addEventListener('click', () => this.toggleFactionDrawer(activeSeat));
                header.append(pill);
            }
            // A test party: one person plays both seats, the interface says which one is his now.
            if (state && state.solo) header.append(this.el('span', 'fs-room-pill is-solo', 'ТЕСТ · вы за обоих'));
            // The north indicator was removed from this phase bar: the phase
            // and whose turn it is are the only status items shown here.
            // The downward arrow folds the bar away; the upward arrow restores it.
            const topbarBtn = this.el('button', 'fs-topbar-toggle');
            topbarBtn.type = 'button';
            topbarBtn.title = this.panelState().topbar ? 'Скрыть плашку' : 'Показать плашку';
            topbarBtn.append(this.iconEl(this.panelState().topbar ? 'ui.down' : 'ui.up'));
            topbarBtn.addEventListener('click', () => {
                const ps = this.panelState();
                ps.topbar = !ps.topbar;
                this.update(state, ctx);
            });
            header.append(topbarBtn);
            root.append(header);
        }
        root.classList.toggle('is-topbar-off', !this.panelState().topbar);

        // Every button and pill of the board lives in the top-right corner:
        // undo on the left, the rail switches in the middle, the fullscreen in
        // the very right corner.
        const corner = this.el('div', 'fs-corner-right');
        const full = this.el('button', 'fs-icon-btn'); full.title = 'Во весь экран';
        full.append(this.iconEl('ui.full'));
        full.addEventListener('click', () => { if (!document.fullscreenElement) document.documentElement.requestFullscreen?.(); else document.exitFullscreen?.(); });

        // «Отменить ход»: every player can take back the last command, whoever
        // made it — the server keeps the history and decides what a step is.
        if (state) {
            const undo = this.el('button', 'fs-undo-btn'); undo.type = 'button';
            undo.title = 'Отменить последний ход — любого игрока';
            undo.append(this.iconEl('ui.undo', 'fs-undo-ico'), this.el('span', '', 'Отменить ход'));
            const canUndo = Number(state.undo) > 0;
            if (!canUndo) { undo.disabled = true; undo.classList.add('is-disabled'); }
            undo.addEventListener('click', () => {
                undo.disabled = true; undo.classList.add('is-disabled');
                if (this.onUndo) this.onUndo();
            });
            corner.append(undo);
        }

        // The card of the left rail hides and comes back by this button.
        const switches = this.el('div', 'fs-panel-switches');
        for (const [key, icon, title] of [
            ['players', 'mark.ground', 'Участники'],
            ['orders', 'order.strategize', 'Приказы'],
        ]) {
            const on = this.panelState()[key];
            const button = this.el('button', 'fs-panel-switch' + (on ? ' is-on' : ''));
            button.append(this.iconEl(icon));
            button.type = 'button';
            button.title = (on ? 'Скрыть: ' : 'Показать: ') + title;
            button.setAttribute('aria-label', button.title);
            button.addEventListener('click', () => {
                const ps = this.panelState();
                ps[key] = !ps[key];
                this.update(state, ctx);
            });
            switches.append(button);
        }
        corner.append(switches);
        corner.append(full);
        root.append(corner);
        if (state && this.panelState().orders) root.append(this.renderOrdersPop(state));
        if (this.helpOpen) {
            const pop = this.el('div', 'fs-help-pop'); pop.append(this.el('h3', '', 'Как играть мышью'));
            pop.append(this.el('p', '', 'Левая кнопка с протяжкой — сдвинуть карту, правая кнопка — повернуть камеру, колесо — масштаб, клик — выбор.'));
            pop.append(this.el('p', '', 'Наступление: клик по своим отрядам на доске берёт их в группу, кольца показывают, куда можно идти, стрелка показывает маршрут. Клик по сектору отправляет группу, клик по отряду убирает его из группы.'));
            pop.append(this.el('p', '', 'Операции: клик по своему жетону приказа вскрывает его прямо на доске.'));
            pop.append(this.el('p', '', 'Сборка карты: выберите сторону системы справа, клик по месту — предпросмотр, Q/E — поворот, F — быстро сменить сторону. Подтверждение — на табличке над системой.'));
            pop.append(this.el('p', '', 'В панели справа — только то, что нужно сейчас: сколько у вас жетонов каждого вида (включая нули) и одна кнопка «дальше».'));
            root.append(pop);
        }
        if (!state) {
            const hint = this.el('div', 'fs-map-hint'); hint.textContent = 'ПОДКЛЮЧЕНИЕ К ИГРОВОЙ КОМНАТЕ'; root.append(hint);
            if (ctx && ctx.status) root.append(this.el('div', 'fs-toast', ctx.status));
            return;
        }
        const rail = this.el('div', 'fs-left-rail');
        let playersCard = this.el('section', 'fs-card');
        const ph = this.el('div', 'fs-card-head fs-player-panel-grab');
        ph.title = 'Перетащите мышью, чтобы переместить панель участников';
        ph.setAttribute('aria-label', ph.title);
        ph.addEventListener('pointerdown', e => this.startPlayersPanelDrag(e, rail, ph));
        const gal = BoardSetup.of(state);
        const boardProgress = game.is(GamePhase.SETUP) && gal.active
            ? 'КАРТА · ' + gal.placedTotal + '/' + gal.totalTiles
            : 'ИГРОКИ · ' + state.players.length;
        ph.append(this.el('span', 'fs-eyebrow', 'Участники'), this.el('span', 'fs-round-chip', boardProgress)); playersCard.append(ph);
        // «2×2» and the coalition: the common tokens of the teams, the first to the number wins.
        if (Teams.of(state).active) playersCard.append(this.renderTeamScore(state));
        const teams = Teams.of(state);
        const coalition = teams.coalition;
        const list = this.el('div', 'fs-player-list' + (coalition ? ' is-coalition' : ''));
        const renderPlayer = p => {
            // «2×2»: the team of the seat, and whether he is the viewer's teammate.
            const team = teams.teamOf(p.seat);
            const mate = !Seat.of(state).isMe(p.seat) && Seat.of(state).any && teams.sameTeam(Seat.of(state).me, p.seat);
            const row = this.el('div', 'fs-player' + (Seat.of(state).isMe(p.seat) ? ' is-me' : '') + ' is-clickable'
                + (team === null ? '' : ' ' + this.teamClass(team)) + (mate ? ' is-mate' : ''));
            row.title = 'Информация о фракции';
            row.tabIndex = 0;
            row.setAttribute('role', 'button');
            row.addEventListener('click', () => this.toggleFactionDrawer(p.seat));
            row.addEventListener('keydown', e => {
                if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); this.toggleFactionDrawer(p.seat); }
            });
            row.style.setProperty('--player-color', p.color || this.factionColor(p.faction));
            row.append(this.el('i', 'fs-player-dot'));
            const name = this.el('div', 'fs-player-name', p.name);
            // The team badge after the name; a teammate of the viewer is named in the faction line.
            if (team !== null) name.append(this.teamTag(team, false));
            name.append(this.el('span', 'fs-player-faction', this.factionName(p.faction)
                + (Seat.of(state).isMe(p.seat) ? ' · вы' : mate ? ' · союзник' : '')));
            row.append(name);
            if (!coalition) {
                // In the other modes these values belong to each player. In the
                // Coalition the shared figures are rendered once for the pair below.
                const income = typeof FS_RULES !== 'undefined' && FS_RULES.materielIncome ? FS_RULES.materielIncome(state, p.seat) : 0;
                const stats = this.el('div', 'fs-player-stats');
                for (const [icon, text, title] of [['mark.objective', String(p.objectives || 0), 'Жетоны целей'], ['asset.materiel', String(p.materiel || 0), 'Материя'], ['asset.materiel', '+' + income, 'Материи в конце раунда']]) {
                    const stat = this.el('span');
                    if (title) stat.title = title;
                    stat.append(this.iconEl(icon), this.el('b', '', text));
                    if (text.charAt(0) === '+') stat.classList.add('fs-stat-income');
                    stats.append(stat);
                }
                row.append(stats);
                // Счётчик жетонов один на всю игру: панель только спрашивает его.
                const face = PlayerEntity.of(state, p.seat);
                const count = kind => (face ? face.assetCount(kind) : 0);
                const resourceLine = this.el('div', 'fs-player-assets');
                [['asset.forge', count('forge'), 'Кузницы'], ['asset.cache', count('cache'), 'Запасы'], ['order.event', count('reinforcement'), 'Подкрепления']].forEach(([icon, amount, title]) => {
                    const chip = this.el('span', 'fs-asset-chip');
                    chip.append(this.iconEl(icon), this.el('b', '', String(amount || 0)));
                    chip.title = title;
                    resourceLine.append(chip);
                });
                row.append(resourceLine);
            }
            return row;
        };
        if (coalition) {
            for (const seats of teams.sides()) {
                const team = teams.teamOf(seats[0]);
                const group = this.el('div', 'fs-player-team-group ' + this.teamClass(team));
                group.setAttribute('aria-label', Teams.label(team) + ': игроки и общие ресурсы');
                const members = this.el('div', 'fs-player-team-members');
                for (const seat of seats) {
                    const p = state.players[seat];
                    if (p) members.append(renderPlayer(p));
                }
                group.append(members);

                // Materiel, asset tokens and objective score are team stocks in
                // the Coalition: show each once, alongside the two members.
                const keeper = seats[0];
                const face = PlayerEntity.of(state, keeper);
                const shared = this.el('div', 'fs-team-shared-resources');
                shared.append(this.el('span', 'fs-team-shared-title', Teams.label(team) + ' · общее'));
                const stats = this.el('div', 'fs-team-resource-stats');
                const income = seats.reduce((sum, seat) => sum
                    + (typeof FS_RULES !== 'undefined' && FS_RULES.materielIncome ? FS_RULES.materielIncome(state, seat) : 0), 0);
                for (const [icon, text, title] of [['asset.materiel', String(face ? face.materiel : 0), 'Общая материя'], ['asset.materiel', '+' + income, 'Общий доход материи в конце раунда']]) {
                    const stat = this.el('span', 'fs-team-resource-stat');
                    stat.title = title;
                    stat.append(this.iconEl(icon), this.el('b', '', text));
                    if (text.charAt(0) === '+') stat.classList.add('fs-stat-income');
                    stats.append(stat);
                }
                shared.append(stats);
                const count = kind => (face ? face.assetCount(kind) : 0);
                const assets = this.el('div', 'fs-team-shared-assets');
                [['asset.forge', count('forge'), 'Кузницы команды'], ['asset.cache', count('cache'), 'Запасы команды'], ['order.event', count('reinforcement'), 'Подкрепления команды']].forEach(([icon, amount, title]) => {
                    const chip = this.el('span', 'fs-asset-chip');
                    chip.append(this.iconEl(icon), this.el('b', '', String(amount || 0)));
                    chip.title = title;
                    assets.append(chip);
                });
                shared.append(assets);
                group.append(shared);
                list.append(group);
            }
        } else {
            state.players.forEach(p => list.append(renderPlayer(p)));
        }
        playersCard.append(list);
        if (this.panelState().players) rail.append(playersCard); else playersCard = null;
        root.append(rail);
        this.applyPlayersPanelPosition(rail);

        // The right panel holds the current action; battle numbers have their own
        // panel in the opposite corner, leaving the choices here unobstructed.
        const panel = this.el('section', 'fs-main-panel' + (ctx.panelClass ? ' ' + ctx.panelClass : ''));
        const head = this.el('div', 'fs-panel-heading'); head.append(this.el('div', 'fs-eyebrow', GameOutcome.of(state).over ? 'Итоги сражения' : 'Текущий этап'));
        head.append(this.el('h2', '', ctx.title || 'Галактическая кампания'));
        if (ctx.richText) head.append(this.richText(ctx.richText, 'fs-panel-rich'));
        else if (ctx.text) head.append(this.el('p', '', ctx.text));
        panel.append(head);
        if (ctx.status) panel.append(this.el('div', 'fs-status', ctx.status));
        if (ctx.counter) panel.append(this.renderCounter(ctx.counter));
        // No system is written in this panel: its plaque is on the board itself.
        this.renderState = state; this.renderCtx = ctx;
        const battle = this.renderBattle(ctx.battle);
        if (battle) root.append(battle);
        // When the battle panel is hidden, a small tab at the bottom-left brings it back.
        if (ctx.battle && this.panelState().battlePanel === 'hidden') {
            const rb = this.el('button', 'fs-battle-restore'); rb.type = 'button';
            rb.title = 'Показать панель боя';
            rb.append(this.iconEl('icon.att'));
            rb.addEventListener('click', () => {
                this.panelState().battlePanel = 'third';
                this.update(this.renderState, this.renderCtx);
            });
            root.append(rb);
        }
        const tokens = this.renderTokens(ctx.tokens);
        if (tokens) panel.append(tokens);
        const hand = this.renderHand(ctx.hand, ctx.handTitle);
        if (hand) panel.append(hand);
        const cardChoices = this.renderCardChoices(ctx.cardChoices);
        if (cardChoices) panel.append(cardChoices);
        const selection = this.renderSelection(ctx.selection);
        if (selection) panel.append(selection);
        const upgrades = this.renderUpgrades(ctx.upgrades);
        if (upgrades) panel.append(upgrades);
        const actions = this.el('div', 'fs-actions');
        // A spent choice stays on screen, dimmed — never silently dropped.
        const items = (ctx.actions || []).filter(a => a.enabled !== false || a.kind === 'primary' || a.kind === 'secondary' || a.kind === 'pick');
        const tiles = items.filter(a => a.tile);
        const picks = items.filter(a => !a.tile && a.kind === 'pick');
        const chips = items.filter(a => !a.tile && (!a.kind || a.kind === 'chip'));
        const primaries = items.filter(a => a.kind === 'primary');
        const secondaries = items.filter(a => a.kind === 'secondary');
        if (tiles.length) {
            const grid = this.el('div', 'fs-tile-list');
            let row = null, physical = null;
            for (const a of tiles) {
                const group = a.handTile || String(a.tile.id).replace(/[AB]$/, '');
                if (!row || group !== physical) {
                    physical = group;
                    row = this.el('div', 'fs-tile-row');
                    grid.append(row);
                }
                const button = this.el('button', 'fs-tile-choice' + (a.selected ? ' is-selected' : '')); button.type = 'button';
                button.setAttribute('aria-pressed', a.selected ? 'true' : 'false');
                button.append(this.tilePreview(a.tile));
                button.addEventListener('click', () => a.onClick && a.onClick());
                row.append(button);
            }
            actions.append(grid);
        }
        if (picks.length) {
            const grid = this.el('div', 'fs-pick-grid' + (picks.some(a => a.grid2) ? ' is-2x2' : ''));
            for (const a of picks) {
                const off = a.enabled === false;
                const button = this.el('button', 'fs-pick' + (a.selected ? ' is-selected' : '') + (off ? ' is-disabled' : '')); button.type = 'button';
                if (off) button.disabled = true;
                if (a.hint) button.title = a.hint;
                if (a.icon || a.unit) button.append(this.iconEl(this.actionIcon(a), 'fs-pick-icon'));
                button.append(this.el('span', 'fs-pick-label', a.label));
                if (a.count != null) button.append(this.el('span', 'fs-pick-count', typeof a.count === 'number' ? a.count + '×' : a.count));
                button.addEventListener('click', () => { if (!off && a.onClick) a.onClick(); });
                grid.append(button);
            }
            actions.append(grid);
        }
        for (const a of chips) {
            const button = this.el('button', 'fs-chip' + (a.selected ? ' is-selected' : '')); button.type = 'button';
            if (a.hint) button.title = a.hint;
            if (a.icon || a.unit) button.append(this.iconEl(this.actionIcon(a), 'fs-chip-icon'));
            button.append(this.el('span', 'fs-chip-label', a.label));
            if (a.count != null) button.append(this.el('span', 'fs-chip-count', typeof a.count === 'number' ? a.count + '×' : a.count));
            button.addEventListener('click', () => a.onClick && a.onClick());
            actions.append(button);
        }
        if (!items.length && GameOutcome.of(state).over) actions.append(this.el('div', 'fs-empty', 'Партия завершена.'));
        panel.append(actions);
        for (const a of primaries) {
            const button = this.el('button', 'fs-primary'); button.type = 'button';
            button.append(this.iconEl(this.actionIcon(a) || 'ui.next', 'fs-primary-icon'), this.el('span', '', a.label));
            if (a.enabled === false) { button.disabled = true; button.classList.add('is-disabled'); }
            button.addEventListener('click', () => { if (a.enabled !== false && a.onClick) a.onClick(); });
            panel.append(button);
        }
        for (const a of secondaries) {
            const button = this.el('button', 'fs-secondary'); button.type = 'button';
            button.textContent = a.label;
            button.addEventListener('click', () => a.onClick && a.onClick());
            panel.append(button);
        }
        if (ctx.note) panel.append(this.el('div', 'fs-panel-note', ctx.note));
        if (ctx.noteIcons && ctx.noteIcons.length) {
            const icons = this.el('div', 'fs-panel-note-icons');
            for (const item of ctx.noteIcons) {
                icons.append(this.iconEl(item.icon || 'ui.die', 'fs-panel-note-ico'));
                icons.append(this.el('b', 'fs-panel-note-num', '×' + (item.count || 1)));
            }
            panel.append(icons);
        }
        root.append(panel);
        const drawer = this.renderFactionDrawer(state);
        if (drawer) root.append(drawer);
        // The combat hand lies at the bottom of the screen, as a hand of cards.
        const battleHand = this.renderBattleHand(ctx.battleHand);
        if (battleHand) root.append(battleHand);
        actions.scrollTop = scrollTop;
        if (ctx.warn) root.append(this.el('div', 'fs-toast', ctx.warn));
        else if (ctx.status && this.statusError(ctx.status)) root.append(this.el('div', 'fs-toast', ctx.status));
        const leftActions = this.renderLeftActions(ctx.leftActions);
        if (leftActions) root.append(leftActions);
        const preview = this.renderCardPreview(ctx.previewCard);
        if (preview) root.append(preview);
        // The finished party is announced centre-screen, to everyone at once.
        const gameOver = this.renderGameOver(state);
        if (gameOver) root.append(gameOver);
        this.renderPlaque();
    },

    // Open or close the faction dossier for a seat: one more click on the same
    // player closes it. The slide-in animation plays once per opening.
    toggleFactionDrawer(seat) {
        const previous = this.factionSeat;
        this.factionSeat = previous === seat ? null : seat;
        if (this.factionSeat !== previous) this.drawerHandIndex = 0;
        if (this.factionSeat != null) this.drawerTab = 'faction';
        this.drawerMounted = false;
        this.lobbyFactionId = null;
        this.refreshDrawer();
    },

    // The cubes combat card gives in a fight, printed one icon per cube —
    // never a digit after a single icon.
    appendCubeIcons(parent, icons) {
        // A card's own printed column is the BARE sign — never a framed cube or a
        // round token; those wrappers belong to effects and components.
        const faces = { att: 'icon.att', def: 'icon.def', morale: 'icon.morale' };
        let any = false;
        for (const kind of ['att', 'def', 'morale']) {
            const n = (icons && icons[kind]) || 0;
            if (n <= 0) continue;
            any = true;
            const chip = this.el('span', 'fs-card-cube is-' + kind);
            for (let i = 0; i < n; i++) chip.append(this.iconEl(faces[kind]));
            parent.append(chip);
        }
        return any;
    },

    // The hover print of a card: the same big card the battle hand uses,
    // floating next to the dossier so the rules can be read off it.
    peekCard(peek) {
        this.hidePeek();
        if (!peek) return;
        const root = this.modernRoot;
        if (!root || !root.append) return;
        const peekEl = this.renderCardPreview(peek);
        if (!peekEl) return;
        peekEl.classList.add('fs-card-peek');
        root.append(peekEl);
        this.peekEl = peekEl;
    },
    hidePeek() {
        if (this.peekEl) { this.peekEl.remove(); this.peekEl = null; }
    },
    bindPeek(row, peek) {
        row.addEventListener('mouseenter', () => this.peekCard(peek));
        row.addEventListener('mouseleave', () => this.hidePeek());
        row.addEventListener('click', () => {
            if (this.peekEl) this.hidePeek();
            else this.peekCard(peek);
        });
    },

    // The combat deck tab: the WHOLE deck of the faction as it stands — the sorted,
    // duplicated names of every card, the ones in hand during a battle included
    // (draw order never leaves the server). It is the same list for every viewer
    // and at every moment: nothing here says which card lies in the pile and
    // which in the hand.
    // The starting deck of a faction as the rules print it: its five base
    // combat cards, two copies each. Nothing here reads a game state — in
    // the lobby no deck has been dealt yet, and this is the recipe, not a
    // pile of dealt cards.
    renderStartDeckTab(body, faction) {
        body.append(this.el('div', 'fs-drawer-eyebrow', 'Стартовая колода'));
        /** @type {any[]} */
        const cards = (FS_CATALOG.baseCombatCards(faction.id) || []).slice().sort((a, b) =>
            ((a.kl || 0) - (b.kl || 0)) || ((a.cost || 0) - (b.cost || 0))
            || String(a.name).localeCompare(String(b.name), 'ru'));
        if (!cards.length) {
            body.append(this.el('div', 'fs-drawer-note', 'В каталоге нет стартовых боевых карт.'));
            return;
        }
        body.append(this.el('div', 'fs-drawer-note',
            'Пять боевых карт фракции, по две копии каждой — так колода собирается в начале партии. Всего карт: ' + (cards.length * 2)));
        const list = this.el('div', 'fs-upgrade-list is-static-list');
        for (const card of cards) {
            const kl = card.kl != null ? card.kl : 0;
            const cost = card.cost != null ? card.cost : 0;
            const row = this.el('div', 'fs-upgrade-row is-static');
            const ico = this.el('span', 'fs-upgrade-ico');
            if (!this.appendCubeIcons(ico, card.icons)) ico.append(this.iconEl('ui.die'));
            row.append(ico);
            const main = this.el('span', 'fs-upgrade-main');
            main.append(this.el('span', 'fs-upgrade-name', card.name || ''));
            const meta = this.el('span', 'fs-upgrade-meta');
            meta.append(this.iconEl('ui.die', 'fs-upgrade-meta-ico'));
            meta.append(this.el('span', '', 'КЛ ' + kl));
            meta.append(this.iconEl('asset.materiel', 'fs-upgrade-meta-ico'));
            meta.append(this.el('span', '', String(cost)));
            main.append(meta);
            row.append(main);
            const right = this.el('span', 'fs-upgrade-right');
            right.append(this.el('span', 'fs-deck-count', '×2'));
            row.append(right);
            const peek = this.peekOf(card, true);
            peek.kind = 'Боевая карта';
            peek.okLabel = 'В стартовой колоде';
            this.bindPeek(row, peek);
            list.append(row);
        }
        body.append(list);
    },

    // The complete printed event set of a faction, browsable before the game.
    // The order of the shuffled deck belongs to a played game; in the lobby
    // the cards stand side by side as they are printed.
    renderLobbyEventsTab(body, faction) {
        const cards = FS_CATALOG.eventCards(faction.id).slice().sort((a, b) =>
            (a.type === b.type ? 0 : (a.type === 'scheme' ? -1 : 1))
            || String(a.name).localeCompare(String(b.name), 'ru'));
        body.append(this.el('div', 'fs-drawer-eyebrow', 'События фракции'));
        if (!cards.length) {
            body.append(this.el('div', 'fs-empty', 'В каталоге нет карт событий.'));
            return;
        }
        body.append(this.el('div', 'fs-drawer-note',
            'Полный набор из ' + cards.length + ' карт; в партии порядок розыгрыша случаен.'));
        const list = this.el('div', 'fs-event-list');
        for (const card of cards) {
            const detail = FS_CARDS.detail(card.name, faction.id, 'event');
            const row = this.el('button', 'fs-event-row');
            row.type = 'button';
            row.setAttribute('aria-label', [detail && detail.kind, card.name, card.text].filter(Boolean).join('. '));
            const icon = this.el('span', 'fs-event-ico');
            icon.append(this.iconEl(this.eventCardIcon(card.type)));
            row.append(icon);
            const main = this.el('span', 'fs-event-main');
            main.append(this.el('span', 'fs-event-name', card.name));
            main.append(this.el('span', 'fs-event-kind', card.type === 'scheme' ? 'ПЛАН' : 'ТАКТИКА'));
            row.append(main);
            this.bindPeek(row, Object.assign({}, detail, {
                okLabel: 'Карта событий фракции',
            }));
            list.append(row);
        }
        body.append(list);
    },

    renderDeckTab(body, state, seat, p) {
        body.append(this.el('div', 'fs-drawer-eyebrow', 'Боевая колода'));
        // The server may send the whole combat deck to every seat. If it does
        // not, only the owner's own fallback is safe: an observer must not get
        // an invented starter deck just because this tab was opened.
        const own = Seat.of(state).isMe(seat);
        const known = !!(p && Array.isArray(p.decksCombatKnown));
        const names = this.combatDeckKnown(p, own);
        if (!names.length) {
            body.append(this.el('div', 'fs-drawer-note', known || own ? 'Колода пуста.' : 'Состав колоды недоступен.'));
            return;
        }
        const counts = new Map();
        for (const n of names) counts.set(n, (counts.get(n) || 0) + 1);
        const rows = [];
        for (const [name, count] of counts) {
            rows.push({ name, count, def: FS_CATALOG.card('combat', p.faction, name) });
        }
        rows.sort((a, b) => (((a.def && a.def.kl) || 0) - ((b.def && b.def.kl) || 0))
            || (((a.def && a.def.cost) || 0) - ((b.def && b.def.cost) || 0))
            || String(a.name).localeCompare(String(b.name), 'ru'));
        body.append(this.el('div', 'fs-drawer-note', 'Всего карт: ' + names.length + ' · до две копии каждой — как в боевых колодах'));
        const list = this.el('div', 'fs-upgrade-list is-static-list');
        for (const r of rows) {
            const kl = r.def && r.def.kl != null ? r.def.kl : 0;
            const cost = r.def && r.def.cost != null ? r.def.cost : 0;
            const row = this.el('div', 'fs-upgrade-row is-static');
            const ico = this.el('span', 'fs-upgrade-ico');
            if (!this.appendCubeIcons(ico, r.def && r.def.icons)) ico.append(this.iconEl('ui.die'));
            row.append(ico);
            const main = this.el('span', 'fs-upgrade-main');
            main.append(this.el('span', 'fs-upgrade-name', r.name));
            const meta = this.el('span', 'fs-upgrade-meta');
            meta.append(this.iconEl('ui.die', 'fs-upgrade-meta-ico'));
            meta.append(this.el('span', '', 'КЛ ' + kl));
            meta.append(this.iconEl('asset.materiel', 'fs-upgrade-meta-ico'));
            meta.append(this.el('span', '', String(cost)));
            if (r.def && r.def.upgrade) meta.append(this.el('span', 'fs-upgrade-reason', 'Улучшение'));
            main.append(meta);
            row.append(main);
            const right = this.el('span', 'fs-upgrade-right');
            right.append(this.el('span', 'fs-deck-count', '×' + r.count));
            row.append(right);
            list.append(row);
            const peek = this.peekOf(r.def || { name: r.name, icons: null }, true);
            peek.kind = 'Боевая карта';
            peek.owned = true;
            peek.okLabel = 'В колоде';
            this.bindPeek(row, peek);
        }
        body.append(list);
    },

    // The event tab is a faction's complete printed event set, not the hidden
    // order of a shuffled deck. Public schemes and the owner's own held event
    // cards are marked; an opponent's hand is represented only by its count.
    renderEventsTab(body, state, seat, p) {
        const mine = Seat.of(state).isMe(seat);
        const cards = FS_CATALOG.eventCards(p.faction).slice().sort((a, b) =>
            (a.type === b.type ? 0 : (a.type === 'scheme' ? -1 : 1))
            || String(a.name).localeCompare(String(b.name), 'ru'));
        const schemes = new Set((p.schemes || []).map(scheme => scheme && scheme.name).filter(Boolean));
        const hand = new Set(mine && Array.isArray(p.eventHand) ? p.eventHand : []);
        const eventPhase = typeof EventPhase !== 'undefined' ? EventPhase.of(state) : null;
        const isCurrentEvent = !!(eventPhase && eventPhase.isSeat(seat));
        const currentName = isCurrentEvent ? eventPhase.cardName : null;
        const stormOnly = !!(isCurrentEvent && !eventPhase.chosen && !eventPhase.card && eventPhase.top);
        const hiddenHand = Number(p.eventHandCount) || 0;
        const ownHand = mine && Array.isArray(p.eventHand) ? p.eventHand.length : hiddenHand;

        body.append(this.el('div', 'fs-drawer-eyebrow', 'Карты событий фракции'));
        body.append(this.el('div', 'fs-drawer-note',
            'Весь набор фракции · порядок колоды и названия чужих карт на руке скрыты.'));
        if (!cards.length) {
            body.append(this.el('div', 'fs-empty', 'В каталоге нет карт событий.'));
            return;
        }
        const status = [];
        status.push('карт: ' + cards.length);
        if (schemes.size) status.push('планов в игре: ' + schemes.size);
        if (mine) status.push('у вас на руке: ' + ownHand);
        else if (hiddenHand) status.push('скрытых карт на руке: ' + hiddenHand);
        body.append(this.el('div', 'fs-drawer-note', status.join(' · ')));

        // The owner's own delayed cards in full print. The hand is a book of
        // pages — one card per page, «страница за страницей»: the text of the
        // held plan is read whole, the arrows flip through the deck in hand.
        // The arrows of the evil star are deliberately NOT shown: where the
        // storm will move is decided when the card is played, and the spoiler
        // does not belong in the dossier.
        if (mine && hand.size) {
            const held = cards.filter(card => hand.has(card.name));
            const page = Math.min(Math.max(0, this.drawerHandIndex || 0), held.length - 1);
            this.drawerHandIndex = page;
            const handBox = this.el('div', 'fs-event-hand');
            const head = this.el('div', 'fs-event-hand-head');
            head.append(this.el('div', 'fs-drawer-eyebrow', 'Рука событий — отложенный розыгрыш'));
            if (held.length > 1) {
                const nav = this.el('span', 'fs-event-hand-nav');
                const flip = (dir) => {
                    this.drawerHandIndex = (page + dir + held.length) % held.length;
                    this.update(this.renderState, this.renderCtx);
                };
                const prev = this.el('button', 'fs-event-hand-btn'); prev.type = 'button';
                prev.title = 'Предыдущая карта руки'; prev.setAttribute('aria-label', prev.title);
                prev.append(this.iconEl('ui.back')); prev.addEventListener('click', () => flip(-1));
                const next = this.el('button', 'fs-event-hand-btn'); next.type = 'button';
                next.title = 'Следующая карта руки'; next.setAttribute('aria-label', next.title);
                next.append(this.iconEl('ui.next')); next.addEventListener('click', () => flip(1));
                nav.append(prev, this.el('span', 'fs-event-hand-page', (page + 1) + ' / ' + held.length), next);
                head.append(nav);
            }
            handBox.append(head);
            const card = held[page];
            if (card) {
                const detail = FS_CARDS.detail(card.name, p.faction, 'event');
                const box = this.el('button', 'fs-event-hand-card');
                box.type = 'button';
                const top = this.el('div', 'fs-event-hand-top');
                top.append(this.iconEl(this.eventCardIcon(card.type), 'fs-event-ico'));
                top.append(this.el('b', 'fs-event-hand-name', card.name));
                top.append(this.el('span', 'fs-event-kind', card.type === 'scheme' ? 'ПЛАН' : 'ТАКТИКА'));
                box.append(top);
                const art = this.cardArt(card.name);
                if (art) {
                    const img = this.el('img', 'fs-event-hand-art');
                    img.src = art; img.alt = ''; img.loading = 'lazy'; img.draggable = false;
                    box.append(img);
                }
                if (card.text || (detail && detail.text)) {
                    box.append(this.el('div', 'fs-event-hand-text', card.text || detail.text));
                }
                this.bindPeek(box, Object.assign({}, detail, {
                    okLabel: 'На руке — отложенный розыгрыш',
                }));
                box.addEventListener('keydown', (e) => {
                    if (held.length < 2) return;
                    if (e.key === 'ArrowLeft') { e.preventDefault(); this.drawerHandIndex = (page - 1 + held.length) % held.length; this.update(this.renderState, this.renderCtx); }
                    if (e.key === 'ArrowRight') { e.preventDefault(); this.drawerHandIndex = (page + 1) % held.length; this.update(this.renderState, this.renderCtx); }
                });
                handBox.append(box);
            }
            body.append(handBox);
        }

        const list = this.el('div', 'fs-event-list');
        for (const card of cards) {
            const detail = FS_CARDS.detail(card.name, p.faction, 'event');
            const inPlay = schemes.has(card.name);
            const inHand = hand.has(card.name);
            const isCurrent = currentName === card.name;
            const label = isCurrent ? (stormOnly ? 'Вскрыта для шторма' : 'Сейчас играет')
                : inPlay ? 'План в игре' : inHand ? 'На руке' : '';
            const stateClass = isCurrent ? (stormOnly ? ' is-storm-top' : ' is-current')
                : inPlay ? ' is-in-play' : inHand ? ' is-in-hand' : '';
            const row = this.el('button', 'fs-event-row' + stateClass);
            row.type = 'button';
            row.dataset.eventState = isCurrent ? (stormOnly ? 'storm-top' : 'current')
                : inPlay ? 'in-play' : inHand ? 'in-hand' : 'deck';
            row.setAttribute('aria-label', [detail.kind, card.name, detail.text].filter(Boolean).join('. '));
            const icon = this.el('span', 'fs-event-ico');
            icon.append(this.iconEl(this.eventCardIcon(card.type)));
            row.append(icon);
            const main = this.el('span', 'fs-event-main');
            main.append(this.el('span', 'fs-event-name', card.name));
            main.append(this.el('span', 'fs-event-kind', card.type === 'scheme' ? 'ПЛАН' : 'ТАКТИКА'));
            row.append(main);
            if (label) row.append(this.el('span', 'fs-event-status', label));
            // Keep the richer in-game preview; a native title tooltip only
            // repeats the same card text and is not useful here.
            this.bindPeek(row, Object.assign({}, detail, {
                okLabel: label || 'Карта событий фракции',
            }));
            list.append(row);
        }
        body.append(list);
        if (!mine && hiddenHand) {
            body.append(this.el('div', 'fs-drawer-note', 'Состав чужой руки не показывается.'));
        }
    },

    // The peek descriptor of one card of a faction (combat or order upgrade).
    peekOf(card, isCombat) {
        const kl = card.kl != null ? card.kl : 0;
        const cost = card.cost != null ? card.cost : 0;
        return {
            kind: isCombat ? 'Боевое улучшение' : 'Улучшение приказа',
            name: card.name, kl, cost,
            text: isCombat
                ? [card.general, card.unit].filter(t => t && t !== '—').join('\n')
                : (card.text || ''),
            general: isCombat && card.general && card.general !== '—' ? card.general : undefined,
            unit: isCombat && card.unit && card.unit !== '—' ? card.unit : undefined,
            icons: isCombat ? (card.icons || null) : null,
            order: isCombat ? null : (card.order || null),
        };
    },

    // How many of every unit of a faction stand on the board right now.
    // The slide-out dossier of a faction, on the right edge of the screen: the
    // ability of the faction, what its units have in cubes, health and morale,
    // and how many of them stand on the board against how many it can field.
    // Opened by clicking a player — the «ХОД» pill of the active one, or a row
    // in the participants card.
    renderFactionDrawer(state) {
        const lobby = !!(state && state.lobbyFaction);
        const seat = lobby ? 0 : this.factionSeat;
        if (seat == null || !state || !state.players || !state.players[seat]) { this.drawerMounted = false; return null; }
        const p = state.players[seat];
        const hasRules = typeof FS_RULES !== 'undefined';
        const faction = (hasRules && FS_RULES.faction) ? FS_RULES.faction(state, seat)
            : FS_CATALOG.faction(p.faction);
        if (!faction) { this.drawerMounted = false; return null; }
        const color = p.color || faction.color || '#d8b873';
        const supplyUnits = lobby ? {} : ((p.supply && p.supply.units) || {});
        const units = faction.units || [];
        const supplyTotal = units.reduce((n, u) => n + (supplyUnits[u.id] || 0), 0);
        const totalMax = units.reduce((n, u) => n + (u.max || 0), 0);

        const drawer = this.el('aside', 'fs-faction-drawer' + (this.drawerMounted ? '' : ' is-entering'));
        this.drawerMounted = true;
        drawer.style.setProperty('--faction-color', color);
        drawer.setAttribute('role', 'dialog');
        drawer.setAttribute('aria-label', 'Информация о фракции');

        const head = this.el('div', 'fs-drawer-head');
        const drawerCrest = this.iconEl(typeof FSIcons !== 'undefined' ? FSIcons.factionSigil(faction.id) : '', 'fs-drawer-crest');
        head.append(drawerCrest);
        const titles = this.el('div', 'fs-drawer-titles');
        titles.append(this.el('div', 'fs-drawer-faction', faction.name || ''));
        const sub = [faction.full, p.name + (Seat.of(state).isMe(seat) ? ' · вы' : '') + (p.eliminated ? ' · выбыл' : '')].filter(Boolean).join(' · ');
        titles.append(this.el('div', 'fs-drawer-sub', sub));
        head.append(titles);
        const close = this.el('button', 'fs-drawer-close'); close.type = 'button'; close.title = 'Закрыть';
        close.append(this.iconEl('ui.close'));
        close.addEventListener('click', () => this.closeFactionDrawer());
        head.append(close);
        drawer.append(head);

        // The dossier separates faction data, the current battle deck and the
        // full faction event set. Event order and another player's hand stay hidden.
        // A room has no dealt deck, hand or supply: its dossier is a public
        // faction sheet, not a game-state sheet with invented counters.
        const activeTab = lobby
            ? (['startdeck', 'events'].includes(this.drawerTab) ? this.drawerTab : 'faction')
            : (['deck', 'events'].includes(this.drawerTab) ? this.drawerTab : 'faction');
        const tabs = this.el('div', 'fs-drawer-tabs');
        const me = Seat.of(state).me;
        // The lobby dossier shows the printed starting deck and the complete
        // event set of the faction: public catalogue, no game state invented.
        const tabDefs = lobby
            ? [['faction', 'Фракция'], ['startdeck', 'Стартовая колода'], ['events', 'События']]
            : [['faction', 'Фракция'], ['deck', 'Боевая колода'], ['events', 'События']];
        for (const [id, label] of tabDefs) {
            const b = this.el('button', 'fs-drawer-tab' + (id === activeTab ? ' is-active' : ''));
            b.type = 'button';
            b.textContent = label;
            b.setAttribute('aria-pressed', id === activeTab ? 'true' : 'false');
            b.addEventListener('click', () => {
                if (id === 'events' && seat !== me) this.drawerHandIndex = 0;
                this.drawerTab = id; this.refreshDrawer();
            });
            tabs.append(b);
        }
        drawer.append(tabs);

        const body = this.el('div', 'fs-drawer-body');
        if (activeTab === 'startdeck') {
            this.renderStartDeckTab(body, faction);
            drawer.append(body);
            return drawer;
        }
        if (activeTab === 'deck') {
            this.renderDeckTab(body, state, seat, p);
            drawer.append(body);
            return drawer;
        }
        if (activeTab === 'events') {
            if (lobby) this.renderLobbyEventsTab(body, faction);
            else this.renderEventsTab(body, state, seat, p);
            drawer.append(body);
            return drawer;
        }
        body.append(this.el('div', 'fs-drawer-eyebrow', 'Способность фракции'));
        const ability = this.el('div', 'fs-drawer-ability');
        if (faction.ability) {
            ability.append(this.el('b', '', (faction.ability.name || '') + '. '));
            ability.append(document.createTextNode(faction.ability.text || ''));
        } else ability.textContent = '—';
        body.append(ability);

        const unitsHead = this.el('div', 'fs-drawer-eyebrow is-row');
        unitsHead.append(this.el('span', '', 'Отряды'));
        unitsHead.append(this.el('span', 'fs-drawer-col', lobby ? 'профиль' : 'в резерве'));
        body.append(unitsHead);
        const list = this.el('div', 'fs-unit-list');
        for (const def of units) {
            const count = supplyUnits[def.id] || 0;
            const row = this.el('div', 'fs-unit-row');
            const icon = this.el('div', 'fs-unit-ico');
            icon.append(this.iconEl(this.unitIcon(faction.id, def.id, def), 'fs-unit-ico-svg'));
            const main = this.el('div', 'fs-unit-main');
            const nameLine = this.el('div', 'fs-unit-name');
            nameLine.append(this.el('span', '', def.name || ''));
            nameLine.append(this.el('span', 'fs-unit-meta', 'КЛ ' + (def.kl != null ? def.kl : 0) + ' · ' + (def.cost != null ? def.cost : 0) + ' мат.' + (def.forge ? ' · Кузница' : '')));
            const stats = this.el('div', 'fs-unit-stats');
            for (const [ic, val, title] of [['ui.die', def.combat, 'Кубики в бою'], ['mark.health', def.health, 'Здоровье'], ['icon.morale', def.morale, 'Мораль']]) {
                const cell = this.el('span'); cell.title = title;
                cell.append(this.iconEl(ic), this.el('b', '', String(val != null ? val : 0)));
                stats.append(cell);
            }
            main.append(nameLine, stats);
        if (!lobby) {
            const cnt = this.el('div', 'fs-unit-count');
            cnt.append(this.el('b', '', String(count)));
            cnt.append(this.el('span', '', '/' + (def.max != null ? def.max : 0)));
            row.append(icon, main, cnt);
        } else row.append(icon, main);
        list.append(row);
    }
    body.append(list);
    if (!lobby) {
        const total = this.el('div', 'fs-drawer-total');
        total.append(document.createTextNode('В резерве: '));
        total.append(this.el('b', '', String(supplyTotal)));
        total.append(document.createTextNode(' из '));
        total.append(this.el('b', '', String(totalMax)));
        total.append(document.createTextNode(' возможных по снабжению'));
        body.append(total);
    } else {
        body.append(this.el('div', 'fs-drawer-note', 'Профили отрядов и улучшения — из каталога фракции; партия ещё не началась.'));
    }

        // The upgrade cards of the faction — every one of them, bought or not:
        // the count of affordable and locked stays visible at a glance.
        const ORDER_ICONS = { advance: 'order.advance', deploy: 'order.deploy', strategize: 'order.strategize', dominate: 'order.dominate', orbital: 'ui.storm' };
        // A lobby has no command level or materiel spent yet. The catalogue is
        // shown as reference, not as a set of purchases the player cannot afford.
        const level = lobby ? 0 : (hasRules && FS_RULES.commandLevel ? FS_RULES.commandLevel(state, seat) : 0);
        const materiel = lobby ? 0 : (p.materiel || 0);
        const upgradesHave = lobby ? new Set() : new Set((p.upgrades || []).map(u => u.name));
        const combatHave = {};
        if (!lobby) for (const n of this.combatDeckKnown(p, Seat.of(state).isMe(seat))) combatHave[n] = (combatHave[n] || 0) + 1;
        const mkStatic = (card, isCombat) => {
            const kl = card.kl != null ? card.kl : 0;
            const cost = card.cost != null ? card.cost : 0;
            const owned = !lobby && (isCombat ? (combatHave[card.name] || 0) >= 2 : upgradesHave.has(card.name));
            const locked = !lobby && !owned && (kl > level || cost > materiel);
            const row = this.el('div', 'fs-upgrade-row is-static' + (locked ? ' is-locked' : '') + (owned ? ' is-owned' : ''));
            const ico = this.el('span', 'fs-upgrade-ico');
            if (isCombat) {
                if (!this.appendCubeIcons(ico, card.icons)) ico.append(this.iconEl('ui.die'));
            } else {
                ico.append(this.iconEl(ORDER_ICONS[card.order] || 'order.event'));
            }
            row.append(ico);
            const main = this.el('span', 'fs-upgrade-main');
            main.append(this.el('span', 'fs-upgrade-name', card.name || ''));
            const meta = this.el('span', 'fs-upgrade-meta');
            meta.append(this.iconEl('ui.die', 'fs-upgrade-meta-ico'));
            meta.append(this.el('span', '', 'КЛ ' + kl));
            meta.append(this.iconEl('asset.materiel', 'fs-upgrade-meta-ico'));
            meta.append(this.el('span', '', String(cost)));
            if (owned) meta.append(this.el('span', 'fs-upgrade-reason', 'Уже есть'));
            else if (locked) meta.append(this.el('span', 'fs-upgrade-reason', kl > level ? 'Нужен КЛ ' + kl : 'Нужно ' + cost + ' материи'));
            main.append(meta);
            row.append(main);
            const right = this.el('span', 'fs-upgrade-right');
            right.append(this.el('span', 'fs-upgrade-tag', isCombat ? 'Пара' : 'Приказ'));
            row.append(right);
            // The card opens on hover — the name alone is never enough.
            const peek = this.peekOf(card, isCombat);
            peek.locked = locked;
            peek.reason = owned ? 'Уже у вас' : (locked ? (kl > level ? 'Нужен КЛ ' + kl : 'Нужно ' + (card.cost != null ? card.cost : 0) + ' материи') : '');
            peek.owned = owned;
            if (owned) peek.okLabel = 'Уже у вас';
            this.bindPeek(row, peek);
            return row;
        };
        const byKlCost = (a, b) => (a.kl || 0) - (b.kl || 0) || (a.cost || 0) - (b.cost || 0) || String(a.name).localeCompare(String(b.name), 'ru');
        /** @type {Array<[string, any[], boolean]>} */
        const groups = [
            ['Улучшения приказа', FS_CATALOG.orderCards(p.faction).sort(byKlCost), false],
            ['Боевые улучшения', FS_CATALOG.upgradeCombatCards(p.faction).sort(byKlCost), true],
        ];
        for (const [title, cards, isCombat] of groups) {
            if (!cards.length) continue;
            body.append(this.el('div', 'fs-drawer-eyebrow', title));
            const list = this.el('div', 'fs-upgrade-list is-static-list');
            for (const card of cards) list.append(mkStatic(card, isCombat));
            body.append(list);
        }
        drawer.append(body);
        return drawer;
    },

    // The reinforcement counter of the combat: «Отправлено подкрепления» —
    // a minus, how many are placed, a plus, and the rule as printed, not
    // invented.
    renderCounter(counter) {
        const box = this.el('div', 'fs-reinforce');
        box.append(this.el('div', 'fs-reinforce-title', counter.label || 'Отправлено подкрепления'));
        const row = this.el('div', 'fs-reinforce-row');
        const minus = this.el('button', 'fs-reinforce-btn'); minus.type = 'button'; minus.textContent = '−';
        minus.disabled = !counter.value;
        minus.setAttribute('aria-label', 'Убрать одно подкрепление');
        minus.addEventListener('click', () => counter.onMinus && counter.onMinus());
        const mid = this.el('div', 'fs-reinforce-mid');
        mid.append(this.el('b', '', String(counter.value)));
        mid.append(this.el('span', 'fs-reinforce-of', '/ ' + counter.max));
        const plus = this.el('button', 'fs-reinforce-btn'); plus.type = 'button'; plus.textContent = '+';
        plus.disabled = counter.value >= counter.max;
        plus.setAttribute('aria-label', 'Поставить одно подкрепление');
        plus.addEventListener('click', () => counter.onPlus && counter.onPlus());
        row.append(minus, mid, plus);
        box.append(row);
        box.append(this.el('div', 'fs-reinforce-have', 'Жетонов подкрепления у вас: ' + counter.have));
        if (counter.rule) box.append(this.el('div', 'fs-reinforce-rule', counter.rule));
        return box;
    },

    // The score of the battle: the two sides, their dice, their cubes and the
    // cards they have played. There is no word about the place of the fight —
    // the fight is on the board, and the panel has nothing to say about it.
    renderBattle(battle) {
        if (!battle) return null;
        const ps = this.panelState();
        const mode = ps.battlePanel || 'third';
        const card = this.el('section', 'fs-battle fs-battle-panel' + (mode === 'hidden' ? ' is-hidden' : ''));
        const head = this.el('div', 'fs-battle-head');
        head.append(this.el('span', 'fs-eyebrow', 'Бой'));
        head.append(this.el('span', 'fs-battle-round', 'раунд ' + battle.round + '/' + battle.maxRounds));
        // The score has its own corner and can be hidden without hiding the
        // action panel. A small tab restores it in the same place.
        const ctls = this.el('span', 'fs-battle-ctls');
        const hide = this.el('button', 'fs-battle-ctl'); hide.type = 'button';
        hide.title = 'Скрыть панель боя';
        hide.append(this.iconEl('ui.close'));
        hide.addEventListener('click', () => {
            this.panelState().battlePanel = 'hidden';
            this.update(this.renderState, this.renderCtx);
        });
        ctls.append(hide);
        head.append(ctls);
        card.append(head);
        // Left is me, right is the enemy — not top and bottom.
        const sides = this.el('div', 'fs-battle-sides');
        const ordered = [...(battle.sides || [])].sort((a, b) => (b.mine ? 1 : 0) - (a.mine ? 1 : 0));
        for (const side of ordered) {
            const row = this.el('div', 'fs-battle-side' + (side.mine ? ' is-mine' : ''));
            if (row.style) row.style.setProperty('--battle-color', side.color || '#8899aa');
            const who = this.el('div', 'fs-battle-who');
            who.append(this.el('i', 'fs-battle-dot'));
            who.append(this.el('span', 'fs-battle-name', side.name));
            who.append(this.el('span', 'fs-battle-role', side.side === 'attacker' ? 'атакует' : 'держит'));
            row.append(who);
            // Open cards stay visible through the battle score after they leave
            // the hand. A face-down card is only a marker: its name is secret.
            const playedCards = Array.isArray(side.cards) ? side.cards : [];
            if (playedCards.length || side.closed) {
                const playedRow = this.el('div', 'fs-battle-played');
                for (const playedCard of playedCards) {
                    if (!playedCard) continue;
                    const name = String(playedCard.name || 'Боевая карта');
                    const badge = this.el('button', 'fs-battle-played-card');
                    badge.type = 'button';
                    badge.append(this.el('span', 'fs-battle-played-name', name));
                    const icons = this.el('span', 'fs-card-icons');
                    const values = playedCard.icons || {};
                    if (this.appendCubeIcons(icons, values)) badge.append(icons);
                    const labels = { att: 'атака', def: 'оборона', morale: 'мораль' };
                    const summary = ['att', 'def', 'morale']
                        .filter(kind => Number(values[kind]) > 0)
                        .map(kind => labels[kind] + ': ' + Number(values[kind]));
                    const detail = playedCard.detail || {};
                    const print = [detail.general, detail.unit, detail.text].filter(Boolean).join(' ');
                    badge.title = [name].concat(summary, print ? [print] : []).join(' · ');
                    badge.setAttribute('aria-label', 'Открыть полную информацию карты «' + name + '»'
                        + (print ? '. ' + print : ''));
                    this.bindPeek(badge, Object.assign({}, detail, {
                        kind: playedCard.valuesOnly ? 'БОЕВАЯ КАРТА · ТОЛЬКО ЗНАЧКИ' : 'БОЕВАЯ КАРТА · ОТКРЫТА',
                        name,
                        icons: detail.icons || values,
                        okLabel: playedCard.valuesOnly ? 'Применены только значки карты' : 'Карта открыта в этом бою',
                    }));
                    playedRow.append(badge);
                }
                if (side.closed) {
                    const closed = this.el('span', 'fs-battle-chip is-closed');
                    closed.title = 'Выбранная боевая карта лежит рубашкой вверх';
                    closed.setAttribute('aria-label', closed.title);
                    closed.append(this.iconEl('ui.card'), this.el('span', '', 'карта закрыта'));
                    playedRow.append(closed);
                }
                if (playedRow.childNodes.length) row.append(playedRow);
            }
            // Attack and defence come from dice, tokens and cards. Morale has
            // no tokens: it comes from dice, cards, and the printed morale of
            // unrouted units, reinforcements and bastions.
            const lines = this.el('div', 'fs-battle-lines');
            const parts = side.parts || {};
            for (const kind of ['att', 'def', 'morale']) {
                const p = parts[kind] || { dice: 0, tokens: 0, cards: 0, units: 0, total: 0 };
                const line = this.el('div', 'fs-battle-line is-' + kind);
                const sum = this.el('span', 'fs-battle-line-sum');
                const part = (icon, n, title) => {
                    const s = this.el('span', 'fs-battle-part');
                    s.append(this.iconEl(icon), this.el('b', '', String(n)));
                    s.title = title;
                    return s;
                };
                const cells = [part('die.' + kind, p.dice, 'С кубиков')];
                if (kind !== 'morale') cells.push(part('token.' + kind, p.tokens, 'С жетонов'));
                cells.push(part('ui.card', p.cards, 'С карт'));
                if (kind === 'morale') cells.push(part('mark.ground', p.units || 0, 'С отрядов и бастионов'));
                cells.forEach((cell, i) => {
                    if (i) sum.append(this.el('span', 'fs-battle-plus', '+'));
                    sum.append(cell);
                });
                line.append(this.iconEl('icon.' + kind, 'fs-battle-line-icon'), sum,
                    this.el('b', 'fs-battle-line-total', String(p.total)));
                lines.append(line);
            }
            row.append(lines);
            // The totals of the side.
            const totals = this.el('div', 'fs-battle-totals');
            const values = side.values || { att: 0, def: 0, morale: 0 };
            for (const [kind, value] of [['att', values.att], ['def', values.def], ['morale', values.morale]]) {
                const total = this.el('span', 'fs-battle-total is-' + kind);
                total.append(this.iconEl('icon.' + kind), this.el('b', '', String(value)));
                totals.append(total);
            }
            row.append(totals);
            // Who hurts whom at the current values: the damage this side
            // deals to its opponent, and the damage it suffers itself.
            const deal = this.el('div', 'fs-battle-deal');
            deal.append(this.iconEl('mark.damage', 'fs-battle-deal-icon'));
            deal.append(this.el('span', '', 'сопернику '));
            deal.append(this.el('b', '', String(side.deals || 0)));
            deal.append(this.el('span', 'fs-battle-deal-take', 'получит ' + String(side.takes || 0)));
            row.append(deal);
            // The card of the opponent the player peeked at this round.
            if (side.peeked) {
                const seen = this.el('div', 'fs-battle-peek');
                seen.append(this.iconEl('ui.card', 'fs-battle-peek-icon'));
                seen.append(this.el('span', 'fs-battle-peek-label', 'подсмотрено'));
                seen.append(this.el('b', 'fs-battle-peek-name', side.peeked.name));
                row.append(seen);
            }
            sides.append(row);
        }
        card.append(sides);
        // The damage of the moment: the pieces that take it are picked on the board.
        if (battle.damage) {
            const dmg = this.el('div', 'fs-battle-damage');
            const line = this.el('div', 'fs-battle-damage-line');
            line.append(this.iconEl('mark.damage', 'fs-battle-damage-icon'));
            line.append(this.el('b', '', String(battle.damage.total)));
            if (battle.damage.total) {
                line.append(this.el('span', 'fs-battle-left' + (battle.damage.left ? ' is-open' : ''), 'осталось ' + battle.damage.left));
                if (battle.damage.discarded) line.append(this.el('span', 'fs-battle-left', 'потеряно ' + battle.damage.discarded));
            }
            dmg.append(line);
            for (const row of battle.damage.rows || []) {
                const item = this.el('div', 'fs-battle-target'
                    + (row.destroyed ? ' is-dead' : row.demoralised ? ' is-routed' : row.selected ? ' is-picked' : ''));
                const targetIcon = row.kind === 'structure' ? 'mark.bastion'
                    : (this.actionIcon(row) || (row.type === 'ship' ? 'mark.ship' : 'mark.ground'));
                item.append(this.iconEl(targetIcon, 'fs-battle-target-icon'));
                item.append(this.el('span', 'fs-battle-target-name', row.name));
                item.append(this.el('span', 'fs-battle-target-health', String(row.health)));
                if (row.first) item.append(this.el('span', 'fs-battle-target-state', 'первым'));
                if (row.take) item.append(this.el('span', 'fs-battle-target-take', '−' + row.take));
                if (row.destroyed) item.append(this.el('span', 'fs-battle-target-state', 'уничтожен'));
                else if (row.demoralised) item.append(this.el('span', 'fs-battle-target-state', 'деморализован'));
                dmg.append(item);
            }
            card.append(dmg);
        }
        return card;
    },

    // The hand of the battle at the bottom of the screen: the cards themselves —
    // the name, the cubes and the rules, in real type, with no markup and no words
    // for the cubes. A click plays the card; a card is never skipped.
    renderBattleHand(hand) {
        if (!hand || !hand.length) return null;
        // A card effect can temporarily draw two extra cards; leave all of them reachable.
        const bar = this.el('section', 'fs-battle-hand' + (this.altZoom ? ' is-alt' : '') + (hand.length > 5 ? ' has-extra' : ''));
        // The narrow-screen hover preview uses each card's position in the row.
        bar.style.setProperty('--fs-hand-count', String(hand.length));
        const cards = this.el('div', 'fs-battle-cards');
        for (let i = 0; i < hand.length; i++) {
            const item = hand[i];
            const card = this.el('button', 'fs-battle-card' + (item.playable ? ' is-playable' : ' is-closed'));
            card.style.setProperty('--fs-card-index', String(i));
            card.type = 'button';
            if (item.count > 1) card.append(this.el('span', 'fs-battle-card-count', '×' + item.count));
            const top = this.el('div', 'fs-battle-card-top');
            top.append(this.el('span', 'fs-battle-card-name', item.name));
            card.append(top);
            const art = this.cardArt(item.name);
            if (art) {
                const img = this.el('img', 'fs-battle-card-art');
                img.src = art; img.alt = ''; img.loading = 'lazy'; img.draggable = false;
                card.append(img);
            }
            const icons = this.el('div', 'fs-card-icons');
            if (this.appendCubeIcons(icons, item.icons)) card.append(icons);
            if (item.general || item.unit) {
                const zones = this.el('div', 'fs-battle-card-text fs-card-zones');
                this.appendCardZones(zones, item.general, item.unit);
                card.append(zones);
            } else if (item.text) {
                card.append(this.richText(item.text, 'fs-battle-card-text'));
            }
            // no «Разыграть» label — the card itself is the button.
            else card.disabled = true;
            if (item.pairPicked) card.classList.add('is-pair-picked');
            card.addEventListener('click', () => {
                if (item.onClick) { item.onClick(); return; }
                if (!item.playable) return;
                if (this.onHandPlay) this.onHandPlay(item);
            });
            cards.append(card);
        }
        bar.append(cards);
        return bar;
    },

    // --- the strategize order: the upgrade sections of the panel --------------

    // The compact rows of every purchasable card of a faction. Locked cards are
    // never hidden — they wear a less saturated background and say why.
    // The names in a player's combat deck, as the client is allowed to see them:
    // the server sends the sorted list to the owner only. Others fall back to
    // nothing — their deck is hidden information.
    combatDeckKnown(p, own) {
        if (p && Array.isArray(p.decksCombatKnown)) return p.decksCombatKnown;
        if (!own) return [];
        const f = p && p.faction;
        const starter = FS_CATALOG.baseCombatCards(f);
        const out = [];
        for (const c of starter) { out.push(c.name); out.push(c.name); }
        return out;
    },

    // A choice of cards prints EVERY card in full: the title, level and cost,
    // storm arrows, combat cubes, both printed text zones and the effect. A
    // list of names and a hover title are not information a player can use.
    renderCardChoices(input) {
        // Setup panels package their cards as { title, choices }, while combat
        // and event panels pass an array with an optional .title property.
        // Normalize both shapes here so a private Blitz draft is not silently
        // rendered as an empty panel.
        const choices = Array.isArray(input) ? input
            : (input && Array.isArray(input.choices) ? input.choices : []);
        const title = input && input.title || choices.title;
        if (!choices.length) return null;
        const wrap = this.el('section', 'fs-card-choices');
        if (title) wrap.append(this.el('div', 'fs-eyebrow', title));
        const list = this.el('div', 'fs-card-choices-list');
        for (const choice of choices) {
            const d = choice.detail || {};
            const card = this.el(choice.onClick ? 'button' : 'div',
                'fs-card-choice' + (choice.selected ? ' is-selected' : ''));
            if (choice.onClick) {
                card.type = 'button';
                card.setAttribute('aria-pressed', choice.selected ? 'true' : 'false');
                card.addEventListener('click', choice.onClick);
            }
            card.append(this.el('div', 'fs-card-choice-kind', d.kind || 'КАРТА'));
            card.append(this.el('div', 'fs-card-choice-name', d.name || choice.name || ''));
            const meta = this.el('div', 'fs-card-choice-meta');
            if (d.kl != null) meta.append(this.el('span', '', 'КЛ ' + d.kl));
            if (d.cost != null) meta.append(this.el('span', '', d.cost + ' материя'));
            if (d.order) meta.append(this.el('span', '', 'Приказ: ' + d.order));
            if (choice.count) meta.append(this.el('span', '', choice.count + '× в колоде'));
            if (meta.childNodes.length) card.append(meta);
            if (d.storm && d.storm.length) {
                const storm = this.el('div', 'fs-card-choice-storm');
                storm.append(this.el('span', '', 'Сдвиг шторма: '));
                for (const badge of this.stormIcons(d.storm)) {
                    storm.append(this.iconEl(badge.icon, 'fs-card-choice-ico'));
                    storm.append(this.el('span', '', badge.label));
                }
                card.append(storm);
            }
            if (d.icons) {
                const cubes = this.el('div', 'fs-card-icons');
                if (this.appendCubeIcons(cubes, d.icons)) card.append(cubes);
            }
            if (d.general || d.unit) {
                const zones = this.el('div', 'fs-card-choice-zones');
                this.appendCardZones(zones, d.general, d.unit);
                card.append(zones);
            }
            if (d.text) card.append(this.richText(d.text, 'fs-card-choice-text'));
            if (!d.general && !d.unit && !d.text && choice.hint) {
                card.append(this.el('div', 'fs-card-choice-text', choice.hint));
            }
            // A note says what will happen to the card (resolved on the spot,
            // discarded without effect, replaced pair); it is not printed rules.
            if (choice.note) card.append(this.el('div', 'fs-card-choice-note'
                + (choice.noteWarn ? ' is-warn' : ''), choice.note));
            if (choice.onClick) card.append(this.el('div', 'fs-card-choice-pick', 'Выбрать'));
            list.append(card);
        }
        wrap.append(list);
        return wrap;
    },

    renderUpgrades(sections) {
        if (!sections) return null;
        const wrap = this.el('div', 'fs-upgrades');
        const groups = [['combat', 'Боевые улучшения'], ['order', 'Улучшения приказа']];
        const ORDER_ICONS = { advance: 'order.advance', deploy: 'order.deploy', strategize: 'order.strategize', dominate: 'order.dominate', orbital: 'ui.storm' };
        for (const [key, title] of groups) {
            const rows = sections[key] || [];
            if (!rows.length) continue;
            wrap.append(this.el('div', 'fs-upgrade-sec-title', title));
            const list = this.el('div', 'fs-upgrade-list');
            for (const r of rows) {
                const row = this.el('button', 'fs-upgrade-row'
                    + (r.locked ? ' is-locked' : '')
                    + (r.owned ? ' is-owned' : '')
                    + (r.selected ? ' is-selected' : ''));
                row.type = 'button';
                row.setAttribute('aria-pressed', r.selected ? 'true' : 'false');
                row.title = (r.reason ? r.reason + '\n' : '') + (r.text || '');
                const ico = this.el('span', 'fs-upgrade-ico');
                if (key === 'combat') {
                    if (!this.appendCubeIcons(ico, r.icons)) ico.append(this.iconEl('ui.die'));
                } else {
                    ico.append(this.iconEl(ORDER_ICONS[r.order] || 'order.event'));
                }
                row.append(ico);
                const main = this.el('span', 'fs-upgrade-main');
                main.append(this.el('span', 'fs-upgrade-name', r.name));
                const meta = this.el('span', 'fs-upgrade-meta');
                meta.append(this.iconEl('ui.die', 'fs-upgrade-meta-ico'));
                meta.append(this.el('span', '', 'КЛ ' + (r.kl != null ? r.kl : 0)));
                meta.append(this.iconEl('asset.materiel', 'fs-upgrade-meta-ico'));
                meta.append(this.el('span', '', String(r.cost != null ? r.cost : 0)));
                if (r.reason) meta.append(this.el('span', 'fs-upgrade-reason', r.reason));
                main.append(meta);
                row.append(main);
                const right = this.el('span', 'fs-upgrade-right');
                if (r.owned) right.append(this.el('span', 'fs-upgrade-tag', 'У вас'));
                else if (r.locked) right.append(this.iconEl('ui.close', 'fs-upgrade-lock'));
                else right.append(this.iconEl('ui.next', 'fs-upgrade-go'));
                row.append(right);
                row.addEventListener('click', () => { if (r.onClick) r.onClick(); });
                list.append(row);
            }
            wrap.append(list);
        }
        return wrap;
    },

    // The buttons stacked in the bottom-left corner: the confirmations of the
    // two purchases of the strategize order and the way to end it.
    renderLeftActions(list) {
        if (!list || !list.length) return null;
        const stack = this.el('div', 'fs-left-actions');
        for (const a of list) {
            const button = this.el('button', 'fs-left-btn' + (a.kind ? ' is-' + a.kind : '') + (a.enabled === false ? ' is-disabled' : ''));
            button.type = 'button';
            button.disabled = a.enabled === false;
            if (a.icon) button.append(this.iconEl(a.icon, 'fs-left-btn-icon'));
            button.append(this.el('span', 'fs-left-btn-label', a.label || ''));
            button.addEventListener('click', () => {
                if (a.enabled !== false && a.onClick) a.onClick();
            });
            stack.append(button);
        }
        return stack;
    },

    // The artwork cut out of the tabletop card, if the scan has one.
    cardArt(name) {
        return (typeof FS_CARD_ART !== 'undefined' && FS_CARD_ART[name]) || null;
    },

    // The big card slightly to the left of the main panel: the icons and the
    // full print of the card, never a squeeze of letters.
    renderCardPreview(item) {
        if (!item) return null;
        const wrap = this.el('div', 'fs-card-preview');
        wrap.append(this.el('div', 'fs-card-preview-kind', item.kind || ''));
        wrap.append(this.el('div', 'fs-card-preview-name', item.name || ''));
        const art = this.cardArt(item.name);
        if (art) {
            const img = this.el('img', 'fs-card-preview-art');
            img.src = art; img.alt = ''; img.loading = 'lazy'; img.draggable = false;
            wrap.append(img);
        }
        if (item.kl != null || item.cost != null) {
            const meta = this.el('div', 'fs-card-preview-meta');
            if (item.kl != null) {
                meta.append(this.iconEl('ui.die', 'fs-card-preview-meta-ico'));
                meta.append(this.el('span', '', 'КЛ ' + item.kl));
            }
            if (item.cost != null) {
                meta.append(this.iconEl('asset.materiel', 'fs-card-preview-meta-ico'));
                meta.append(this.el('span', '', String(item.cost) + ' материя'));
            }
            wrap.append(meta);
        }
        if (item.storm && item.storm.length) {
            const row = this.el('div', 'fs-card-preview-storm');
            row.append(this.el('span', 'fs-card-preview-storm-label', 'Сдвиг шторма'));
            for (const badge of this.stormIcons(item.storm)) row.append(this.iconEl(badge.icon, 'fs-card-preview-storm-ico'));
            wrap.append(row);
        }
        if (item.icons) {
            const icons = this.el('div', 'fs-card-icons fs-card-preview-cubes');
            if (this.appendCubeIcons(icons, item.icons)) wrap.append(icons);
        }
        if (item.general || item.unit) {
            const zones = this.el('div', 'fs-card-preview-zones');
            this.appendCardZones(zones, item.general, item.unit);
            wrap.append(zones);
        } else if (item.text) {
            wrap.append(this.richText(item.text, 'fs-card-preview-text'));
        }
        if (item.locked) {
            const lock = this.el('div', 'fs-card-preview-lock');
            lock.append(this.iconEl('ui.close', 'fs-card-preview-lock-ico'));
            lock.append(this.el('span', '', item.reason || 'Сейчас недоступна'));
            wrap.append(lock);
        } else {
            const ok = this.el('div', 'fs-card-preview-ok');
            ok.append(this.iconEl('ui.check', 'fs-card-preview-ok-ico'));
            ok.append(this.el('span', '', item.okLabel || (item.owned ? 'Уже есть' : 'Можно купить')));
            wrap.append(ok);
        }
        return wrap;
    },

    // The confirmation of the refresh: the event card, big and centred, with a
    // yes/no under it. «Разыграть событие» must show what is being played —
    // never resolve silently.
    showEventConfirm(item, onConfirm) {
        this.hideEventConfirm();
        const root = this.modernRoot;
        if (!root || !root.append || !item) return;
        const overlay = this.el('div', 'fs-event-overlay');
        const modal = this.el('section', 'fs-event-modal');
        const face = this.renderCardPreview(Object.assign({ okLabel: 'Карта события' }, item));
        if (face) modal.append(face);
        const buttons = this.el('div', 'fs-event-modal-actions');
        const cancel = this.el('button', 'fs-secondary'); cancel.type = 'button';
        cancel.textContent = 'Отмена';
        const go = this.el('button', 'fs-primary fs-event-modal-confirm'); go.type = 'button';
        go.append(this.iconEl('ui.check', 'fs-primary-icon'), this.el('span', '', item.confirmLabel || 'Разыграть событие'));
        cancel.addEventListener('click', () => this.hideEventConfirm());
        go.addEventListener('click', () => { this.hideEventConfirm(); if (onConfirm) onConfirm(); });
        overlay.addEventListener('click', e => { if (e.target === overlay) this.hideEventConfirm(); });
        buttons.append(cancel, go);
        modal.append(buttons);
        overlay.append(modal);
        root.append(overlay);
        this.eventOverlay = overlay;
    },
    hideEventConfirm() {
        if (this.eventOverlay) { this.eventOverlay.remove(); this.eventOverlay = null; }
    },

    // The owned tokens at a glance:     // The owned tokens at a glance: "2× Кузница", "0× Подкрепление" — the zeros
    // stay in the list so one look says what is missing.
    renderTokens(tokens) {
        if (!tokens || !tokens.length) return null;
        const card = this.el('section', 'fs-tokens');
        card.append(this.el('div', 'fs-eyebrow', 'Ваши жетоны'));
        const strip = this.el('div', 'fs-tokens-strip');
        for (const token of tokens) {
            const count = Number(token.count) || 0;
            const item = this.el('span', 'fs-token' + (count ? '' : ' is-zero'));
            item.title = token.label || '';
            item.append(this.iconEl(this.actionIcon(token) || 'icon.any', 'fs-token-ico'));
            item.append(this.el('b', 'fs-token-num', String(count)));
            strip.append(item);
        }
        card.append(strip);
        return card;
    },

    // The choice of the moment: the token or the card that is played now.
    renderHand(hand, title) {
        if (!hand || !hand.length) return null;
        const card = this.el('section', 'fs-hand');
        card.append(this.el('div', 'fs-eyebrow', title || 'Выберите жетон'));
        for (const item of hand) {
            const button = this.el('button', 'fs-hand-card' + (item.selected ? ' is-selected' : '')); button.type = 'button';
            if (item.hint) button.title = item.hint;
            button.append(this.iconEl(this.actionIcon(item) || 'ui.card', 'fs-hand-icon'));
            button.append(this.el('span', 'fs-hand-count', (Number(item.count) || 1) + '×'));
            const text = this.el('span', 'fs-hand-text');
            text.append(this.el('span', 'fs-hand-name', item.label));
            if (item.kind) text.append(this.el('span', 'fs-hand-kind', item.kind));
            button.append(text);
            button.addEventListener('click', () => item.onClick && item.onClick());
            card.append(button);
        }
        return card;
    },

    // What the mouse has picked on the board.
    renderSelection(selection) {
        if (!selection) return null;
        const card = this.el('section', 'fs-selection');
        card.append(this.el('span', 'fs-selection-count', (selection.count || 0) + '×'));
        const text = this.el('span', 'fs-selection-text');
        text.append(this.el('strong', '', selection.title || 'Отряды выбраны'));
        if (selection.hint) text.append(this.el('span', 'fs-selection-hint', selection.hint));
        card.append(text);
        return card;
    },

    // --- the plaques that float over the board ------------------------------
    // The confirmation never hides in the panel: it appears above the system the
    // player is looking at, where the finger or the pointer already is.

    setPlaque(info) {
        this.plaqueInfo = info;
        this.renderPlaque();
    },

    movePlaque(x, y) {
        const el = this.plaqueEl;
        if (!el || !el.style) return;
        if (!Number.isFinite(x) || !Number.isFinite(y)) return;
        el.style.left = Math.round(x) + 'px';
        el.style.top = Math.round(y) + 'px';
    },

    renderPlaque() {
        if (!this.modernRoot) return;
        if (this.plaqueEl) {
            if (typeof this.plaqueEl.remove === 'function') this.plaqueEl.remove();
            this.plaqueEl = null;
        }
        const info = this.plaqueInfo;
        if (!info || !this.modernRoot.append) return;
        const el = this.el('div', 'fs-plaque' + (info.ok === false ? ' is-blocked' : '') + (info.top ? ' is-top' : ''));
        const text = this.el('div', 'fs-plaque-text');
        if (info.kicker) text.append(this.el('span', 'fs-plaque-kicker', info.kicker));
        text.append(this.el('strong', 'fs-plaque-title', info.title || ''));
        if (info.hint) text.append(this.el('span', 'fs-plaque-hint', info.hint));
        el.append(text);
        for (const action of info.actions || []) {
            const button = this.el('button', 'fs-plaque-btn' + (action.primary ? ' is-primary' : '')); button.type = 'button';
            button.append(this.iconEl(action.icon || 'ui.check', 'fs-plaque-btn-icon'), this.el('span', '', action.label));
            button.addEventListener('click', () => action.onClick && action.onClick());
            el.append(button);
        }
        this.modernRoot.append(el);
        this.plaqueEl = el;
        this.movePlaque(info.x || 0, info.y || 0);
    },

    // A readable miniature of the four sectors, in the same orientation as the board.
    tilePreview(tile) {
        const wrap = this.el('div', 'fs-tile-preview');
        const title = this.el('div', 'fs-tile-preview-title');
        title.append(this.el('span', '', 'Система ' + tile.id));
        if (tile.home) title.append(this.el('span', 'fs-tile-home', 'Родная'));
        wrap.append(title);
        const grid = this.el('div', 'fs-tile-grid');
        // The same symbols as on the planets and in the player inventory.
        const assets = {
            forge: ['asset.forge', 'Кузница'], cache: ['asset.cache', 'Запасы'],
            reinforcement: ['order.event', 'Подкрепление'], prosperity: ['asset.prosperity', 'Процветание'],
        };
        const symbol = (name, cls, label) => {
            const icon = this.iconEl(name, cls);
            icon.title = label;
            icon.setAttribute('role', 'img');
            icon.setAttribute('aria-label', label);
            return icon;
        };
        const stat = (name, label, value) => {
            const chip = this.el('span', 'fs-tile-stat');
            chip.title = label + ': ' + value;
            chip.append(symbol(name, 'fs-tile-stat-icon', label), this.el('b', '', String(value)));
            return chip;
        };
        for (const pos of ['TL', 'TR', 'BL', 'BR']) {
            const area = tile.areas.find(a => a.pos === pos);
            const world = area && area.world;
            const sector = this.el('div', 'fs-tile-sector' + (world ? ' is-world' : ' is-void'));
            if (world) {
                const info = this.el('div', 'fs-tile-world-info');
                info.append(this.el('strong', '', world.name));
                const stats = this.el('span', 'fs-tile-stats');
                stats.append(stat('asset.materiel', 'Материя', world.materiel || 0), stat('mark.skull', 'Вместимость', world.capacity));
                info.append(stats);
                if (world.assets && world.assets.length) {
                    const resources = this.el('span', 'fs-tile-assets');
                    for (const asset of world.assets) {
                        const [icon, label] = assets[asset] || ['?', asset];
                        resources.append(symbol(icon, 'fs-tile-asset-icon', label));
                    }
                    info.append(resources);
                }
                sector.append(info);
            } else {
                const name = this.el('span', 'fs-tile-void');
                const icon = this.iconEl('mark.void', 'fs-tile-void-icon');
                icon.setAttribute('aria-hidden', 'true');
                name.append(icon, this.el('span', '', 'Пустота'));
                sector.append(name);
            }
            grid.append(sector);
        }
        wrap.append(grid);
        return wrap;
    },

    statusError(text) { return /ошиб|связи|нет связи|нельзя|не удалось/i.test(text || ''); },

    renderModernLobby() {
        const root = this.modernRoot, info = this.currentLobby;
        if (!root || !info) return;
        const overlay = this.el('div', 'fs-overlay' + (info.mode === 'models' || info.mode === 'planets' || info.mode === 'icons' ? ' is-stage-mode' : ''));
        // In the tuner the card docks to the edge: the 3D stage of facing
        // rows stays visible and orbitable beside it.
        const card = this.el('section', 'fs-lobby' + (info.mode === 'models' || info.mode === 'icons' ? ' is-tuner' : info.mode === 'planets' ? ' is-planets' : ''));
        const hero = this.el('div', 'fs-lobby-hero');
        hero.append(this.el('div', 'fs-lobby-kicker', 'Стратегическая игра · 2–4 игрока · командами 2×2 · «Коалиция» до восьми'));
        hero.append(this.el('h1', 'fs-lobby-title', 'Forbidden Stars'));
        hero.append(this.el('div', 'fs-lobby-subtitle', 'Выберите фракцию и вступите в борьбу за сектора галактики.'));
        const meta = this.el('div', 'fs-lobby-meta'); meta.append(this.el('span', 'fs-room-code', info.code || '…'));
        const copy = this.el('button', 'fs-copy-link');
        copy.append(this.iconEl('ui.card'), this.el('span', '', ' Скопировать ссылку для друзей'));
        copy.addEventListener('click', async () => {
            const link = info.link || location.href;
            if (await fsCopyText(link)) {
                const mark = this.el('span', '', ' Ссылка скопирована');
                copy.textContent = '';
                copy.append(this.iconEl('ui.check'), mark);
            } else {
                // The clipboard did not work (a plain-HTTP LAN page): show the link
                // right on the button so it can be copied by hand.
                copy.textContent = link;
            }
        });
        meta.append(copy); hero.append(meta); card.append(hero);
        const body = this.el('div', 'fs-lobby-body'); const top = this.el('div', 'fs-lobby-topline');
        top.append(this.el('h3', '', !info.faction ? 'Выберите фракцию'
            : info.ready ? 'Вы готовы — ждём остальных' : 'Ваша фракция выбрана'));
        const nameField = this.el('label', 'fs-name-field', 'Имя игрока'); const input = this.el('input'); input.maxLength = 24; input.value = info.name || ''; input.placeholder = 'Например, Командор';
        input.addEventListener('change', () => info.onName && info.onName(input.value.trim()));
        input.addEventListener('keydown', e => { if (e.key === 'Enter') input.blur(); });
        nameField.append(input); top.append(nameField); body.append(top);
        // The seats of the room. This seat is matched by its public id (two
        // friends may well share a name); the role mark says who is the host,
        // who is ready and who has dropped off the network.
        const lobbyPlayers = (info.players || []).map(p => {
            if (p.randomFaction) return Object.assign({}, p, {
                name: 'Бот', faction: '', persona: undefined, line: undefined, palette: null,
            });
            if (p.randomPersona) return Object.assign({}, p, { persona: undefined, line: undefined });
            return p;
        });
        const isMe = p => !p.bot && (info.me ? p.id === info.me : p.name === info.name);
        const offline = p => p.online === false && !p.bot;
        // The paint of every seat as the game will show it: the second player
        // of one faction gets another colour unless he painted his army himself.
        // A team game paints the table by teams: the picks of the seats decide the shades.
        const lobbyTeams = [];
        if (info.teams) for (const p of lobbyPlayers) if (Number.isInteger(p.team)) lobbyTeams[p.seat] = p.team;
        const primaries = FS_CATALOG.autoPrimaries(lobbyPlayers, info.teams ? lobbyTeams : undefined);
        const me = lobbyPlayers.find(isMe) || null;
        const players = this.el('div', 'fs-lobby-players');
        lobbyPlayers.forEach(p => {
            const chip = this.el('div', 'fs-lobby-player' + (isMe(p) ? ' is-me' : '') + (offline(p) ? ' is-offline' : ''));
            chip.style.setProperty('--player-color', primaries.get(p.seat) || this.factionColor(p.faction));
            const parts = [p.name, p.randomFaction ? '🎲 случайная фракция' : p.faction ? this.factionName(p.faction) : 'выбирает фракцию'];
            if (p.bot) parts.push('бот');
            else if (info.host && p.id === info.host) parts.push('хозяин');
            else if (p.faction) parts.push(p.ready ? 'готов' : 'не готов');
            if (offline(p)) parts.push('не в сети');
            chip.append(this.el('i', 'fs-player-dot'), this.el('span', '', parts.join(' · ')));
            // «2×2»: the team of the seat, in the colour of the team.
            if (info.teams && Number.isInteger(p.team) && p.team >= 0 && p.team < Teams.LETTERS.length) chip.append(this.teamTag(p.team));
            if (p.palette && p.palette.primary) { const sw = this.el('span', 'fs-pal-swatches'); for (const c of [p.palette.primary, p.palette.secondary1, p.palette.secondary2]) { const s = this.el('i'); s.style.background = c || '#888'; sw.append(s); } chip.append(sw); }
            // A fixed, explicitly chosen persona shows its tactical hint. A
            // random persona is masked in the lobby and stays masked in-game;
            // random-faction bots also hide their name and faction until start.
            if (p.bot) {
                if (p.randomFaction) chip.append(this.el('span', 'fs-bot-line', 'Случайные фракция и личность; личность останется тайной и в партии.'));
                else if (p.randomPersona) chip.append(this.el('span', 'fs-bot-line', 'Личность выбрана случайно и останется тайной; тактику покажут ходы.'));
                else if (p.line) chip.append(this.el('span', 'fs-bot-line', p.line));
                const persona = p.randomPersona ? null : ((info.bots || {}).personas || []).find(x => x.id === p.persona);
                const level = ((info.bots || {}).levels || []).find(x => x.id === p.level);
                const personaLabel = p.randomPersona ? 'случайная личность' : persona && persona.name.toLowerCase();
                if (personaLabel || level) {
                    const tag = this.el('span', 'fs-bot-tag', [personaLabel, level && level.name.toLowerCase()].filter(Boolean).join(' · '));
                    if (persona) tag.title = persona.name + ' — ' + persona.text;
                    else if (p.randomPersona) tag.title = 'Личность бота не показывается ни в лобби, ни во время партии.';
                    chip.append(tag);
                }
                if (info.isHost) chip.append(this.renderBotMenu(p, info));
            }
            // The host clears a seat whose player closed the tab: otherwise the
            // silent seat would keep the party from starting. A bot is removed
            // the same way.
            if (info.isHost && (p.bot || offline(p)) && !isMe(p)) {
                const kick = this.el('button', 'fs-kick', 'убрать');
                kick.type = 'button';
                kick.title = p.bot ? 'Убрать бота из комнаты' : 'Убрать отключившегося игрока из комнаты';
                kick.addEventListener('click', () => info.onKick && info.onKick(p.id));
                chip.append(kick);
            }
            players.append(chip);
        });
        // «Добавить бота»: the host fills the empty seats with bots — one
        // person may play a whole party against one to three of them.
        if (info.isHost && info.mode === 'game' && lobbyPlayers.length < (info.maxSeats || 4)) {
            const add = this.el('button', 'fs-add-bot');
            add.type = 'button';
            add.append(this.el('span', '', '+ Добавить бота'));
            add.title = 'Бот займёт свободное место: фракция, характер и сложность настраиваются';
            add.addEventListener('click', () => info.onAddBot && info.onAddBot());
            players.append(add);
        }
        body.append(players);
        const factionHead = this.el('div', 'fs-faction-head');
        factionHead.append(this.el('h4', 'fs-faction-head-title', 'Фракции'));
        body.append(factionHead);
        const grid = this.el('div', 'fs-faction-grid');
        (info.factions || []).forEach((f, i) => {
            // A faction taken by somebody else stays open: several players may
            // play one faction, the tile only says who else has it.
            const others = lobbyPlayers.filter(p => p.faction === f.id && !isMe(p)).map(p => p.name);
            const mine = info.faction === f.id;
            const button = this.el('button', 'fs-faction' + (mine ? ' is-selected' : '') + (others.length ? ' is-shared' : ''));
            button.type = 'button'; button.style.setProperty('--faction-color', f.color || this.factionColor(f.id));
            button.title = this.factionBriefs[f.id] || '';
            // The same printed crest as on the faction's tokens and cards: a
            // letter in a circle told the players nothing about the army.
            const crest = this.iconEl(typeof FSIcons !== 'undefined' ? FSIcons.factionSigil(f.id) : '', 'fs-faction-crest');
            // The crest opens the same dossier as the in-game participant pill;
            // the tile itself keeps its original «choose this faction» action.
            crest.classList.add('is-clickable');
            crest.setAttribute('role', 'button');
            crest.setAttribute('tabindex', '0');
            crest.setAttribute('aria-label', 'Отряды и способность, стартовая колода и события фракции ' + (f.name || f.id));
            crest.title = 'Отряды и способность, стартовая колода и события фракции ' + (f.name || f.id);
            const openDossier = ev => {
                if (ev && ev.stopPropagation) ev.stopPropagation();
                if (ev && ev.preventDefault) ev.preventDefault();
                this.lobbyFactionId = f.id;
                this.factionSeat = 0;
                this.drawerTab = 'faction';
                this.drawerMounted = false;
                this.refreshDrawer();
            };
            crest.addEventListener('click', openDossier);
            crest.addEventListener('keydown', ev => {
                if (ev && (ev.key === 'Enter' || ev.key === ' ')) openDossier(ev);
            });
            // A ready player has locked his choice; the grid says so instead of
            // silently ignoring the click.
            const state = mine ? (info.ready ? 'Выбрана вами · готов' : 'Выбрана вами') + (others.length ? ' · и ' + others.join(', ') : '')
                : info.ready ? 'Смена фракции снимет готовность'
                : others.length ? 'Выбрана: ' + others.join(', ') + ' · можно тоже' : 'Нажмите, чтобы выбрать';
            const copyName = this.el('span', 'fs-faction-name', f.name || f.id); copyName.append(this.el('span', 'fs-faction-state', state));
            button.append(crest, copyName);
            // A magnifier on the tile itself: it opens the same dossier as the
            // in-game participant pill, without choosing the army underneath.
            const ask = this.el('span', 'fs-faction-ask');
            ask.setAttribute('role', 'button');
            ask.setAttribute('tabindex', '0');
            ask.setAttribute('aria-label', 'Отряды и способность, стартовая колода и события фракции ' + (f.name || f.id));
            ask.title = 'Отряды и способность, стартовая колода и события фракции ' + (f.name || f.id);
            ask.append(this.iconEl(typeof FSIcons !== 'undefined' ? 'ui.search' : ''));
            ask.addEventListener('click', openDossier);
            ask.addEventListener('keydown', ev => {
                if (ev && (ev.key === 'Enter' || ev.key === ' ')) openDossier(ev);
            });
            button.append(ask);
            button.addEventListener('click', () => info.onFaction && info.onFaction(f.id)); grid.append(button);
        });
        body.append(grid);
        // The army paint: the player picks one primary and two secondary colors;
        // they are spread over different parts of every model of his army.
        if (info.faction) {
            const twins = lobbyPlayers.filter(p => p.faction === info.faction && !isMe(p)).map(p => p.name);
            const auto = me ? this.palette(null, primaries.get(me.seat) || this.factionColor(info.faction)) : this.defaultPalette(info.faction);
            const cur = Object.assign(auto, info.palette || {});
            const row = this.el('div', 'fs-palette-row');
            row.append(this.el('span', 'fs-palette-title', 'Раскраска армии'));
            const fields = [
                ['primary', 'Основной'],
                ['secondary1', 'Доп. 1'],
                ['secondary2', 'Доп. 2'],
            ];
            for (const [key, label] of fields) {
                const cell = this.el('label', 'fs-palette-field');
                const input = this.el('input');
                input.type = 'color';
                input.value = cur[key] || '#888888';
                input.title = label;
                input.addEventListener('change', () => {
                    if (!info.onPalette) return;
                    cur[key] = input.value;
                    info.onPalette({ primary: cur.primary, secondary1: cur.secondary1, secondary2: cur.secondary2 });
                });
                cell.append(input, this.el('span', '', label));
                row.append(cell);
            }
            if (twins.length) {
                row.title = 'Фракцию играет ещё ' + twins.join(', ') + ': армиям даны разные цвета, чтобы их различать на доске. Цвета можно поменять.';
                row.append(this.el('span', 'fs-palette-note', 'Та же фракция у ' + twins.join(', ') + ' — вам даны другие цвета, чтобы армии различались на доске.'));
            }
            body.append(row);
        }
        // How to enter the game: the ordinary party or one of the two test modes.
        const modes = this.el('div', 'fs-mode-grid');
        (info.modes || []).forEach(m => {
            const button = this.el('button', 'fs-mode' + (info.mode === m.id ? ' is-selected' : ''));
            button.type = 'button';
            const text = this.el('div', 'fs-mode-text');
            text.append(this.el('strong', 'fs-mode-title', m.title));
            text.append(this.el('span', 'fs-mode-note', m.text));
            button.append(this.iconEl(m.icon || 'ui.card', 'fs-mode-icon'), text);
            button.addEventListener('click', () => info.onMode && info.onMode(m.id));
            modes.append(button);
        });
        body.append(modes);
        if (info.mode === 'battle' && info.battle) body.append(this.renderBattleSetup(info.battle, info));
        if (info.mode === 'models' && info.tuning) body.append(this.renderModelTuner(info.tuning));
        if (info.mode === 'planets' && info.planets) body.append(this.renderPlanetViewer(info));
        if (info.mode === 'icons' && info.icons) body.append(this.renderIconTuner(info.icons));
        if (info.mode === 'game') body.append(this.renderLobbyStart(info));
        if (info.mode === 'map' || info.mode === 'battle') {
            const start = this.el('button', 'fs-start-test');
            start.type = 'button';
            start.append(this.iconEl(info.mode === 'battle' ? 'mark.damage' : 'ui.card', 'fs-start-icon'));
            start.append(this.el('span', '', info.mode === 'battle'
                ? 'Начать бой (' + info.battle.total + ' отр. · ' + info.battle.deck + ' карт)'
                : 'Открыть готовую карту'));
            start.addEventListener('click', () => info.onStart && info.onStart());
            body.append(start);
        }
        if (info.status) body.append(this.el('div', 'fs-lobby-error', info.status));
        const foot = this.el('div', 'fs-lobby-foot', info.mode === 'game'
            ? 'Каждый выбирает фракцию и нажимает «Готов»; хозяин комнаты (первый вошедший) запускает партию кнопкой «Начать игру». Фракцию можно менять, пока игра не началась. Отправьте код комнаты друзьям.'
            : info.mode === 'models'
            ? 'На сцене за окном все отряды фракции стоят двумя рядами лицом к лицу, как в бою: верхний ряд смотрит «вниз», нижний — «вверх». Та сторона модели, что смотрит на противника, и есть передняя. Крутите модель, пока ряды не встанут правильно.'
            : info.mode === 'planets'
            ? 'Все планеты каталога лежат на сцене в порядке тайлов — каждая отрисована ровно как на игровой доске. Камера свободная: крутите и приближайте; в списке выше нажмите планету, чтобы подлететь к ней.'
            : 'Тест играется одним человеком: оба места за вами, интерфейс показывает, чей сейчас ход. Обновите страницу, чтобы вернуться к выбору режима.');
        body.append(foot);
        card.append(body); overlay.append(card); root.append(overlay);
        if (this.lobbyFactionId) {
            const lobbyPlayer = lobbyPlayers.find(p => p.faction === this.lobbyFactionId);
            const drawerState = this.lobbyFactionState(this.lobbyFactionId, lobbyPlayer);
            const drawer = drawerState && this.renderFactionDrawer(drawerState);
            if (drawer) root.append(drawer);
            else this.lobbyFactionId = null;
        }
        // Put the lobby back where it was: a settings change must not scroll
        // the faction list out from under the pointer.
        const keep = this.lobbyScrollTop || 0;
        if (keep) {
            body.scrollTop = keep;
            if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => { body.scrollTop = keep; });
        }
        if (this.pageScrollY && typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
            window.scrollTo(0, this.pageScrollY);
        }
    },

    // The short field manual of the twelve armies. Costs and command levels are
    // the same for everybody, so each note names the actual stat profile, the
    // starting force and the printed faction ability — the things that really
    // differ between the sheets. Numbers and abilities are taken from
    // docs/forbidden-stars/02-factions.md (and the generated FSData.js), not
    // from general Warhammer flavour.
    factionBriefs: {
        'имперская-гвардия': 'Пехота, которая держит мир числом, и тяжёлая техника, которая его отбивает. Гвардейцев можно держать до двенадцати — больше, чем любых других пехотинцев, — а огрины, танки и линкоры добавляют прочность и огонь. На приказе доминирования гвардия разворачивает у фабрики сразу несколько наземных отрядов со скидкой, поэтому ей важно удержать мир с фабрикой и накопить силы.',
        'некроны': 'Прочная армия, которая не столько бежит вперёд, сколько не даёт себя выбить. Воины при обычной цене имеют бой 2 и прочность 3, а высокие тиры дают ещё больше прочности, но их запас мал: монолитов до двух, Ктан один. Способность перебрасывает любое число отрядов из одного мира в дружественный мир с постройкой, поэтому некроны стягивают силы к своим крепостям и заставляют противника штурмовать прочную оборону.',
        'тираниды': 'Рой, который выигрывает числом и готов платить потерями. Гаунты — массовая пехота, пожиратели — дешёвые корабли, воины и карнифексы добавляют бой, а био-титан бьёт на 5 и входит в число самых сильных титанов. На доминировании рой получает дополнительный ресурс и может держать до четырёх жетонов, поэтому быстрее восстанавливает армию после боёв, но нижние тиры у роя хрупкие.',
        'эльдары': 'Армия высокого боя и низкой прочности нижних тиров. Аспектные воины бьют на 2 при прочности 1, фрегаты — на 3, исследователи пустоты — на 4, но даже титан не становится крепче. Способность переносит отряд из активной системы в любой дружественный мир, поэтому эльдары собирают удар в одном месте и уходят, а не держат долгий обмен.',
        'космодесант-хаоса': 'Масса культистов и ударная элита. Культистов можно держать до девяти, космодесант Хаоса бьёт на 3, а крейсеры и титаны — на 4; прочность растёт от пехоты к машинам. Способность перебрасывает культиста в соседний дружественный или никем не контролируемый мир, поэтому Хаос сначала занимает плацдармы дешёвой пехотой, а потом подводит туда тяжёлые отряды.',
        'орки': 'Много прочных бойцов и тяжёлая техника. Бойзов можно держать до девяти, нобзы имеют прочность 4, батлвагоны — 5, а гарганты и килл-круизеры — 6; старт даёт сразу четырёх бойзов. Способность покупает отряд прямо в дружественный мир активной системы, поэтому орки быстро набивают нужный мир войсками и давят массой, хотя их мораль ниже, чем у элитных армий.',
        'космодесант': 'Армия высокой морали и универсальных отрядов. Скаутов на старте четыре, они дают заслон, космодесант бьёт на 2 при прочности 3 и морали 3, а баржи и титаны добавляют прочности и огня. Способность за материю превращает скаутов в космодесант, а космодесант — в ленд-рейдер, поэтому десант наращивает элиту из уже стоящих отрядов, но не может позволить себе лишние потери.',
        'империя-тау': 'Армия высокого боя и низкой прочности, которая побеждает подготовкой. Воины огня бьют на 2 при прочности 1, бронекостюмы — на 3, танки и линкоры — на 4–5, но часть кораблей хрупкая. В системе со своими силами Тау тянет четыре карты событий и разыгрывает одну, поэтому может подстроиться под угрозу и выбрать момент лучше противника.',
        'инквизиция': 'Армия давления, которая ломает противника до боя. Штурмовики и крейсеры бьют на 2, караул и вилькирии — на 3–4, а чёрные корабли прочны; элиты мало. Способность деморализует вражеский корабль или наземный отряд уровня не выше второго в соседней системе, деморализуя для этого собственный корабль или штурмовик, поэтому инквизиция выбивает ключевые силы на расстоянии, но платит за это своими немногочисленными войсками.',
        'темные-эльдары': 'Рейдеры без наземного отряда второго уровня. Воины и ведьмы бьют на 2–3 при небольшой прочности, а крейсеры и гаснущие солнца дают 3–5; зато кораблей можно держать много. Способность приносит жетон подкрепления за каждый неконтролируемый или вражеский мир в активной системе, где стоит ваш недеморализованный корабль, и перебрасывает корабль, поэтому тёмные эльдары живут набегами и не держат строй.',
        'сестры-битвы': 'Стойкая армия с высокой моралью и сильным флотом. Сестры битвы и ренетентии дают много морали, танки Экзорцист бьют на 4, а гранд-крейсеры — на 6, лучший бой среди кораблей. Способность покупает постройку в дружественный мир активной системы, поэтому сёстры быстро закрепляются на мире и превращают его в бастион.',
        'адептус-механикус': 'Армия техники и производства. Скитарии многочисленны, катафроны и онагры дают прочную технику, а тяжёлые титаны — бой 3 при прочности 5; старт включает титана. Способность передвигает фабрику в этот или соседний мир, поэтому Механикус может ставить производство ближе к фронту и выигрывать экономикой, но зависит от фабрик и тяжёлых машин.',
    },

    // --- the model tuner (lobby mode «models») --------------------------------
    //
    // The correction desk of the miniatures: the 3D stage behind shows every
    // unit of the picked faction twice, in two rows facing each other like a
    // battle. Yaw marks which side is the front (what the combat code looks at
    // the enemy with); the size multiplies the normalised model size.
    // The planet viewer of the lobby test mode: every world of the catalogue
    // stands on the stage behind the lobby; this list only names them (grouped
    // by tile, in stage order) and flies the camera to the chosen one.
    renderPlanetViewer(info) {
        const box = this.el('div', 'fs-planets');
        box.append(this.el('div', 'fs-eyebrow', 'Все планеты игры'));
        const list = info.planets || [];
        box.append(this.el('div', 'fs-planets-note',
            'Все ' + list.length + ' мира каталога выстроены на сцене по порядку тайлов. Нажмите планету — камера подлетит к ней.'));
        const wrap = this.el('div', 'fs-planets-list');
        let lastTile = '';
        for (const p of list) {
            if (p.tile !== lastTile) {
                lastTile = p.tile;
                wrap.append(this.el('div', 'fs-planets-tile', 'Тайл ' + p.tile));
            }
            const row = this.el('button', 'fs-planet-row');
            row.type = 'button';
            row.append(this.iconEl('mark.world', 'fs-planet-ico'));
            const typeNames = { hive: 'улей', terran: 'терра', ice: 'ледяной', polar: 'полярный', ocean: 'океан', storm: 'штормовой', rocky: 'скалистый', belted: 'поясной', volcanic: 'вулканический', organic: 'органический', gas: 'газовый', dwarf: 'карликовый', craftworld: 'мир-корабль', bioship: 'биокорабль', necron: 'некронский', necronCity: 'город некронов', acid: 'кислотный', ringed: 'кольцевой' };
            const meta = [typeNames[p.type] || p.type, p.capacity != null ? 'вместимость ' + p.capacity : '', p.materiel != null ? 'ресурсы ' + p.materiel : '']
                .filter(v => v !== '').join(' · ');
            row.append(this.el('span', 'fs-planet-name', p.name), this.el('span', 'fs-planet-meta', meta));
            row.addEventListener('click', () => info.onPlanet && info.onPlanet(p.id));
            wrap.append(row);
        }
        box.append(wrap);
        return box;
    },

    renderModelTuner(t) {
        const box = this.el('div', 'fs-tuner');
        box.append(this.el('div', 'fs-eyebrow', 'Модели на сцене — передняя сторона и размер'));
        const pickers = this.el('div', 'fs-tune-pickers');
        const selF = this.el('select', 'fs-tune-select');
        for (const f of t.factions || []) {
            const opt = this.el('option', '', f.name);
            opt.value = f.id;
            if (f.id === t.faction) opt.selected = true;
            selF.append(opt);
        }
        selF.value = t.faction || '';
        selF.addEventListener('change', () => t.onFaction && t.onFaction(selF.value));
        const selU = this.el('select', 'fs-tune-select');
        for (const u of t.units || []) {
            const opt = this.el('option', '', u.name + (u.shared ? ' (общая модель типа)' : ''));
            opt.value = u.id;
            if (u.id === t.unit) opt.selected = true;
            selU.append(opt);
        }
        selU.value = t.unit || '';
        selU.addEventListener('change', () => t.onUnit && t.onUnit(selU.value));
        pickers.append(selF);
        if (!t.allFactions) pickers.append(selU);
        box.append(pickers);
        if (t.allFactions) {
            // The comparison lineup: no sliders here, only the eyeball ruler —
            // the rows of every faction face each other across the board.
            box.append(this.el('div', 'fs-tune-shared',
                'На сцене выстроены все фракции двумя блоками рядов — банально сравнивайте их рост. ' +
                'Для настройки поворота и размера выберите конкретную фракцию слева.'));
            const ctls = this.el('div', 'fs-tune-ctls');
            const btn = (label, title, onClick, primary) => {
                const b = this.el('button', primary ? 'fs-tune-btn is-primary' : 'fs-tune-btn');
                b.type = 'button';
                b.textContent = label;
                b.title = title;
                b.addEventListener('click', () => onClick && onClick());
                return b;
            };
            ctls.append(
                btn('Скопировать JSON', 'Весь набор настроек в буфер обмена — для вставки в js/fs/FSModelTuning.json', () => t.onExport && t.onExport()),
                btn('Сохранить в файл', 'Записать js/fs/FSModelTuning.json через локальный сервер игры', () => t.onSaveFile && t.onSaveFile(), true),
            );
            box.append(ctls);
            if (t.note) box.append(this.el('div', 'fs-tune-note', t.note));
            return this.tunerEntries(box, t);
        }
        if (t.shared) {
            box.append(this.el('div', 'fs-tune-shared',
                'У этого отряда нет своей модели — настройка меняет общую модель типа «'
                + (t.key && t.key.endsWith('*ship') ? 'корабль' : 'наземный') + '» всей фракции.'));
        }
        // The two sliders. A drag moves the stage live; the release re-renders
        // the panel (a rebuilt input under the pointer would swallow the drag).
        // The size additionally takes a free number: a slider's rail would be
        // too coarse for a Titan that should be ×8 of the guard next to it.
        const slider = (label, icon, min, max, step, value, fmt, apply, free) => {
            const row = this.el('label', 'fs-tune-row');
            row.append(this.iconEl(icon, 'fs-tune-ico'));
            row.append(this.el('span', 'fs-tune-label', label));
            const input = this.el('input', 'fs-tune-range');
            input.type = 'range';
            input.min = String(min);
            input.max = String(max);
            input.step = String(step);
            input.value = String(Math.min(max, Math.max(min, value)));
            if (free) {
                const num = this.el('input', 'fs-tune-free');
                num.type = 'number';
                num.min = String(free.min);
                num.max = free.max != null ? String(free.max) : '';
                num.step = String(step);
                num.value = String(value);
                input.addEventListener('input', () => { num.value = input.value; apply(Number(input.value), false); });
                input.addEventListener('change', () => apply(Number(input.value), true));
                num.addEventListener('change', () => {
                    let v = Number(num.value);
                    if (!Number.isFinite(v)) return;
                    v = Math.max(free.min, free.max != null ? Math.min(free.max, v) : v);
                    input.value = String(Math.min(max, Math.max(min, v)));
                    apply(v, true);
                });
                row.append(input, num);
                return row;
            }
            const num = this.el('b', 'fs-tune-num', fmt(value));
            input.addEventListener('input', () => { num.textContent = fmt(Number(input.value)); apply(Number(input.value), false); });
            input.addEventListener('change', () => apply(Number(input.value), true));
            row.append(input, num);
            return row;
        };
        box.append(slider('Поворот передней стороны', 'ui.next', -180, 180, 5, t.yaw,
            v => (v > 0 ? '+' : '') + v + '°',
            (v, done) => (done ? t.onChange : t.onPreview) && (done ? t.onChange : t.onPreview)({ yaw: v })));
        // Титан должен мочь в разы больше пехотинца рядом: ползунок до ×8 для
        // глазомерной подгонки, свободное поле — для любой величины сверху.
        box.append(slider('Размер модели', 'ui.die', 0.2, 8, 0.05, t.scale,
            null,
            (v, done) => (done ? t.onChange : t.onPreview) && (done ? t.onChange : t.onPreview)({ scale: v }),
            { min: 0.05, max: 50 }));
        const ctls = this.el('div', 'fs-tune-ctls');
        const btn = (label, title, onClick, primary) => {
            const b = this.el('button', primary ? 'fs-tune-btn is-primary' : 'fs-tune-btn');
            b.type = 'button';
            b.textContent = label;
            b.title = title;
            b.addEventListener('click', () => onClick && onClick());
            return b;
        };
        ctls.append(
            btn('Сбросить модель', 'Убрать черновик этой модели — вернутся значения файла и кода', () => t.onReset && t.onReset()),
            btn('Скопировать JSON', 'Весь набор настроек в буфер обмена — для вставки в js/fs/FSModelTuning.json', () => t.onExport && t.onExport()),
            btn('Сохранить в файл', 'Записать js/fs/FSModelTuning.json через локальный сервер игры', () => t.onSaveFile && t.onSaveFile(), true),
        );
        box.append(ctls);
        if (t.note) box.append(this.el('div', 'fs-tune-note', t.note));
        box.append(this.el('div', 'fs-tune-source', 'Источник значений этой модели: ' + (t.source || 'по умолчанию') + '. Ключ: ' + (t.key || '—') + '.'));
        return this.tunerEntries(box, t);
    },

    /** The shared tail of the tuner panel: the draft-book of keyed corrections. */
    tunerEntries(box, t) {
        if ((t.entries || []).length) {
            const list = this.el('div', 'fs-tune-list');
            list.append(this.el('div', 'fs-eyebrow', 'Настроено вручную'));
            for (const e of t.entries) {
                const row = this.el('div', 'fs-tune-entry');
                row.append(this.el('span', 'fs-tune-entry-name', e.label));
                row.append(this.el('span', 'fs-tune-entry-vals',
                    (e.yaw > 0 ? '+' : '') + e.yaw + '° · ×' + e.scale));
                const x = this.el('button', 'fs-tune-entry-x');
                x.type = 'button';
                x.title = 'Убрать черновик браузера для этой записи';
                x.textContent = '×';
                x.addEventListener('click', () => t.onReset && t.onReset(e.key));
                row.append(x);
                list.append(row);
            }
            box.append(list);
        }
        return box;
    },

    // --- the icon tuner (lobby mode «icons») -----------------------------------
    //
    // The stance desk of the unit portraits: one miniature stands on the stage
    // planet turned the way its portrait is turned. Yaw is a delta over the
    // shipped base turn; framing, distance and tilt mirror the portrait
    // generator. The export file carries the draft deltas — the owner sends
    // it back and the portraits are re-rendered from it.
    renderIconTuner(t) {
        const box = this.el('div', 'fs-tuner fs-icon-tuner');
        box.append(this.el('div', 'fs-eyebrow', 'Иконки юнитов — как стоят перед камерой'));
        box.append(this.el('div', 'fs-tune-shared',
            'Миниатюра стоит точно как на портрете — те же разворот, наклон, камера вверх/вниз, дистанция и обрезка, а ниже живой кадр иконки. ' +
            'Камерой можно летать свободно — её поза (орбита, наклон, дистанция, сдвиг) запишется в файл вместе с остальным. Настройте позу, скачайте файл внизу и пришлите его — портреты пересниму по нему.'));
        const pickers = this.el('div', 'fs-tune-pickers');
        const selF = this.el('select', 'fs-tune-select');
        for (const f of t.factions || []) {
            const opt = this.el('option', '', f.name);
            opt.value = f.id;
            if (f.id === t.faction) opt.selected = true;
            selF.append(opt);
        }
        selF.value = t.faction || '';
        selF.addEventListener('change', () => t.onFaction && t.onFaction(selF.value));
        const selU = this.el('select', 'fs-tune-select');
        for (const u of t.units || []) {
            const opt = this.el('option', '', u.name + ' · T' + u.kl + (u.type === 'ship' ? ' · корабль' : ''));
            opt.value = u.id;
            if (u.id === t.unit) opt.selected = true;
            selU.append(opt);
        }
        selU.value = t.unit || '';
        selU.addEventListener('change', () => t.onUnit && t.onUnit(selU.value));
        pickers.append(selF, selU);
        box.append(pickers);
        const prevRow = this.el('div', 'fs-icon-current');
        const live = this.el('img', 'fs-icon-preview');
        live.src = t.img || '';
        live.alt = '';
        const clip = this.portraitClip(t.shape);
        if (clip && live.style) live.style.clipPath = clip;
        prevRow.append(live, this.el('span', 'fs-icon-current-label', 'Кадр иконки сейчас'));
        const fin = this.el('img', 'fs-icon-final');
        fin.src = t.finalImg || t.img || '';
        fin.alt = '';
        prevRow.append(fin, this.el('span', 'fs-icon-current-label', 'Финал'));
        if (t.img) {
            const cur = this.el('img', 'fs-icon-thumb');
            cur.src = t.img;
            cur.alt = '';
            prevRow.append(cur, this.el('span', 'fs-icon-current-label', 'Было'));
        }
        box.append(prevRow);
        box.append(this.el('div', 'fs-icon-final-info', t.finalInfo || ''));
        const slider = (label, icon, min, max, step, value, fmt, apply) => {
            const row = this.el('label', 'fs-tune-row');
            row.append(this.iconEl(icon, 'fs-tune-ico'));
            row.append(this.el('span', 'fs-tune-label', label));
            const input = this.el('input', 'fs-tune-range');
            input.type = 'range';
            input.min = String(min); input.max = String(max); input.step = String(step);
            input.value = String(Math.min(max, Math.max(min, value)));
            const num = this.el('b', 'fs-tune-num', fmt(value));
            input.addEventListener('input', () => { num.textContent = fmt(Number(input.value)); apply(Number(input.value), false); });
            input.addEventListener('change', () => apply(Number(input.value), true));
            row.append(input, num);
            return row;
        };
        const eff = t.eff || { yaw: 0, framing: 'auto', zoom: 1, tilt: 0, panY: 0 };
        box.append(slider('Разворот', 'ui.next', -180, 180, 5, eff.yaw || 0,
            v => (v > 0 ? '+' : '') + v + '°',
            (v, done) => (done ? t.onChange : t.onPreview) && (done ? t.onChange : t.onPreview)({ yaw: v })));
        box.append(slider('Дистанция', 'ui.die', 0.5, 2, 0.05, eff.zoom || 1,
            v => '×' + Number(v).toFixed(2).replace(/0$/, ''),
            (v, done) => (done ? t.onChange : t.onPreview) && (done ? t.onChange : t.onPreview)({ zoom: v })));
        box.append(slider('Наклон камеры', 'mark.world', -25, 25, 1, eff.tilt || 0,
            v => (v > 0 ? '+' : '') + v + '°',
            (v, done) => (done ? t.onChange : t.onPreview) && (done ? t.onChange : t.onPreview)({ tilt: v })));
        box.append(slider('Камера вверх/вниз', 'ui.up', -60, 60, 2, Math.round((eff.panY || 0) * 100),
            v => (v > 0 ? '+' : '') + v + '%',
            (v, done) => (done ? t.onChange : t.onPreview) && (done ? t.onChange : t.onPreview)({ panY: v / 100 })));
        const frameRow = this.el('label', 'fs-tune-row');
        frameRow.append(this.iconEl('ui.card', 'fs-tune-ico'), this.el('span', 'fs-tune-label', 'Рамка'));
        const selFrame = this.el('select', 'fs-tune-select');
        for (const [value, name] of [['auto', 'Авто (по тиру)'], ['full', 'Целиком'], ['portrait', 'Портрет по пояс'], ['close', 'Близко, целиком'], ['half', 'Середина корабля']]) {
            const opt = this.el('option', '', name);
            opt.value = value;
            selFrame.append(opt);
        }
        selFrame.value = eff.framing || 'auto';
        selFrame.addEventListener('change', () => t.onChange && t.onChange({ framing: selFrame.value }));
        frameRow.append(selFrame);
        box.append(frameRow);
        const ctls = this.el('div', 'fs-tune-ctls');
        const btn = (label, title, onClick, primary) => {
            const b = this.el('button', primary ? 'fs-tune-btn is-primary' : 'fs-tune-btn');
            b.type = 'button';
            b.textContent = label;
            b.title = title;
            b.addEventListener('click', () => onClick && onClick());
            return b;
        };
        const fileInput = this.el('input', 'fs-icon-file');
        fileInput.type = 'file';
        fileInput.accept = '.json,application/json';
        if (fileInput.style) fileInput.style.display = 'none';
        fileInput.addEventListener('change', () => {
            const f = fileInput.files && fileInput.files[0];
            if (f && t.onImportFile) t.onImportFile(f);
            try { fileInput.value = ''; } catch (e) { /* stub inputs shrug */ }
        });
        box.append(fileInput);
        ctls.append(
            btn('Сбросить юнит', 'Убрать правки этого юнита — вернётся базовая поза', () => t.onReset && t.onReset()),
            btn('Иконка как в финале', 'Отрисовать портрет на вашей машине точно как в генераторе', () => t.onFinalIcon && t.onFinalIcon()),
            btn('Загрузить файл настроек', 'Прочитать ранее скачанный файл и продолжить с него', () => { if (typeof fileInput.click === 'function') fileInput.click(); }),
            btn('Скачать файл настроек', 'JSON с правками всех юнитов — пришлите его файлом', () => t.onExport && t.onExport(), true),
        );
        box.append(ctls);
        if (t.note) box.append(this.el('div', 'fs-tune-note', t.note));
        const base = t.base || { yaw: 0, framing: 'auto' };
        box.append(this.el('div', 'fs-tune-source',
            'Базовая поза: разворот +' + base.yaw + '° · рамка ' + base.framing + '. Ключ: ' + (t.key || '—') + '.'));
        const json = this.el('textarea', 'fs-icon-json');
        json.readOnly = true;
        json.value = t.jsonText || '';
        json.rows = 6;
        box.append(json);
        if ((t.entries || []).length) {
            const list = this.el('div', 'fs-tune-list');
            list.append(this.el('div', 'fs-eyebrow', 'Настроено вручную'));
            for (const e of t.entries) {
                const row = this.el('div', 'fs-tune-entry');
                row.append(this.el('span', 'fs-tune-entry-name', e.label));
                row.append(this.el('span', 'fs-tune-entry-vals', e.vals));
                const x = this.el('button', 'fs-tune-entry-x');
                x.type = 'button';
                x.title = 'Убрать правки этого юнита';
                x.textContent = '×';
                x.addEventListener('click', () => t.onReset && t.onReset(e.key));
                row.append(x);
                list.append(row);
            }
            box.append(list);
        }
        return box;
    },

    // The start of the ordinary party: the host has «Начать игру» (grey until
    // everybody is ready — the reason is written under it), everybody else has
    // «Готов», which locks the faction and can be taken back.
    // The menu of a bot for the host: faction, faction-specific character and level.
    // The server resolves a random persona at start and never reports its identity;
    // a random faction is additionally concealed until the party starts.
    renderBotMenu(p, info) {
        const menu = this.el('span', 'fs-bot-menu');
        const select = (title, options, current, key, randomChoice) => {
            const sel = this.el('select', 'fs-bot-select');
            sel.title = title;
            for (const o of options) {
                const opt = this.el('option', '', o.name);
                opt.value = o.id;
                if (o.text) opt.title = o.text;
                if (o.id === current) opt.selected = true;
                sel.append(opt);
            }
            if (randomChoice) {
                const opt = this.el('option', '', randomChoice.name);
                opt.value = randomChoice.id;
                sel.append(opt);
            }
            if (current) sel.value = current;
            sel.addEventListener('change', () => {
                let value = sel.value;
                if (randomChoice && value === randomChoice.id && randomChoice.resolve !== false) {
                    if (!options.length) { sel.value = current || ''; return; }
                    value = options[Math.floor(Math.random() * options.length)].id;
                    sel.value = value;
                }
                if (info.onBot) info.onBot(p.id, { [key]: value });
            });
            return sel;
        };
        const bots = info.bots || {};
        const factions = (info.factions || []).map(f => ({ id: f.id, name: f.name }));
        const factionValue = p.randomFaction ? '__fs_random_faction__' : p.faction;
        menu.append(select('Фракция бота', factions, factionValue, 'faction',
            { id: '__fs_random_faction__', name: '🎲 Случайная фракция', resolve: false }));
        if (p.randomFaction) {
            const persona = this.el('select', 'fs-bot-select');
            persona.title = 'Фракция и личность выбираются сервером; личность останется тайной в партии.';
            const option = this.el('option', '', '🎲 Случайная личность — скрыта в партии');
            option.value = '__fs_random_persona__'; option.selected = true;
            persona.append(option); persona.value = option.value; persona.disabled = true;
            menu.append(persona);
        } else {
            // Only this faction's doctrines are selectable. The random choice
            // is sent to the server without resolving it in the browser, so the
            // selected persona is never exposed by the lobby UI.
            const personas = (bots.personas || []).filter(x => x.faction === p.faction);
            if (personas.length) menu.append(select('Личность бота — наведите на вариант, чтобы прочитать тактику', personas,
                p.randomPersona ? '__fs_random_persona__' : p.persona, 'persona',
                { id: '__fs_random_persona__', name: '🎲 Случайная личность', resolve: false }));
        }
        if (bots.levels && bots.levels.length) menu.append(select('Сложность бота', bots.levels, p.level, 'level'));
        // «2×2» and the coalition: the host seats the bot in a team; the value goes to the server
        // as the number of the team (0 or 1, and 2 and 3 in the coalition).
        if (info.teams) {
            const team = this.el('select', 'fs-bot-select');
            team.title = 'Команда бота';
            const choices = this.lobbyTeamCount(info);
            for (let t = 0; t < choices; t++) {
                const opt = this.el('option', '', Teams.label(t));
                opt.value = String(t);
                if (p.team === t) opt.selected = true;
                team.append(opt);
            }
            if (Number.isInteger(p.team) && p.team >= 0 && p.team < choices) team.value = String(p.team);
            team.addEventListener('change', () => { if (info.onBot) info.onBot(p.id, { team: Number(team.value) }); });
            menu.append(team);
        }
        return menu;
    },

    /** «2×2» and the coalition: the tokens of each team, summed over its two players, against the number that wins. */
    renderTeamScore(state) {
        const row = this.el('div', 'fs-team-score');
        const teams = Teams.of(state);
        const needed = teams.objectivesNeeded();
        teams.sides().forEach(seats => {
            const team = teams.teamOf(seats[0]);
            const total = FS_RULES.teamRank(state, seats).objectives;
            const cell = this.el('div', 'fs-team-score-cell ' + this.teamClass(team));
            cell.title = Teams.label(team) + ': собрано жетонов целей — ' + total + ' из ' + needed + '. Жетоны у команды общие.';
            cell.append(this.teamTag(team, true), this.iconEl('mark.objective'), this.el('b', '', total + ' / ' + needed));
            row.append(cell);
        });
        return row;
    },

    /** The class of a team's colour: is-team-a … is-team-d (the palette lives in FSUI.css). */
    teamClass(team) {
        return 'is-team-' + (Teams.LETTERS_LATIN[team] || 'a');
    },

    /** How many teams the lobby offers: two, and up to four in the coalition. */
    lobbyTeamCount(info) {
        return (info.party || (info.teams ? 'teams' : 'ffa')) === 'coalition' ? FS_RULES_CONFIG.COALITION_TEAMS_MAX : 2;
    },

    /** The mark of a team in the lobby and in the panel of the players: «А» or «Б». */
    teamTag(team, long = true) {
        const tag = this.el('span', 'fs-team-tag ' + this.teamClass(team), long ? Teams.label(team) : Teams.letter(team));
        tag.title = Teams.label(team);
        return tag;
    },

    // The length of the party: «8 — классика», «5 — блиц» and the rest of the
    // choices. The host picks; the guests see the choice and the same words.
    roundsLabel(n) {
        const names = { 8: 'классика', 5: 'блиц' };
        return names[n] ? n + ' — ' + names[n] : String(n);
    },

    roundsWord(n) {
        const mod10 = n % 10, mod100 = n % 100;
        if (mod10 === 1 && mod100 !== 11) return n + ' раунд';
        if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) return n + ' раунда';
        return n + ' раундов';
    },

    renderLobbyRounds(info) {
        const row = this.el('div', 'fs-rounds-row');
        const current = Number(info.rounds) || FS_RULES_CONFIG.ROUNDS;
        row.append(this.el('span', 'fs-palette-title', 'Длина партии'));
        if (info.isHost) {
            const choices = (FS_RULES_CONFIG.ROUND_CHOICES || []).slice().sort((a, b) => a - b);
            choices.forEach(n => {
                const button = this.el('button', 'fs-rounds-choice' + (n === current ? ' is-selected' : ''));
                button.type = 'button';
                button.append(this.el('b', '', String(n)), this.el('span', '', n === 8 ? 'классика' : n === 5 ? 'блиц' : this.roundsWord(n).replace(/^\d+ /, '')));
                button.title = 'Партия на ' + this.roundsWord(n);
                button.addEventListener('click', () => info.onRounds && info.onRounds(n));
                row.append(button);
            });
        } else {
            row.append(this.el('span', 'fs-rounds-value', 'Партия на ' + this.roundsWord(current)
                + (current === 8 ? ' (классика)' : current === 5 ? ' (блиц)' : '') + ' — выбирает хозяин комнаты'));
        }
        return row;
    },

    /**
     * The mode of the party — ONE of three (free-for-all, «2×2», «Коалиция»), chosen by the host.
     * In a team mode every player picks his team (the host picks the teams of the bots in their
     * menus); the server seats the table А, Б, А, Б (А, Б, В, … in the coalition) and starts
     * only with complete teams of two. The coalition also has a map to choose.
     */
    renderLobbyTeams(info) {
        const wrap = this.el('div', 'fs-teams');
        const party = info.party || (info.teams ? 'teams' : 'ffa');
        const row = this.el('div', 'fs-rounds-row');
        row.append(this.el('span', 'fs-palette-title', 'Режим'));
        if (info.isHost) {
            [
                ['ffa', '2–4', 'каждый за себя', 'Каждый сам за себя: от двух до четырёх игроков'],
                ['teams', '2×2', 'командами', 'Две команды по два игрока: цели общие, друг на друга не нападают'],
                ['coalition', '4–8', 'Коалиция', 'От двух до четырёх команд по двое: материя, приказы и бой — общие у команды'],
            ].forEach(([id, big, small, hint]) => {
                const button = this.el('button', 'fs-mode-choice' + (party === id ? ' is-selected' : ''));
                button.type = 'button';
                button.append(this.el('b', '', big), this.el('span', '', small));
                button.title = hint;
                button.addEventListener('click', () => info.onParty && info.onParty(id));
                row.append(button);
            });
        } else {
            row.append(this.el('span', 'fs-rounds-value', party === 'coalition' ? 'Коалиция — режим выбирает хозяин комнаты'
                : party === 'teams' ? 'Командная игра 2×2 — выбирает хозяин комнаты'
                : 'Каждый сам за себя — режим выбирает хозяин комнаты'));
        }
        wrap.append(row);
        if (party === 'ffa') return wrap;
        if (party === 'coalition') wrap.append(this.renderLobbyMap(info));
        const count = this.lobbyTeamCount(info);
        const sizes = new Array(count).fill(0);
        for (const p of info.players || []) if (Number.isInteger(p.team) && p.team >= 0 && p.team < count) sizes[p.team]++;
        const me = (info.players || []).find(p => !p.bot && p.id === info.me) || null;
        const pick = this.el('div', 'fs-rounds-row fs-team-pick');
        pick.append(this.el('span', 'fs-palette-title', 'Ваша команда'));
        for (let team = 0; team < count; team++) {
            const button = this.el('button', 'fs-mode-choice fs-team-choice ' + this.teamClass(team)
                + (me && me.team === team ? ' is-selected' : ''));
            button.type = 'button';
            const names = (info.players || []).filter(p => p.team === team).map(p => p.name);
            button.append(this.el('b', '', Teams.letter(team)), this.el('span', '', sizes[team] + ' из 2'));
            button.title = Teams.label(team) + (names.length ? ': ' + names.join(', ') : ': пока никого');
            button.addEventListener('click', () => info.onTeam && info.onTeam(team));
            pick.append(button);
        }
        pick.append(this.el('span', 'fs-rounds-value', party === 'coalition'
            ? 'В команде двое: от четырёх до восьми мест. Материя, жетоны и приказы у команды общие.'
            : 'Цели у команды общие; нужно ровно четыре места — по два в каждой команде.'));
        wrap.append(pick);
        return wrap;
    },

    /** «Коалиция»: the map — the host chooses, the guests see which one it is. */
    renderLobbyMap(info) {
        const row = this.el('div', 'fs-rounds-row fs-map-pick');
        row.append(this.el('span', 'fs-palette-title', 'Карта'));
        const current = info.map === 2 ? 2 : 1;
        const MAPS = [
            [1, '3', 'Три системы на команду', 'Три системы на команду: чем больше команд, тем шире поле'],
            [2, '4', 'Коалиция (4 тайла на команду)', 'Четыре системы на команду; при двух командах в центре лежит нейтральная система'],
        ];
        if (info.isHost) {
            MAPS.forEach(([id, big, small, hint]) => {
                const button = this.el('button', 'fs-mode-choice fs-map-choice' + (current === id ? ' is-selected' : ''));
                button.type = 'button';
                button.append(this.el('b', '', big), this.el('span', '', small));
                button.title = hint;
                button.addEventListener('click', () => info.onMap && info.onMap(id));
                row.append(button);
            });
        } else {
            row.append(this.el('span', 'fs-rounds-value', 'Карта: ' + MAPS.find(m => m[0] === current)[2] + ' — выбирает хозяин комнаты'));
        }
        return row;
    },

    renderLobbyStart(info) {
        const wrap = this.el('div', 'fs-lobby-go');
        const start = info.start || { ok: false, msg: '' };
        const hostSeat = (info.players || []).find(p => p.id === info.host);
        const hostName = hostSeat ? hostSeat.name : 'хозяин комнаты';
        wrap.append(this.renderLobbyTeams(info));
        wrap.append(this.renderLobbyRounds(info));
        if (info.isHost) {
            const button = this.el('button', 'fs-start-test fs-start-game');
            button.type = 'button';
            button.disabled = !start.ok;
            button.append(this.iconEl('ui.menu', 'fs-start-icon'), this.el('span', '', 'Начать игру'));
            button.addEventListener('click', () => info.onStartGame && info.onStartGame());
            wrap.append(button);
            wrap.append(this.el('div', 'fs-lobby-wait', start.ok ? 'Все готовы — можно начинать.' : (start.msg || '')));
            return wrap;
        }
        const button = this.el('button', 'fs-start-test fs-ready' + (info.ready ? ' is-ready' : ''));
        button.type = 'button';
        button.disabled = !info.faction;
        button.append(this.iconEl('ui.check', 'fs-start-icon'), this.el('span', '', info.ready ? 'Готов — нажмите, чтобы передумать' : 'Готов'));
        button.addEventListener('click', () => info.onReady && info.onReady(!info.ready));
        wrap.append(button);
        wrap.append(this.el('div', 'fs-lobby-wait', !info.faction ? 'Выберите фракцию и нажмите «Готов».'
            : !info.ready ? 'Нажмите «Готов», когда определитесь с фракцией.'
            : start.ok ? 'Все готовы — ждём, когда ' + hostName + ' начнёт игру.' : (start.msg || '')));
        return wrap;
    },

    // The battlefield of the test mode: the kind of the fight, the troops and
    // the cards of the deck. Everything is chosen here, before the fight.
    renderBattleSetup(battle, info) {
        const wrap = this.el('div', 'fs-battle');
        const head = this.el('div', 'fs-battle-head');
        head.append(this.el('span', 'fs-eyebrow', 'Поле боя'));
        const kinds = this.el('div', 'fs-battle-kinds');
        [['ground', 'mark.ground', 'Наземный'], ['space', 'mark.ship', 'Космический']].forEach(([id, icon, label]) => {
            const button = this.el('button', 'fs-kind' + (battle.kind === id ? ' is-selected' : ''));
            button.append(this.iconEl(icon), this.el('span', '', label));
            button.type = 'button';
            button.addEventListener('click', () => info.onBattle && info.onBattle({ kind: id }));
            kinds.append(button);
        });
        head.append(kinds);
        wrap.append(head);

        const unitRow = this.el('div', 'fs-battle-row');
        unitRow.append(this.el('span', 'fs-eyebrow', 'Ваши отряды'));
        unitRow.append(this.el('span', 'fs-battle-sum', battle.total + ' / 5 · нажмите, чтобы добавить'));
        wrap.append(unitRow);
        const units = this.el('div', 'fs-battle-units');
        (battle.units || []).forEach(u => {
            const button = this.el('button', 'fs-unit' + (u.count ? ' is-selected' : ''));
            button.type = 'button';
            button.title = u.name + ' · сила ' + u.combat;
            button.append(this.el('span', 'fs-unit-count', u.count ? u.count + '×' : '+'));
            const text = this.el('span', 'fs-unit-text');
            text.append(this.el('span', 'fs-unit-name', u.name));
            text.append(this.el('span', 'fs-unit-force', 'сила ' + u.combat));
            button.append(text);
            button.addEventListener('click', () => info.onBattle && info.onBattle({ toggleUnit: u.id }));
            units.append(button);
        });
        if (!(battle.units || []).length) units.append(this.el('div', 'fs-empty', 'У этой фракции нет подходящих отрядов.'));
        wrap.append(units);

        const cardsRow = this.el('div', 'fs-battle-row');
        cardsRow.append(this.el('span', 'fs-eyebrow', 'Карты в колоде'));
        cardsRow.append(this.el('span', 'fs-battle-sum', battle.deck + ' карт · по две копии'));
        wrap.append(cardsRow);
        const cards = this.el('div', 'fs-battle-cards');
        (battle.cards || []).forEach(c => {
            const button = this.el('button', 'fs-card-toggle' + (c.selected ? ' is-selected' : ''));
            button.type = 'button';
            const icons = c.icons || {};
            const line = this.el('span', 'fs-card-icons');
            this.appendCubeIcons(line, icons);
            button.append(this.el('span', 'fs-card-name', c.name), line);
            button.addEventListener('click', () => info.onBattle && info.onBattle({ toggleCard: c.name }));
            cards.append(button);
        });
        wrap.append(cards);
        if (battle.foe) {
            wrap.append(this.el('div', 'fs-battle-note', 'Противник — ' + battle.foe.name
                + ': его отряды и колоду выбирает игра. Вы играете и за него тоже.'));
        }
        return wrap;
    },

    // A runtime copy of the template record.
    add(templateId, id, x, y, text, onClick, w) {
        const t = UI.def(templateId);
        if (!t) return null;
        const def = Object.assign({}, t, { id, x, y, text, visible: 1 });
        if (w) def.w = w;
        const el = UI.add(def);
        if (!el) return null;
        if (onClick) el.onClick(onClick);
        this.added.push(id);
        return el;
    },

    // Remove the runtime copies of the previous update.
    clearAdded() {
        for (const id of this.added) UI.remove(id);
        this.added = [];
    },

    set(id, text) {
        const el = UI.get(id);
        if (el) el.setText(text);
    },

    show(id, on) {
        const el = UI.get(id);
        if (el) el.show(on);
    },

    // -----------------------------------------------------------------------
    //  The lobby: the room, the players and the choice of the faction
    // -----------------------------------------------------------------------
    lobby(info, onFaction, onName) {
        this.mount();
        if (!this.currentLobby) {
            this.lobbyFactionId = null;
            this.factionSeat = null;
            this.drawerMounted = false;
        }
        this.currentLobby = Object.assign({}, info, { onFaction, onName });
        this.renderModern(null, {});
        this.clearAdded();
        this.show('fsLobby', true);
        this.set('fsLobbyTitle', 'Forbidden Stars');
        this.set('fsLobbyInfo', 'Комната: ' + info.code + '   ·   вы: ' + info.name
            + (info.faction ? ' (' + this.factionName(info.faction) + ')' : ' — выберите фракцию')
            + (info.link ? '\nСсылка для друзей: ' + info.link : ''));
        const lines = info.players.map((p, i) => (i + 1) + '. ' + p.name
            + (p.faction ? ' — ' + this.factionName(p.faction) : ' — ждёт фракцию')
            + (info.host && p.id === info.host ? ' (хозяин)' : p.ready ? ' (готов)' : ''));
        this.set('fsLobbyPlayers', lines.join('\n'));
        // The faction buttons.
        const list = info.factions || [];
        const col = 2;
        const w = 200;
        list.forEach((f, i) => {
            const x = 18 + (i % col) * (w + 8);
            const yy = 120 + Math.floor(i / col) * 32;
            this.add('fsLobbyBtn', 'fsF' + i, x, yy, f.name, () => onFaction(f.id), w);
        });
    },

    factionName(id) {
        return FS_CATALOG.factionName(id);
    },

    factionColor(id) {
        return FS_CATALOG.factionColor(id);
    },

    shade(hex, amt) {
        return FS_CATALOG.shade(hex, amt);
    },

    // The default army paint of a faction: the faction color plus two shades.
    defaultPalette(factionId) {
        return FS_CATALOG.defaultPalette(factionId);
    },

    palette(pal, fallback) {
        return FS_CATALOG.palette(pal, fallback);
    },

    // -----------------------------------------------------------------------
    //  The state of the game
    // -----------------------------------------------------------------------
    update(state, ctx) {
        this.hidePeek();
        this.lastCtx = ctx;
        const leavingLobby = !!this.currentLobby;
        this.currentLobby = null;
        this.lobbyFactionId = null;
        // A dossier opened from a room tile belongs to that room. Do not let it
        // leak into the first game render as an in-game participant dossier.
        if (leavingLobby) {
            this.factionSeat = null;
            this.drawerMounted = false;
            this.drawerTab = 'faction';
        }
        this.renderModern(state, ctx);
        this.clearAdded();
        const me = Seat.of(state).player;
        // The top panel: the phase, the round and the players.
        const phaseName = GamePhase.of(state).label.toLowerCase();
        const activeSeat = GamePhase.of(state).active;
        const who = state.players[activeSeat] ? state.players[activeSeat].name : '';
        this.set('fsPhase', 'Раунд ' + GamePhase.of(state).round + ' из ' + GamePhase.of(state).rounds + ' · ' + phaseName
            + (GamePhase.of(state).is(GamePhase.REFRESH) ? '' : ' · ход: ' + who));
        const lines = state.players.map(p => {
            const marks = [];
            if (Teams.of(state).active) marks.push(Teams.label(Teams.of(state).teamOf(p.seat), true));
            if (p.eliminated) marks.push('выбыл');
            if (Seat.of(state).isMe(p.seat)) marks.push('вы');
            if (GamePhase.of(state).isFirst(p.seat)) marks.push('первый');
            const objectives = Teams.of(state).coalition
                ? Teams.of(state).objectiveCount(Teams.of(state).teamOf(p.seat)) : p.objectives;
            return p.name + ' [' + this.factionName(p.faction) + '] — материя ' + p.materiel
                + ', целей ' + objectives + (marks.length ? ' (' + marks.join(', ') + ')' : '');
        });
        this.set('fsPlayers', lines.join('\n'));
        // The log.
        const log = GameLog.of(state).lines(8, seat => (state.players[seat] ? state.players[seat].name : ''));
        this.set('fsLog', log.join('\n'));
        // The side panel.
        this.set('fsSideTitle', ctx.title || '');
        this.set('fsSideText', ctx.text || '');
        this.set('fsStatus', ctx.status || '');
        // The buttons of the current action.
        let y = 8;
        for (const a of ctx.actions || []) {
            if (a.enabled === false) continue;
            this.add('fsBtn', 'fsA' + y, 8, y, a.label, a.onClick, a.w || 234);
            y += 30;
        }
        // The hand of the moment (event cards, objective tokens) is part of the
        // same list for the simple HUD: the player sees one column of choices.
        for (const item of ctx.hand || []) {
            this.add('fsBtn', 'fsA' + y, 8, y, (item.count || 1) + '× ' + item.label, item.onClick, 234);
            y += 30;
        }
        // The cards of the battle lie on the table and in the hand at the bottom —
        // the simple HUD offers them as the same list of choices.
        for (const item of ctx.battleHand || []) {
            if (!item.playable) continue;
            this.add('fsBtn', 'fsA' + y, 8, y, 'Карта: ' + item.name, () => {
                if (this.onHandPlay) this.onHandPlay(item);
            }, 234);
            y += 30;
        }
    },
};
