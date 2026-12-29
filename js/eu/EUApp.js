// EUApp.js — the EU4 panel layer: what the screen does that a table cannot.
//
// Order of the layer: EUData (generated) → EUIcons (drawings) → EUState/EURules/
// EUView (rules and the view; the server loads the same files) → EUNet (one
// socket) → this file (draws the view, sends commands).
//
// Two hard rules, both checked by tools/eu-guard.mjs:
//   * a panel never changes a number. It calls EUNet.send(command) and redraws
//     whatever view comes back — so a rule lives in EURules and nowhere else;
//   * a panel never opens a socket. That is EUNet.
//
// Elements here are deliberately NOT UI_LAYOUT records (the port's documented
// exception, as in the "waha" overlay): the lobby and the tables are dynamic.
const EU_ICON_CELL = 40;                 // px: icon size in the dictionary grid
const EU_PANEL_TITLE = 'Цена власти';    // printed title of the game
const EU_TOAST_MS = 2600;               // ms: a refusal stays on screen

/** @satisfies {Record<string, any>} */
const EUApp = {
    TABS: [
        ['table', 'Стол'],
        ['mat', 'Планшет'],
        ['hand', 'Рука'],
        ['army', 'Войско'],
        ['war', 'Война'],
        ['diplo', 'Дипломатия'],
        ['trade', 'Торговля'],
        ['events', 'События'],
        ['sieges', 'Осады'],
        ['final', 'Итог'],
        ['rebels', 'Мятежи'],
        ['chars', 'Персонажи'],
        ['ideas', 'Идеи'],
        ['realms', 'Державы'],
        ['bots', 'Боты'],
        ['icons', 'Иконки'],
        ['rules', 'Справка'],
    ],

    root: null,
    body: null,
    tab: 'table',
    open: false,
    view: null,
    toast: null,
    busy: false,

    init() {
        if (this.root) return this;
        if (typeof EUIcons !== 'undefined' && typeof EU_DATA !== 'undefined') EUIcons.setIds(EU_DATA.icons.canonical);
        this.build();

        EUNet.on('view', v => this.onView(v));
        EUNet.on('rejected', r => this.toast_(r.message || 'отклонено', 'bad'));
        if (typeof EUI18n !== 'undefined') EUI18n.onChange(() => { if (this.body && this.body.querySelector('.eu-door')) this.renderDoor(); });
        // The server's own confirmation of a load: the table says so out loud,
        // because a save that quietly did nothing looks exactly like one that worked.
        EUNet.on('ack', a => {
            if (!a || a.cmd !== 'load') return;
            this.toast_('Лобби сохранения открыто. Выберите своё место.', 'good');
            const line = this.all(document, '.eu-restored')[0];
            if (line) line.textContent = 'Лобби сохранения открыто';
        });
        EUNet.on('save', data => {
            if (!data || typeof data.save !== 'string') return;
            const a = document.createElement('a'), url = URL.createObjectURL(new Blob([data.save], { type: 'application/json' }));
            a.href = url; a.download = data.name || 'eu4-save.json'; document.body.appendChild(a); a.click(); a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
        });
        EUNet.on('closed', () => { if (this.open) this.render(); });
        EUNet.on('open', () => { /* the view that follows is what matters */ });

        const saved = (typeof Store !== 'undefined' && Store.get('euTab')) || 'table';
        this.show(this.TABS.some(t => t[0] === saved) ? saved : 'table');
        // The page opens the table itself (index.html calls openPanel), so the
        // old ?eu flag is not needed; keeping it would only open the panel twice.
        return this;
    },

    // --- shell ------------------------------------------------------------
    build() {
        this.root = document.createElement('div');
        this.root.id = 'eu-overlay';
        if (typeof EUContentUI !== 'undefined') EUContentUI.installDisabledHints?.(this.root, b => b.dataset.disabledReason || b.title || b.form?.querySelector(':disabled option')?.textContent);
        this.root.className = 'eu-overlay';
        this.root.setAttribute('aria-hidden', 'true');
        this.root.innerHTML = `
            <div class="eu-panel" role="dialog" aria-label="Europa Universalis">
                <header class="eu-head">
                    <h1>${EU_PANEL_TITLE} <span class="eu-sub">1444</span></h1>
                    <nav class="eu-tabs" role="tablist"></nav>
                    <span class="eu-conn" data-conn>локально</span>
                    <button class="eu-close" type="button" aria-label="Закрыть">×</button>
                </header>
                <div class="eu-body"></div>
                <div class="eu-toast" data-toast role="status"></div>
                <footer class="eu-foot">
                    <span class="eu-foot-src">текст корпуса · EU4/transcription</span>
                    <span class="eu-foot-net">сервер держит состояние и историю</span>
                </footer>
            </div>`;
        document.body.appendChild(this.root);
        this.body = this.pick(this.root, '.eu-body');
        this.toastEl = this.pick(this.root, '[data-toast]');
        this.connEl = this.pick(this.root, '[data-conn]');

        const nav = this.pick(this.root, '.eu-tabs');
        for (const [id, title] of this.TABS) {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'eu-tab';
            b.dataset.tab = id;
            b.textContent = title;
            b.addEventListener('click', () => this.show(id));
            nav.appendChild(b);
        }
        this.pick(this.root, '.eu-close').addEventListener('click', () => this.hide());

        const launcher = document.createElement('button');
        launcher.type = 'button';
        launcher.className = 'eu-launch';
        launcher.textContent = 'EU4';
        launcher.title = 'Europa Universalis — Цена власти (F8)';
        launcher.addEventListener('click', () => this.toggle());
        document.body.appendChild(launcher);

        window.addEventListener('keydown', e => {
            if (e.key === 'F8') { e.preventDefault(); this.toggle(); }
            if (e.key === 'Escape' && this.open) this.hide();
        });
    },

    openPanel() {
        this.open = true;
        this.root.classList.add('on');
        this.root.setAttribute('aria-hidden', 'false');
        this.render();
    },

    hide() {
        this.open = false;
        this.root.classList.remove('on');
        this.root.setAttribute('aria-hidden', 'true');
    },

    toggle() { this.open ? this.hide() : this.openPanel(); },

    show(tab) {
        this.tab = tab;
        for (const b of this.root.querySelectorAll('.eu-tab') || []) {
            b.classList.toggle('on', b.dataset.tab === tab);
            b.setAttribute('aria-selected', String(b.dataset.tab === tab));
        }
        if (typeof Store !== 'undefined') Store.set('euTab', tab);
        this.render();
    },

    /**
     * The element marked with `sel` inside `root`. The markup is built with
     * innerHTML, so the panel asks the browser for the real node — and in the
     * node:vm tests the shim answers in the same way.
     */
    pick(root, sel) {
        const el = root && root.querySelector ? root.querySelector(sel) : null;
        if (!el) throw new Error('панель: нет элемента ' + sel);
        return el;
    },

    /** One place that redraws the current tab. */
    render() {
        if (!this.root) return;
        this.paintConn();
        this.body.innerHTML = '';
        if (this.tab === 'table') this.renderTable();
        else if (this.tab === 'mat') this.renderMat();
        else if (this.tab === 'hand') this.renderHand();
        else if (this.tab === 'army') this.renderArmy();
        else if (this.tab === 'war') this.renderWar();
        else if (this.tab === 'diplo') this.renderDiplo();
        else if (this.tab === 'trade') this.renderTrade();
        else if (this.tab === 'events') this.renderEvents();
        else if (this.tab === 'sieges') this.renderSieges();
        else if (this.tab === 'final') this.renderFinal();
        else if (this.tab === 'rebels') this.renderRebels();
        else if (this.tab === 'chars') this.renderChars();
        else if (this.tab === 'ideas') this.renderIdeas();
        else if (this.tab === 'realms') this.renderRealms();
        else if (this.tab === 'bots') this.renderBots();
        else if (this.tab === 'icons') this.renderIcons();
        else this.renderRules();
    },

    paintConn() {
        if (!this.connEl) return;
        const on = EUNet.state === 'on';
        this.connEl.textContent = !EUNet.code ? 'не за столом'
            : (on ? 'код ' + EUNet.code : (EUNet.state === 'lost' ? 'связь потеряна' : 'соединение…'));
        this.connEl.dataset.state = !EUNet.code ? 'off' : (on ? 'on' : 'wait');
    },

    // --- data from the server ---------------------------------------------
    onView(view) {
        if (!view || view.rooms) return;
        this.view = view;
        if (this.open && this.tab === 'table') this.render();
        else this.paintConn();
    },

    toast_(text, kind = 'note') {
        if (!this.toastEl) return;
        this.toastEl.textContent = text;
        this.toastEl.dataset.kind = kind;
        this.toastEl.classList.add('on');
        clearTimeout(this.toast);
        this.toast = setTimeout(() => this.toastEl.classList.remove('on'), EU_TOAST_MS);
    },

    /** Send a command; the answer arrives as a new view (or a refusal toast). */
    cmd(name, payload) {
        EUNet.send(Object.assign({ t: name }, payload || {}));
    },

    // --- tab: the table ---------------------------------------------------
    renderTable() {
        const v = this.view;
        if (!EUNet.code || !v) { this.renderDoor(); return; }
        const wrap = document.createElement('div');
        wrap.className = 'eu-table';

        const head = document.createElement('div');
        head.className = 'eu-table-head';
        const scenario = v.opts && v.opts.scenario
            ? (((EU_DATA.scenarios && EU_DATA.scenarios.scenarios) || []).find(s => s.id === v.opts.scenario) || null)
            : null;
        head.innerHTML = `<div><span class="eu-table-code">${esc(EUNet.code)}</span>
                <span class="eu-table-phase">${esc(phaseLabel(v.phase))}</span>
                ${scenario ? `<span class="eu-table-scenario">${esc(scenario.id)}: ${esc(scenario.title)}</span>` : ''}</div>
            <div class="eu-table-tools"><button type="button" data-act="leave">${esc(t('leave.table'))}</button></div>`;
        this.pick(head, '[data-act="leave"]').addEventListener('click', () => {
            EUNet.leave();
            this.view = null;
            this.render();
        });
        wrap.appendChild(head);

        if (v.resume) {
            const box = document.createElement('div');
            box.innerHTML = EUContentUI.resumeLobby(v, EUNet.state === 'on');
            for (const b of this.all(box, '[data-resume-seat]')) b.addEventListener('click', () => this.cmd('chooseResumeSeat', { seat: b.getAttribute('aria-pressed') === 'true' ? null : Number(b.dataset.resumeSeat) }));
            const mine = v.seats.find(s => s.you);
            this.pick(box, '[data-resume-ready]').addEventListener('click', () => this.cmd('setReady', { ready: !mine?.ready }));
            wrap.appendChild(box); this.body.appendChild(wrap); return;
        }
        const seats = document.createElement('div');
        seats.className = 'eu-seats';
        const free = v.opts.maxSeats - v.seats.length;
        for (const s of v.seats) seats.appendChild(this.seatCard(s, v));
        for (let i = 0; i < free; i++) {
            const empty = document.createElement('div');
            empty.className = 'eu-seat empty';
            empty.innerHTML = `<span>свободное место</span><code>${esc(EUNet.code)}</code>`;
            seats.appendChild(empty);
        }
        wrap.appendChild(seats);

        if (v.phase === 'lobby') {
            const bar = document.createElement('div');
            bar.className = 'eu-lobby-bar';
            bar.innerHTML = `<span class="eu-hint">${esc(this.lobbyHint(v))}</span>`;
            const ready = document.createElement('button');
            ready.type = 'button';
            ready.className = 'eu-btn';
            const mine = v.seats.find(s => s.you);
            ready.textContent = mine && mine.ready ? 'Я не готов' : 'Готов';
            ready.disabled = !mine || !mine.realm; ready.title = ready.disabled ? 'Сначала выберите державу.' : '';
            ready.addEventListener('click', () => this.cmd('setReady', { ready: !(mine && mine.ready) }));
            bar.appendChild(ready);
            if (v.you.role === 'host') {
                const start = document.createElement('button');
                start.type = 'button';
                start.className = 'eu-btn primary';
                start.textContent = 'Начать партию';
                start.addEventListener('click', () => this.cmd('start'));
                bar.appendChild(start);
            }
            wrap.appendChild(bar);
            if (v.scenarioPicker) wrap.appendChild(this.scenarioPicker(v.scenarioPicker));
            if (v.scenarioLobby) wrap.appendChild(this.scenarioLobby(v.scenarioLobby));
            if (v.missionChoice) wrap.appendChild(this.missionPick(v.missionChoice));
            if (v.provinceChoice) wrap.appendChild(this.provincePick(v.provinceChoice));
        }

        if (v.phase === 'play') {
            wrap.appendChild(this.phaseBar(v));
            if (v.action) wrap.appendChild(this.turnPanel(v));
        }
        wrap.appendChild(this.saveBar(v));
        const restored = document.createElement('p');
        restored.className = 'eu-restored';
        restored.setAttribute('role', 'status');
        wrap.appendChild(restored);
        wrap.appendChild(this.journal(v));
        this.body.appendChild(wrap);
    },

    /**
     * §4 (and the table's own habit): the game as a file. "Сохранить» downloads the
     * state the server holds; "Загрузить» reads one back into the lobby. Nothing is
     * kept in the browser, so a save is always the server's own state.
     */
    saveBar(v) {
        const box = document.createElement('div');
        box.className = 'eu-savebar';
        box.innerHTML = '<span class="eu-hint">Партия как файл: сохранение — состояние стола, '
            + 'загрузка — только в лобби</span>';
        const save = document.createElement('button');
        save.className = 'eu-btn';
        save.textContent = 'Сохранить';
        save.type = 'button';
        save.disabled = !EUNet.code || v?.you.role !== 'host'; save.title = save.disabled ? 'Сохранить партию может организатор комнаты.' : '';
        save.addEventListener('click', () => EUNet.save());
        box.appendChild(save);
        const load = document.createElement('button');
        load.type = 'button';
        load.className = 'eu-btn eu-load';
        load.textContent = 'Загрузить';
        load.disabled = !!v && (v.you.role !== 'host' || !(v.phase === 'lobby' || v.phase === 'over'));
        load.title = load.disabled ? 'Загрузить сохранение может организатор до начала или после завершения партии.' : '';
        box.appendChild(load);
        // A file picker, not a text box: the browser reads the file and hands the
        // server its text, and the server's own reader says what is wrong with it.
        const file = document.createElement('input');
        file.type = 'file';
        file.accept = 'application/json,.json';
        file.className = 'eu-load-file';
        file.style.display = 'none';
        file.addEventListener('change', () => {
            const picked = file.files && file.files[0];
            if (!picked) return;
            const reader = new FileReader();
            reader.onload = () => {
                if (typeof EUNet !== 'undefined' && EUNet.load) EUNet.load(String(reader.result || ''), this.body.querySelector('[data-name]')?.value || '');
            };
            reader.readAsText(picked);
            file.value = '';
        });
        load.addEventListener('click', () => file.click());
        box.appendChild(file);
        return box;
    },

    /** The clock of the Round: where we are and what the host may do next. */
    phaseBar(v) {
        const box = document.createElement('div');
        box.className = 'eu-phasebar';
        const phases = EURulesData.ROUND.PHASES.map(p =>
            `<span class="eu-phase${p === v.turn.phase ? ' on' : ''}">${esc(phaseName(p))}</span>`).join('');
        // The Draw Phase has no cards yet: say so instead of leaving a dead phase.
        const hint = v.turn.phase === 'draw'
            ? 'Раздача и решения игроков завершаются автоматически'
            : `Эпоха ${v.turn.age}, раунд ${v.turn.round}`;
        box.innerHTML = `<div class="eu-phases">${phases}</div>
            <span class="eu-hint">${esc(hint)}</span>`;
        if (v.you.role === 'host' && !(v.turn.phase === 'draw' && v.draw?.flow)) {
            const next = document.createElement('button');
            next.type = 'button';
            next.className = 'eu-btn primary';
            next.textContent = v.turn.phase === 'peace' ? v.peace.stepLabel : 'Следующая фаза';
            next.disabled = v.turn.phase === 'peace' && !v.peace.canStep; next.title = next.disabled ? 'Завершите решения текущего шага мира.' : '';
            next.addEventListener('click', () => this.cmd(v.turn.phase === 'peace' ? v.peace.phaseCommand : 'nextPhase'));
            box.appendChild(next);
        }
        return box;
    },

    /**
     * The Action Phase: whose Turn it is, who has passed, and what the next pass
     * pays. Everything is read from v.action — the panel never sorts seats itself.
     */
    turnPanel(v) {
        const a = v.action;
        const box = document.createElement('div');
        box.className = 'eu-turn';
        const mine = v.you.seat === a.seat;
        const who = a.seat == null ? 'фаза закрыта' : this.seatName(v, a.seat);
        const order = a.order.map(s => `<span class="eu-turn-passed">${esc(this.seatName(v, s))}</span>`).join('');
        box.innerHTML = `
            <div class="eu-turn-head">
                <span class="eu-turn-label">${v.turn.phase === 'action' ? 'Ход' : 'Сейчас'}</span>
                <b class="eu-turn-who${mine ? ' you' : ''}">${esc(who)}</b>
                <span class="eu-turn-first">${EUApp.ico('ducats', 14)} Первый игрок: ${esc(this.seatName(v, a.first))}</span>
            </div>
            ${order ? `<div class="eu-turn-order"><span class="eu-hint">Спасовали:</span>${order}</div>` : ''}
            ${a.final ? '<span class="eu-turn-final">Платные места кончились — после последнего действия пас засчитывается автоматически</span>' : ''}
            <div class="eu-turn-actions"></div>`;
        const actions = this.pick(box, '.eu-turn-actions');
        if (v.turn.phase !== 'action') {
            actions.innerHTML = '<span class="eu-hint">Ходы идут в фазе «Действия».</span>';
            return box;
        }
        if (!mine) {
            actions.innerHTML = `<span class="eu-hint">Ждём хода ${esc(who)}.</span>`;
            return box;
        }
        const needEvent = (a.events[v.you.seat] || 0) < (v.events?.perRound || 1);
        const ev = this.matButton('Взять событие', () => this.show('events'));
        ev.disabled = !needEvent; ev.title = needEvent ? '' : 'Все события этого раунда уже выбраны.';
        actions.appendChild(ev);
        if (a.final) return box;
        const pass = this.matButton(isZero(a.nextReward) ? 'Пас' : 'Пас · +' + fmt(a.nextReward),
            () => this.cmd('pass'));
        pass.className = 'eu-btn primary';
        pass.disabled = needEvent;
        pass.title = needEvent ? 'Сначала возьмите событие раунда' : 'Взять дукаты за порядок паса';
        actions.appendChild(pass);
        return box;
    },

    // --- tab: the Army -----------------------------------------------------
    /**
     * The Army: the Manpower Reserve, the armies on the table, and one form to
     * recruit. Prices come from v.army.prices; the panel adds nothing up except
     * what the player types, and that sum is only a preview of the command.
     */
    renderArmy() {
        const v = this.view;
        if (!v || v.you.seat == null || !v.mats[v.you.seat]) {
            this.body.innerHTML = '<p class="eu-lede">Войско видно у места с державой: сядьте за стол и выберите державу.</p>';
            return;
        }
        const mat = v.mats[v.you.seat];
        const army = v.army;
        const mine = army.mine || [];
        const wrap = document.createElement('div');
        wrap.className = 'eu-army';
        const unitName = t => UNIT_NAME[t] || t;
        wrap.innerHTML = `
            <header class="eu-army-head">
                <h2>Войско</h2>
                <div class="eu-reserve">
                    <span class="eu-res-label">Резерв</span>
                    <span class="eu-res-avail"><b>${army.reserve.available}</b> готовы</span>
                    <span class="eu-res-exh"><b>${army.reserve.exhausted}</b> устали</span>
                    <span class="eu-res-dep"><b>${army.reserve.deployed}</b> в строю</span>
                    <span class="eu-res-cap">ёмкость ${army.reserve.capacity}</span>
                </div>
                ${(army.supply || []).length ? `<div class="eu-supply">
                    <span class="eu-hint">В запасе (карта печатает «Not on Map»): ${army.supply
                        .map(u => u.count + ' × ' + unitName(u.type)).join(', ')}</span>
                </div>` : ''}
            </header>
            ${army.reserve.exhausted ? `<div class="eu-refresh-row">
                <span class="eu-hint">Усталых ${army.reserve.exhausted}: вернуть в строй — 1 военная власть за ${EURulesData.ARMY.REFRESH_PER_POWER}, ход не тратится.</span>
                <button type="button" class="eu-btn" data-refresh-all>Вернуть ${Math.min(army.reserve.exhausted, EURulesData.ARMY.REFRESH_PER_POWER)}</button>
            </div>` : ''}
            <section class="eu-armies">
                ${mine.length ? mine.map(a => `<article class="eu-army-card">
                    <header><b>${esc(a.where)}</b><span>${a.units.reduce((n, u) => n + u.count, 0)} отр.</span></header>
                    <ul>${a.units.map(u => `<li data-type="${u.type}">${EUApp.ico(u.mercenary ? 'mercenary' : 'infantry', 14)}
                        <span>${u.count} × ${unitName(u.type)}${u.allied ? ' (союзные)' : u.mercenary ? ' (наёмники)' : ''}</span>
                        <button type="button" class="eu-mini" data-disband="${a.where}|${u.type}|${u.mercenary ? 1 : 0}|${u.allied ? 1 : 0}">распустить</button></li>`).join('')}</ul>
                </article>`).join('') : '<p class="eu-lede">Армий пока нет: наберите войска ниже.</p>'}
            </section>
            <section class="eu-recruit">
                <h3>Набор · ${army.recruitMP} военной власти за всё действие</h3>
                <div class="eu-recruit-rows"></div>
                <div class="eu-recruit-foot">
                    <span class="eu-hint">Итого: <b data-total>0</b> дукатов</span>
                    <button type="button" class="eu-btn primary" data-buy disabled>Набрать</button>
                </div>
            </section>`;
        const rows = this.pick(wrap, '.eu-recruit-rows');
        // One row per unit type: where, how many, regular or mercenary.
        for (const type of Object.keys(army.prices)) {
            const price = army.prices[type];
            const row = document.createElement('div');
            row.className = 'eu-recruit-row';
            row.dataset.type = type;
            row.innerHTML = `<span class="eu-rr-name">${unitName(type)}</span>
                <input type="text" class="eu-rr-where" placeholder="область" aria-label="Область">
                <select class="eu-rr-kind" aria-label="Регуляр или наёмник">
                    <option value="regular">регуляр · ${fmt(price.regular)}</option>
                    ${price.allied === null || !army.reserve.alliedAvailable ? '' : `<option value="allied">союзный · ${fmt(price.allied)}</option>`}
                    ${price.mercenary === null ? '' : `<option value="mercenary">наёмник · ${fmt(price.mercenary)}</option>`}
                </select>
                <input type="number" class="eu-rr-count" min="0" max="99" value="0" aria-label="Сколько">
                <details><summary>Источники MC · авто</summary><select multiple class="eu-rr-sources" aria-label="Провинции Military Capacity">${(army.recruitSources || []).map(name => `<option value="${esc(name)}">${esc(name)}</option>`).join('')}</select><small>Пустой выбор — подобрать допустимое распределение.</small></details>`;
            rows.appendChild(row);
        }
        const buy = this.pick(wrap, '[data-buy]');
        const total = this.pick(wrap, '[data-total]');
        const read = () => {
            const lines = [];
            let sum = 0;
            for (const row of rows.children || []) {
                const count = Number(this.pick(row, '.eu-rr-count').value) || 0;
                const where = String(this.pick(row, '.eu-rr-where').value || '').trim();
                const kind = this.pick(row, '.eu-rr-kind').value;
                if (!count || !where) continue;
                const price = army.prices[row.dataset.type];
                sum += price[kind] * count;
                lines.push({ where, type: row.dataset.type, count, sources: Array.from(this.pick(row, '.eu-rr-sources').selectedOptions || []).map(o => o.value), mercenary: kind === 'mercenary', ...(kind === 'allied' ? { allied: true } : {}) });
            }
            return { lines, sum: Math.round(sum * 10) / 10 };
        };
        const refresh = () => {
            const { lines, sum } = read();
            total.textContent = fmt(sum);
            buy.title = !lines.length ? 'Выберите отряды для набора.' : sum > mat.ducats ? `Требуется ${sum} дукатов, у вас ${mat.ducats}.` : mat.monarch.mil < army.recruitMP ? `Требуется ${army.recruitMP} военной власти, у вас ${mat.monarch.mil}.` : '';
            buy.disabled = !!buy.title;
        };
        for (const row of rows.children || []) {
            for (const el of ['.eu-rr-count', '.eu-rr-where']) {
                const input = this.pick(row, el);
                input.addEventListener('input', refresh);
                input.addEventListener('change', refresh);
            }
            this.pick(row, '.eu-rr-kind').addEventListener('change', refresh);
        }
        buy.addEventListener('click', () => {
            const { lines } = read();
            if (lines.length) this.cmd('recruit', { lines });
        });
        refresh();
        const refreshAll = wrap.querySelector && wrap.querySelector('[data-refresh-all]');
        if (refreshAll) {
            refreshAll.addEventListener('click', () => {
                // "Serfdom": Unrest in calm Towns instead of Military Power, 4 Manpower each.
                if ((v.ideas?.mine || []).some(i => i.title === 'Serfdom')) {
                    const calm = (mat.towns || []).filter(t => !t.unrest && !t.occupiedBy && !t.rebel).map(t => t.name);
                    const count = Math.min(army.reserve.exhausted, EURulesData.ARMY.SERFDOM_REFRESH_PER_UNREST * calm.length);
                    if (!count) return;
                    const needed = Math.ceil(count / EURulesData.ARMY.SERFDOM_REFRESH_PER_UNREST);
                    this.cmd('refreshManpower', { count, unrestTowns: calm.slice(0, needed) });
                    return;
                }
                const per = (v.ideas?.mine || []).some(i => i.title === 'Mass Conscription') ? EURulesData.ARMY.MASS_CONSCRIPTION_REFRESH : EURulesData.ARMY.REFRESH_PER_POWER;
                this.cmd('refreshManpower', { count: Math.min(army.reserve.exhausted, per) });
            });
        }
        // Disbanding a unit the Realm owns: one button per unit on the mat.
        for (const btn of this.all(wrap, '[data-disband]')) {
            btn.addEventListener('click', () => {
                const [where, type, merc, allied] = String(btn.dataset.disband).split('|');
                this.cmd('disband', { where, type, count: 1, mercenary: merc === '1', allied: allied === '1' });
            });
        }
        this.body.appendChild(wrap);
    },

    /** Every element of a selector inside a node (the shim answers in tests too). */
    all(root, sel) {
        return root && root.querySelectorAll ? Array.from(root.querySelectorAll(sel)) : [];
    },

    // --- tab: the war map and the battle -----------------------------------
    /**
     * The War tab: every Area that holds Units, a march to a neighbouring Area,
     * and the open Battles with their dice. Nothing here computes a hit or a
     * loss: the view carries the dice, and the panel only shows them.
     */
    renderWar() {
        const v = this.view;
        if (!v || v.you.seat == null) {
            this.body.innerHTML = '<p class="eu-lede">Война видна за столом: сядьте за него и выберите державу.</p>';
            return;
        }
        const seat = v.you.seat;
        const mine = ((v.mats[seat] && v.mats[seat].armies) || []).filter(a => a.onMap !== false);
        const battles = v.battles || [];
        const unitName = t => UNIT_NAME[t] || t;
        const wrap = document.createElement('div');
        wrap.className = 'eu-war';

        // Every Area with somebody's Units: who stands where, in one list.
        const areas = new Map();
        for (const [key, mat] of Object.entries(v.mats || {})) {
            for (const army of (mat.armies || []).filter(a => a.onMap !== false)) {
                const line = areas.get(army.where) || { where: army.where, sides: [] };
                line.sides.push({ seat: Number(key), units: army.units });
                areas.set(army.where, line);
            }
        }
        const myPlaces = mine.map(a => a.where);
        const war = v.war;
        const neighbours = where => (v.adjacency[where] || []);

        wrap.innerHTML = `
            <header class="eu-war-head">
                <h2>Война</h2>
                <span class="eu-hint">Поход — ${war.move} области за ${war.mp} военной власти; попадание — символ своего отряда на кубике.</span>
            </header>
            <section class="eu-war-map">
                ${areas.size ? [...areas.values()].map(a => `<article class="eu-area${myPlaces.includes(a.where) ? ' mine' : ''}">
                    <header><b>${esc(a.where)}</b>
                        <span>${a.sides.map(x => this.seatName(v, x.seat) + ' · ' + x.units.reduce((n, u) => n + u.count, 0)).join(' / ')}</span>
                    </header>
                    <ul>${a.sides.map(x => `<li>${this.seatName(v, x.seat)}:
                        ${x.units.map(u => `${u.count} × ${unitName(u.type)}${u.mercenary ? ' (наём.)' : ''}`).join(', ')}</li>`).join('')}</ul>
                    ${myPlaces.includes(a.where) ? `<div class="eu-area-acts">
                        ${neighbours(a.where).map(to => `<button type="button" class="eu-btn march" data-from="${esc(a.where)}" data-to="${esc(to)}">→ ${esc(to)}</button>`).join('')
                            || '<span class="eu-hint">Соседей на карте нет: задайте связи областей (adjacency).</span>'}
                    </div>` : ''}
                </article>`).join('') : '<p class="eu-lede">Войск на столе нет: наберите их во вкладке «Войско».</p>'}
            </section>
            <section class="eu-battles">
                <h3>Сражения</h3>
                ${battles.length ? battles.map(b => {
                    const open = b.open;
                    const d = b.dice;
                    const roll = d ? `<div class="eu-dice">
                        <div class="eu-dice-side"><b>${this.sideName(v, b, b.attacker)}</b>
                            ${d.attacker.rolls.map(r => `<i class="eu-die ${r}">${DIENAME[r] || ''}</i>`).join('')}
                            <span>${d.atkHits} поп.</span></div>
                        <div class="eu-dice-side"><b>${this.sideName(v, b, b.defender)}</b>
                            ${d.defender.rolls.map(r => `<i class="eu-die ${r}">${DIENAME[r] || ''}</i>`).join('')}
                            <span>${d.defHits} поп.</span></div>
                    </div>` : '';
                    const acts = open ? `<div class="eu-battle-acts">
                        ${b.canFight ? `<button type="button" class="eu-btn primary" data-fight="${esc(b.where)}">Бросить кубики</button>` : ''}
                        ${b.retreatOptions?.length ? `<label>Куда<select data-retreat-to>${b.retreatOptions.map(to => `<option value="${esc(to)}">${esc(to)}</option>`).join('')}</select></label><button type="button" class="eu-btn" data-retreat="${esc(b.where)}">Отступить · −${war.retreatLoss}</button>` : ''}
                    </div>` : `<p class="eu-hint">Итог: ${b.winner == null ? 'ничья — на поле не осталось войск' : 'победа ' + this.sideName(v, b, b.winner)}
                        · осталось ${b.left ? Object.entries(b.left).map(([s, n]) => this.seatName(v, Number(s)) + ' ' + n).join(', ') : ''}</p>`;
                    return `<article class="eu-battle${open ? ' open' : ' done'}">
                        <header><b>${esc(b.where)}</b>
                            <span>${this.sideName(v, b, b.attacker)} против ${this.sideName(v, b, b.defender)}${open ? ' · раунд ' + b.round : ''}</span></header>
                        ${roll}${acts}</article>`;
                }).join('') : '<p class="eu-lede">Сражений нет.</p>'}
            </section>
            ${this.navalBlock(v, seat)}
            <section class="eu-npr">
                <h3>Державы без игрока</h3>
                <p class="eu-hint">${esc(v.npr.said)}</p>
                ${v.npr.enemies.length ? v.npr.enemies.map(e => `<article class="eu-npr-row">
                    <header><b>${esc(e.name)}</b><span>сила ${e.strength} · областей ${e.areas.length} · провинций ${e.provinces}</span></header>
                    <ul>${e.defence.map(d => `<li>${esc(d.where)}: оборона ${d.units} (MC ${d.mc}${d.ally ? ', союзник — вдвое меньше' : ''})${d.capitalArea ? ' · столичная область' : ''}
                        <button type="button" class="eu-mini" data-npr-defend="${esc(e.id)}" data-where="${esc(d.where)}">Бой с обороной</button></li>`).join('')}</ul>
                </article>`).join('') : '<p class="eu-lede">Войн с державами без игрока нет.</p>'}
                <details class="eu-npr-list">
                    <summary>Объявить войну державе без игрока (${v.npr.othersTotal})</summary>
                    <ul>${v.npr.others.map(o => `<li><b>${esc(o.name)}</b><span>налог ${o.tax}</span>
                        <button type="button" class="eu-mini" data-npr-war="${esc(o.id)}">Война</button></li>`).join('')}</ul>
                </details>
                ${v.npr.canInvade ? '<button type="button" class="eu-btn" data-npr-invade>Вторжение NPR (шаг B)</button>'
                    : '<p class="eu-hint">Вторжение NPR — в фазе «Мир и повстанцы».</p>'}
            </section>`;
        for (const btn of this.all(wrap, '[data-npr-war]')) {
            btn.addEventListener('click', () => this.cmd('warOnNpr', { realm: btn.dataset.nprWar }));
        }
        for (const btn of this.all(wrap, '[data-npr-defend]')) {
            btn.addEventListener('click', () => this.cmd('defendNpr', { where: btn.dataset.where, npr: btn.dataset.nprDefend }));
        }
        const invade = this.all(wrap, '[data-npr-invade]')[0];
        if (invade) invade.addEventListener('click', () => this.cmd('nprInvade', {}));
        // A march is one command: 1 Military Power and the Turn.
        for (const btn of this.all(wrap, '[data-to]')) {
            btn.addEventListener('click', () => this.cmd('move', { from: btn.dataset.from, to: btn.dataset.to }));
        }
        for (const btn of this.all(wrap, '[data-fight]')) {
            btn.addEventListener('click', () => this.cmd('fight', { where: btn.dataset.fight }));
        }
        for (const btn of this.all(wrap, '[data-naval]')) {
            btn.addEventListener('click', () => this.sendNaval(v, seat, btn.dataset.from, btn.dataset.to, btn.dataset.slot === '1'));
        }
        for (const btn of this.all(wrap, '[data-retreat]')) {
            btn.addEventListener('click', () => this.cmd('retreat', { where: btn.dataset.retreat, to: btn.parentElement.querySelector('[data-retreat-to]').value }));
        }
        this.body.appendChild(wrap);
    },

    /**
     * The Final Scoring (§4.7) as the table counted it. The numbers are the rule's,
     * stored at the end (`view.final`); this panel only prints them.
     */
    renderFinal() {
        const v = this.view;
        const f = v && v.final;
        if (!f) {
            this.body.innerHTML = '<p class="eu-lede">Итог откроется, когда партия окончена: '
                + 'в колодах не осталось событий, или у державы 100+ престижа и отрыв в 20, или все города и вассалы на доске.</p>';
            return;
        }
        const label = {
            tax: 'налог (база и вассалы)', cores: 'ядра', marriages: 'браки', alliances: 'союзы',
            papal: 'Папская курия', emperor: 'Император (ИА)', stability: 'стабильность ×2',
            occupied: 'занятые города', interest: 'проценты', missions: 'миссии в руке (выполнены)',
        };
        const reasons = { events: 'в колодах не осталось карт событий', prestige: '100+ престижа и отрыв в 20',
            towns: 'все города и вассалы на доске', ages: 'конец четвёртой эпохи' };
        const winners = (f.winners || []).map(x => this.seatName(v, x)).join(', ');
        const wrap = document.createElement('div');
        wrap.className = 'eu-final';
        wrap.innerHTML = `
            <header class="eu-final-head">
                <h2>Итог партии</h2>
                <span class="eu-hint">Конец: ${esc(reasons[f.reason] || f.reason || '—')}</span>
                <p><b>Победитель:</b> ${esc(winners || 'никто')}${(f.winners || []).length > 1 ? ' (общая победа)' : ''}</p>
            </header>
            <table class="eu-final-table">
                <thead><tr><th>Место</th><th>Держава</th><th>Трек</th><th>За что начислен престиж</th><th>Престиж</th><th>Монарх</th><th>Дукаты</th></tr></thead>
                <tbody>${f.rows.map((row, i) => `<tr${(f.winners || []).includes(row.seat) ? ' class="win"' : ''}>
                    <td>${i + 1}</td>
                    <td>${esc(this.seatName(v, row.seat))} · ${esc(this.realmName(row.realm))}</td>
                    <td>${esc(String(row.track))}</td>
                    <td><ul class="eu-final-parts">${Object.entries(row.parts).filter(([, n]) => n !== 0)
                        .map(([k, n]) => `<li>${esc(label[k] || k)}: ${esc(String(n))}</li>`).join('')}</ul></td>
                    <td><b>${esc(String(row.prestige))}</b></td>
                    <td>${esc(String(row.monarch))}</td>
                    <td>${esc(String(row.ducats))}</td></tr>`).join('')}</tbody>
            </table>`;
        this.body.appendChild(wrap);
    },

    /**
     * One sailing: the Ships the Army at `from` has (all of them, or only Light
     * Ships to a Trade Protection slot), sent as the `naval` command's own lines.
     */
    sendNaval(v, seat, from, to, slot) {
        const army = ((v.mats[seat] && v.mats[seat].armies) || []).find(a => a.where === from);
        const sea = EURulesData.ARMY.SEA;
        const lines = ((army && army.units) || [])
            .filter(u => sea.includes(u.type) && (!slot || u.type === 'lightShip'))
            .map(u => ({ from, type: u.type, count: u.count }));
        if (!lines.length) {
            this.toast_(slot ? 'в слот торговли встаёт только лёгкий корабль' : 'в этом месте нет кораблей', 'warn');
            return;
        }
        this.cmd('naval', Object.assign({ to, lines }, slot ? { slots: 1 } : {}));
    },

    /**
     * The sea of this seat (rules/05, 09b): its Ships, the Ports they lie in, and
     * the Sea spaces each one reaches this turn. The list is the rule's own
     * (`view.naval`); the panel only prints it and sends the choice as `naval`.
     */
    navalBlock(v, seat) {
        const mat = (v.mats && v.mats[seat]) || {};
        const sea = EURulesData.ARMY.SEA;
        const unitName = t => UNIT_NAME[t] || t;
        const ships = (mat.armies || []).filter(a => (a.units || []).some(u => sea.includes(u.type)));
        if (!ships.length) return '<section class="eu-naval"><h3>Флот</h3><p class="eu-hint">Кораблей нет. Строятся в своём порту (Recruit).</p></section>';
        const reach = v.naval || [];
        return `<section class="eu-naval">
            <h3>Флот</h3>
            <p class="eu-hint">Выход в море — ${EURulesData.NAVAL.ACTIVATION_MP} военная власть; до ${EURulesData.NAVAL.RANGE} пространств. Лёгкий корабль может встать в слот торговли.</p>
            <ul>${ships.map(a => `<li><b>${esc(a.where)}</b>: ${a.units.filter(u => sea.includes(u.type))
                .map(u => `${u.count} × ${esc(unitName(u.type))}`).join(', ')}
                <div class="eu-area-acts">${reach.filter(r => r.from === a.where).map(r => `<button type="button" class="eu-btn march" data-naval data-from="${esc(a.where)}" data-to="${esc(r.to)}">→ ${esc(r.to)}${r.battle ? ' · бой' : ''}</button>`
                    + (!r.battle && r.slots > 0 && a.units.some(u => u.type === 'lightShip') ? `<button type="button" class="eu-mini" data-naval data-slot="1" data-from="${esc(a.where)}" data-to="${esc(r.to)}">лёгкие — в слот торговли</button>` : '')).join('')}</div>
            </li>`).join('')}</ul>
        </section>`;
    },

    // --- tab: diplomacy ----------------------------------------------------
    /**
     * Diplomacy: the Wars on the table with the victory condition they meet,
     * the Realm's Marriages and Alliances, and one form per Diplomatic Action.
     * Every limit printed here comes from view.diplo, never from the panel.
     */
    renderDiplo() {
        const v = this.view;
        if (!v || v.you.seat == null || !v.mats[v.you.seat]) {
            this.body.innerHTML = '<p class="eu-lede">Дипломатия видна за столом: сядьте за него и выберите державу.</p>';
            return;
        }
        const seat = v.you.seat;
        const mat = v.mats[seat];
        const d = v.diplo;
        const me = mat.id;
        const others = Object.values(v.mats).filter(m => m && m.id !== me);
        const nameOf = realm => {
            const found = Object.values(v.mats).find(m => m && m.id === realm);
            const seatOf = found ? Number(Object.keys(v.mats).find(k => v.mats[k] === found)) : null;
            return found ? this.seatName(v, seatOf) + ' (' + found.name + ')' : realm;
        };
        const victoryLabel = { total: 'полная победа', partial: 'частичная победа', surrender: 'сдача',
            inconclusive: 'без перевеса', npr: 'держава без игрока: победа по областям' };
        const wrap = document.createElement('div');
        wrap.className = 'eu-diplo';
        const influence = (mat.influence || []);
        wrap.innerHTML = `
            <header class="eu-diplo-head">
                <h2>Дипломатия</h2>
                <span class="eu-hint">Влияние: до ${d.influencePerTurn} в область за ход, до ${d.influenceMax} всего;
                    2-й жетон и далее — 1 дипломатия или ${d.influenceDucats} дуката.</span>
            </header>
            <section class="eu-wars">
                <h3>Войны</h3>
                ${d.wars.length ? d.wars.map(w => `<article class="eu-war-card">
                    <header><b>${nameOf(w.attacker)} против ${nameOf(w.defender)}</b>
                        <span>${victoryLabel[w.victory.kind] || w.victory.kind}${w.victory.winner ? ' · ' + nameOf(w.victory.winner) : ''}</span></header>
                    <p class="eu-hint">Войска: ${w.atkUnits} против ${w.defUnits}${w.casus ? ' · есть повод' : ' · без повода'}</p>
                    ${[w.attacker, w.defender].includes(me) ? `<div class="eu-war-acts">
                        <button type="button" class="eu-btn" data-disabled-reason="${esc(v.peace?.wars.find(p => p.enemy === (w.attacker === me ? w.defender : w.attacker))?.terms.find(t => t.id === 'white')?.help || 'Белый мир предлагают на шаге заключения мира.')}" data-peace="${esc(w.attacker === me ? w.defender : w.attacker)}" ${v.peace?.wars.find(p => p.enemy === (w.attacker === me ? w.defender : w.attacker))?.terms.find(t => t.id === 'white')?.ok ? '' : 'disabled'}>Белый мир</button>
                        ${w.victory.winner === me ? `<button type="button" class="eu-btn primary" data-terms="${esc(w.attacker === me ? w.defender : w.attacker)}">Условия мира</button>` : ''}
                        ${w.victory.winner === me ? `<div class="eu-terms" data-terms-list="${esc(w.attacker === me ? w.defender : w.attacker)}"></div>` : ''}
                        ${v.peace?.wars.find(p => p.enemy === (w.attacker === me ? w.defender : w.attacker))?.canSurrender ? `<button type="button" class="eu-btn" data-surrender="${esc(w.attacker === me ? w.defender : w.attacker)}">Сдаться · −${d.surrenderPrestige}</button>` : ''}
                    </div>` : ''}
                </article>`).join('') : '<p class="eu-lede">Войн нет: стол в мире.</p>'}
            </section>
            <section class="eu-ties">
                <div class="eu-tie"><h3>Браки · ${d.marriages.length}/${d.maxMarriages}</h3>
                    <p>${d.marriages.length ? d.marriages.map(m => {
                        const id = m && typeof m === 'object' ? m.realm : m;
                        return nameOf(id) + ((d.disputed || []).includes(id) ? ' (спорное)' : '');
                    }).join(', ') : '—'}</p></div>
                <div class="eu-tie"><h3>Союзы · ${d.alliances.length}/${d.maxAlliances}</h3>
                    <p>${d.alliances.length ? d.alliances.map(nameOf).join(', ') : '—'}</p></div>
                <div class="eu-tie"><h3>Влияние</h3>
                    <p>${influence.length ? influence.map(i => esc(i.area) + ' ' + i.value).join(', ') : '—'}</p></div>
            </section>
            <section class="eu-diplo-form">
                <h3>Действия</h3>
                <div class="eu-diplo-rows"></div>
            </section>`;
        const rows = this.pick(wrap, '.eu-diplo-rows');
        const realmOptions = others.map(m => `<option value="${esc(m.id)}">${esc(m.name)}</option>`).join('');
        const row = (id, label, inner) => {
            const el = document.createElement('div');
            el.className = 'eu-diplo-row';
            el.dataset.act = id;
            el.innerHTML = `<span class="eu-dr-name">${label}</span>${inner}`;
            rows.appendChild(el);
            return el;
        };
        // The Areas are the printed ones: a datalist turns the free text into the
        // map's own names, so "Aragon" and "ARAGON" can no longer be two Areas.
        const areaNames = (v.diplo && v.diplo.areas) || [];
        const pick = row('influence', 'Влияние',
            `<input type="text" class="eu-dr-area" placeholder="область" aria-label="Область влияния"
                 list="eu-area-names">
             <datalist id="eu-area-names">${areaNames.map(a => `<option value="${esc(a.name || a)}"${a.left ? ' label="вне HRE"' : ''}></option>`).join('')}</datalist>
             <input type="number" class="eu-dr-count" min="1" max="${d.influencePerTurn}" value="1" aria-label="Сколько">
             <label class="eu-dr-check"><input type="checkbox" class="eu-dr-ducats"> дукатами</label>
             <button type="button" class="eu-mini" data-do="influence">Вложить</button>`);
        const allowed = d.options || { marriage: [], alliance: [], forge: [] };
        const relationOptions = key => others.filter(m => allowed[key].includes(m.id)).map(m => `<option value="${esc(m.id)}">${esc(m.name)}</option>`).join('');
        const marry = row('royalMarriage', 'Брак с PR · 1 DIP',
            `<select class="eu-dr-realm" aria-label="Держава для брака">${relationOptions('marriage')}</select>
             <select class="eu-dr-deck" aria-label="Тип карты за брак"><option value="ADM">ADM</option><option value="DIP" selected>DIP</option><option value="MIL">MIL</option></select>
             <label class="eu-dr-check"><input type="checkbox" class="eu-dr-alliance"> также союз · +1 DIP</label>
             <button type="button" class="eu-mini" data-do="royalMarriage" data-disabled-reason="Нет доступной державы для брака." ${allowed.marriage.length ? '' : 'disabled'}>Предложить</button>`);
        const ally = row('alliance', 'Союз с PR · 1 DIP',
            `<select class="eu-dr-realm" aria-label="Держава для союза">${relationOptions('alliance')}</select><button type="button" class="eu-mini" data-do="alliance" data-disabled-reason="Нет доступной державы для союза." ${allowed.alliance.length ? '' : 'disabled'}>Предложить</button>`);
        const forge = row('forgeAlliance', 'Союз с NPR · 1–3 DIP',
            `<select class="eu-dr-realm" aria-label="NPR для союза">${allowed.forge.map(r => `<option value="${esc(r.id)}">${esc(r.name)} · ${r.price} DIP</option>`).join('')}</select>
             <button type="button" class="eu-mini" data-do="forgeAlliance" data-disabled-reason="Нет доступной державы для укрепления союза." ${allowed.forge.length ? '' : 'disabled'}>Заключить</button>`);
        const war = row('declareWar', 'Война',
            `<select class="eu-dr-realm">${realmOptions}</select>
             <label class="eu-dr-check"><input type="checkbox" class="eu-dr-casus"> есть повод</label>
             <button type="button" class="eu-mini" data-do="declareWar">Объявить</button>`);
        const send = (name, el, payload) => {
            const btn = this.pick(el, `[data-do="${name}"]`);
            btn.addEventListener('click', () => {
                const sent = typeof payload === 'function' ? payload() : payload;
                if (sent) this.cmd(name, sent);
            });
        };
        send('influence', pick, () => {
            const area = String(this.pick(pick, '.eu-dr-area').value || '').trim();
            if (!area) return null;
            return { area, count: Number(this.pick(pick, '.eu-dr-count').value) || 1,
                ducats: !!this.pick(pick, '.eu-dr-ducats').checked };
        });
        send('royalMarriage', marry, () => ({ realm: this.pick(marry, '.eu-dr-realm').value,
            deck: this.pick(marry, '.eu-dr-deck').value, alliance: this.pick(marry, '.eu-dr-alliance').checked }));
        send('alliance', ally, () => ({ realm: this.pick(ally, '.eu-dr-realm').value }));
        send('forgeAlliance', forge, () => ({ realm: this.pick(forge, '.eu-dr-realm').value }));
        send('declareWar', war, () => ({ realm: this.pick(war, '.eu-dr-realm').value,
            casus: !!this.pick(war, '.eu-dr-casus').checked }));
        for (const btn of this.all(wrap, '[data-peace]')) {
            btn.addEventListener('click', () => this.cmd('peace', { realm: btn.dataset.peace, white: true }));
        }
        // §10: "only 1 Peace Term may be chosen per War" — so the button opens the
        // printed list, and only a Term the rules allow is offered as pressable.
        for (const btn of this.all(wrap, '[data-terms]')) {
            btn.addEventListener('click', () => {
                const realm = btn.dataset.terms;
                const list = this.all(wrap, '[data-terms-list]').find(el => el.dataset.termsList === realm);
                if (!list) return;
                const war = (v.peace.wars || []).find(x => x.enemy === realm);
                if (!war) return;
                list.innerHTML = war.terms.map(t => `<button type="button" class="eu-btn${t.ok ? '' : ' off'}"
                    data-term="${esc(t.id)}"${t.ok ? '' : ' disabled'} data-disabled-reason="${esc(t.help || t.hint)}" title="${esc(t.help || t.hint)}">${esc(t.title)}</button>`).join('');
                for (const b of list.children || []) {
                    b.addEventListener('click', () => this.cmd('peace', { realm, term: b.dataset.term }));
                }
            });
        }
        for (const btn of this.all(wrap, '[data-surrender]')) {
            btn.addEventListener('click', () => this.cmd('surrender', { realm: btn.dataset.surrender }));
        }
        const resolution = document.createElement('div');
        resolution.innerHTML = EUContentUI.peace(v);
        EUContentUI.bind(resolution, cmd => { const { t, ...payload } = cmd; this.cmd(t, payload); });
        wrap.appendChild(resolution);
        this.body.appendChild(wrap);
    },

    // --- tab: trade (§12) --------------------------------------------------
    /**
     * Trade: the card the Action revealed, its nodes with the Key Provinces, the
     * Trade Power table of every seat that stands in the node, and the two ways
     * out — take the income of a row or decline for 2 Ducats. Not a number is
     * computed here: the rows, the Ducats and the refusals come from the view.
     */
    /**
     * The Events tab (§16.2): the row dealt for this Round. A face-up card is
     * readable and takeable; a face-down one is only a back with the Ducats piled
     * on it, because its text is not on the table yet.
     */
    renderEvents() {
        const v = this.view;
        if (!v || v.you.seat == null || !v.mats[v.you.seat]) {
            this.body.innerHTML = '<p class="eu-lede">События видны за столом: сядьте за него и выберите державу.</p>';
            return;
        }
        const e = v.events;
        const my = !v.eventResolution && v.you.seat === v.turn.seat && v.turn.phase === 'action';
        const owe = (e.taken || 0) < e.perRound;
        const wrap = document.createElement('div');
        wrap.className = 'eu-events';
        // What the printed text does, and what it does not: both are printed, so a
        // card never looks stronger than the game plays it.
        const effects = (p) => {
            if (!p || (!p.steps.length && !p.refused.length)) return '';
            const done = p.steps.map(x => `<li class="${x.amount > 0 ? 'up' : 'down'}">${esc(x.name)}:
                ${x.amount > 0 ? '+' : ''}${x.amount}${x.where ? ' · ' + esc(x.where) : ''} · ${esc(x.resource)}</li>`).join('');
            const no = p.refused.map(x => `<li class="no">не исполнится: ${esc(x.why)}</li>`).join('');
            return `<ul class="eu-event-fx">${done}${no}</ul>`;
        };
        // §16.5: the symbols along the bottom edge of the card, in print order.
        const symbols = (sec) => {
            if (!sec || (!sec.keys.length && !sec.mortality)) return '';
            if (typeof EUPresentation !== 'undefined' && EUPresentation._glossary()) {
                return EUPresentation.eventSecondaryHtml(sec, v.scenarioLobby?.dnprs?.byColour || v.dnprAssignments);
            }
            const said = sec.keys.map(k => secondaryLabel(k)).filter(Boolean)
                .map(([title, off]) => `<li class="${off ? 'no' : ''}">${esc(title)}</li>`).join('');
            const shape = sec.mortality ? `<li>смертность персонажей: ${esc(sec.mortality)}</li>` : '';
            return `<ul class="eu-event-sym">${said}${shape}</ul>`;
        };
        const card = c => `<article class="eu-event${c.faceUp ? '' : ' back'}">
                <header><b>${c.faceUp ? esc(c.title) : 'Событие закрыто'}</b>
                    <span>${esc(c.id)}${c.mark ? ' · маркер ' + esc(c.mark) : ''}</span></header>
                ${c.ducats ? `<p class="eu-event-ducats">на карте ${c.ducats} дукат(ов)</p>` : ''}
                ${c.text ? `<p class="eu-event-text">${esc(typeof EUPresentation !== 'undefined' ? EUPresentation.eventText(c) : c.text)}</p>` : ''}
                ${c.options.length ? `<ol class="eu-event-opts">${c.options.map(o =>
                    `<li><b>${esc(o.key || o.choice)}) ${esc(o.title)}</b> — ${esc(typeof EUPresentation !== 'undefined' ? EUPresentation.eventOption(c.id, o).text : o.text)}
                        ${effects(o.preview)}</li>`).join('')}</ol>` : ''}
                ${!c.options.length && c.preview ? effects(c.preview) : ''}
                ${c.secondary ? symbols(c.secondary) : ''}
                ${c.faceUp && my && owe ? `<div class="eu-event-acts">
                    ${c.collective ? `${c.collective !== 'all' ? `<label>Участник события<select data-other-for="${esc(c.id)}">${v.seats.filter(s => s.realm && s.seat !== v.you.seat).map(s => `<option value="${s.seat}">${esc(s.name)}</option>`).join('')}</select></label>` : ''}<button type="button" class="eu-btn primary" data-event="${esc(c.id)}">Начать событие</button>` : c.options.length
                        ? c.options.map(o => `<button type="button" class="eu-btn primary" data-event="${esc(c.id)}" data-option="${esc(o.key || o.choice)}">Взять: ${esc(o.key || o.choice)}</button>`).join('')
                        : `<button type="button" class="eu-btn primary" data-event="${esc(c.id)}">Взять событие</button>`}
                </div>` : ''}
            </article>`;
        wrap.innerHTML = `
            <header class="eu-events-head">
                <h2>События</h2>
                <span class="eu-hint">Раунд ${v.turn.round}: на столе ${e.dealt}, в колоде ${e.left}.
                    Взятие даёт дукаты с карты и кладёт ${e.clue.ADD_PER_LEFT} дуката на каждую оставшуюся открытую.</span>
            </header>
            ${owe && my ? '<p class="eu-lede">Ваше действие события ещё не сделано: без него пасовать нельзя.</p>' : ''}
            ${EUContentUI.battles(v)}${EUContentUI.event(v)}
            <section class="eu-event-row">${e.cards.length ? e.cards.map(card).join('') : '<p class="eu-lede">Стол событий пуст.</p>'}</section>`;
        for (const b of this.all(wrap, '[data-event]')) {
            b.addEventListener('click', () => {
                const other = this.pick(wrap, `[data-other-for="${b.dataset.event}"]`);
                this.cmd('takeEvent', { event: b.dataset.event, option: b.dataset.option || undefined,
                    ...(other ? { other: Number(other.value) } : {}) });
            });
        }
        EUContentUI.bind(wrap, cmd => { const { t, ...payload } = cmd; this.cmd(t, payload); });
        this.body.appendChild(wrap);
    },

    /**
     * The Sieges tab (§9.8): every Province by Area, who Owns it and who stands
     * on it, and a Siege button where my Army stands and Enemy Provinces do.
     * The Strength and the price come from `view.sieges`, which EUSiege fills.
     */
    renderSieges() {
        const v = this.view;
        if (!v || v.you.seat == null || !v.mats[v.you.seat]) {
            this.body.innerHTML = '<p class="eu-lede">Осады видны за столом: сядьте за него и выберите державу.</p>';
            return;
        }
        const s = v.sieges;
        const mine = v.you.seat === v.turn.seat && v.turn.phase === 'action';
        const wrap = document.createElement('div');
        wrap.className = 'eu-sieges';
        const byArea = new Map();
        for (const p of s.provinces) {
            const key = p.area || '—';
            if (!byArea.has(key)) byArea.set(key, []);
            byArea.get(key).push(p);
        }
        const armyAt = where => (s.armies || []).find(a => a.where === where && a.mine);
        const rows = [...byArea.entries()].map(([area, list]) => {
            const army = armyAt(area);
            const enemy = list.filter(p => p.owner !== v.mats[v.you.seat].id && !p.occupiedBy);
            return `<article class="eu-area-siege">
                <header><b>${esc(area)}</b>
                    <span>${list.length} пров.${army ? ' · моя армия' : ''}</span></header>
                <ul>${list.map(p => `<li class="${p.capital ? 'cap' : ''}">
                    <span class="eu-prov">${esc(p.name)}</span>
                    <span class="eu-prov-owner">${p.npr ? esc((v.npr.others.find(o => o.id === p.npr) || {}).name || p.npr) : esc(p.owner)}</span>
                    ${p.occupiedBy ? `<span class="eu-prov-occ">занято: ${esc(p.occupiedBy)}</span>` : ''}
                </li>`).join('')}</ul>
                ${army ? `<p class="eu-hint">Сила осады ${army.strength} · цена ${army.power} ВВ</p>` : ''}
                ${army && enemy.length && mine ? `<button type="button" class="eu-btn assault"
                    data-siege="${esc(area)}">Осадить</button>` : ''}
            </article>`;
        }).join('');
        wrap.innerHTML = `
            <header class="eu-sieges-head">
                <h2>Осады</h2>
                <span class="eu-hint">Сила отряда: пехота ${s.strengthOf.infantry}, кавалерия ${s.strengthOf.cavalry},
                    артиллерия ${s.strengthOf.artillery}. Осада стоит хода и 1 ВВ за отряд сверх первого.</span>
            </header>
            <section class="eu-siege-areas">${rows || '<p class="eu-lede">Провинций на столе нет.</p>'}</section>`;
        for (const b of this.all(wrap, '[data-siege]')) {
            b.addEventListener('click', () => this.cmd('siege', { where: b.dataset.siege }));
        }
        this.body.appendChild(wrap);
    },

    /**
     * The Rebels tab (§14): every Province of this Realm with its Unrest, the
     * Areas where a Rebel Die is owed, the Rebel Towns standing on it, and the
     * three steps of Phase 3 the printed sequence asks for. Every number on the
     * screen comes from `view.rebels` — the panel counts nothing.
     */
    renderRebels() {
        const v = this.view;
        if (!v || v.you.seat == null || !v.mats[v.you.seat]) {
            this.body.innerHTML = '<p class="eu-lede">Мятежи видны за столом: сядьте за него и выберите державу.</p>';
            return;
        }
        const r = v.rebels;
        const wrap = document.createElement('div');
        wrap.className = 'eu-rebels';
        const unrest = r.provinces.filter(p => p.unrest);
        const clean = r.provinces.filter(p => !p.unrest);
        const face = { rebellion: 'восстание', power: '−1 власть', manpower: '−1 резерв',
            ducats: '−2 дуката', unrest: '−1 беспокойство', nothing: 'ничего' };
        const areas = r.areas.length
            ? r.areas.map(a => `<li><b>${esc(a.area)}</b>
                <span>${a.unrest} пров. · кубиков ${a.dice}${a.rebelUnits ? ' · повстанцев ' + a.rebelUnits : ''}</span>
                <button type="button" class="eu-mini" data-roll="${esc(a.area)}">Бросить</button></li>`).join('')
            : '<li class="eu-none">беспокойства нет — кубики бросать не за что</li>';
        const rebels = r.rebels.length
            ? r.rebels.map(t => `<li><b>${esc(t.name)}</b><span>${esc(t.area || '—')} · ${t.size === 'large' ? 'крупная' : 'мелкая'}</span></li>`).join('')
            : '<li class="eu-none">повстанческих городов нет</li>';
        const table = r.table.length
            ? r.table.map(t => `<li><b>${esc(t.realm)}</b><span>${t.rebels.map(x => esc(x.name)).join(', ')}</span></li>`).join('')
            : '<li class="eu-none">на столе нет повстанческих городов</li>';
        wrap.innerHTML = `
            <header class="eu-rebels-head">
                <h2>Мятежи</h2>
                <span class="eu-hint">Кубик повстанцев — за каждую провинцию с беспокойством, по областям.
                    Лица кубика: ${r.faces.map(f => face[f] || f).join(' · ')}.</span>
            </header>
            <section class="eu-rebel-grid">
                <article class="eu-rebel-card">
                    <h3>Беспокойство (${unrest.length})</h3>
                    <ul>${unrest.length ? unrest.map(p => `<li><b>${esc(p.name)}</b>
                        <span>${esc(p.area || '—')}${p.counted ? '' : ' · не считается'}</span></li>`).join('')
                        : '<li class="eu-none">беспокойства нет</li>'}</ul>
                    ${clean.length ? `<p class="eu-hint">Свободны: ${clean.slice(0, 6).map(p => esc(p.name)).join(', ')}
                        <button type="button" class="eu-mini" data-unrest="${esc(clean[0].name)}">+ беспокойство</button></p>` : ''}
                </article>
                <article class="eu-rebel-card">
                    <h3>Кубики по областям</h3>
                    <ul class="eu-rebel-areas">${areas}</ul>
                    ${r.areas.length ? '<button type="button" class="eu-btn" data-roll-all>Бросить за все области</button>' : ''}
                </article>
                <article class="eu-rebel-card">
                    <h3>Повстанческие города (${r.rebels.length})</h3>
                    <ul>${rebels}</ul>
                </article>
            </section>
            <section class="eu-rebel-card">
                <h3>Фаза «Мир и повстанцы»</h3>
                <p class="eu-hint">Шаг: ${r.step ? esc(r.step) : 'фаза ещё не открыта'} ·
                    G ${r.done.G ? 'сделан' : 'ждёт'} · H ${r.done.H ? 'сделан' : 'ждёт'} · I ${r.done.I ? 'сделан' : 'ждёт'}</p>
                <button type="button" class="eu-btn" data-peace-step data-disabled-reason="Фаза мира и повстанцев ещё не открыта."
                    ${r.step ? '' : 'disabled'}>Следующий шаг</button>
                <button type="button" class="eu-btn" data-rebel-siege>Повстанцы осаждают</button>
            </section>
            <section class="eu-rebel-card">
                <h3>Чужие мятежи</h3>
                <ul>${table}</ul>
            </section>`;
        for (const b of this.all(wrap, '[data-roll]')) {
            b.addEventListener('click', () => this.cmd('rollRebels', { area: b.dataset.roll }));
        }
        const all = this.all(wrap, '[data-roll-all]')[0];
        if (all) all.addEventListener('click', () => this.cmd('rollRebels', {}));
        const one = this.all(wrap, '[data-unrest]')[0];
        if (one) one.addEventListener('click', () => this.cmd('unrest', { province: one.dataset.unrest }));
        const step = this.all(wrap, '[data-peace-step]')[0];
        if (step) step.addEventListener('click', () => this.cmd('peaceStep', {}));
        const siege = this.all(wrap, '[data-rebel-siege]')[0];
        if (siege) siege.addEventListener('click', () => this.cmd('rebelSiege', {}));
        this.body.appendChild(wrap);
    },

    /**
     * The Characters tab (§7.2): who serves the Realm, and what the bottom half
     * of each card in hand would do. Every price is the card's own — the panel
     * reads `view.characters` and never counts a cost itself.
     */
    renderChars() {
        const v = this.view;
        if (!v || v.you.seat == null || !v.mats[v.you.seat]) {
            this.body.innerHTML = '<p class="eu-lede">Персонажи видны за столом: сядьте за него и выберите державу.</p>';
            return;
        }
        const c = v.characters;
        const mine = v.you.seat === v.turn.seat && v.turn.phase === 'action';
        const typeName = { adm: 'административный', dip: 'дипломатический', mil: 'военный' };
        const wrap = document.createElement('div');
        wrap.className = 'eu-chars';
        const advisors = c.advisors.length
            ? c.advisors.map(a => `<li><b>${esc(a.name || '')}</b>
                <span>${typeName[a.type] || a.type} · +${a.skill} · содержание ${fmt(a.upkeep)}</span>
                <button type="button" class="eu-mini" data-fire="${esc(a.type)}">уволить</button></li>`).join('')
            : '<li class="eu-none">советников нет</li>';
        const general = c.general
            ? `<p class="eu-general"><b>${esc(c.general.name || '')}</b>
                <span>${esc(c.general.dice || 'без боевых кубиков')}${c.general.where ? ' · ' + esc(c.general.where) : ''}</span>
                ${c.general.illHealth ? `<span class="eu-wound">болезнь: ${c.general.illHealth}</span>` : ''}
                <button type="button" class="eu-mini" data-fire="general">снять</button></p>`
            : '<p class="eu-lede">полководца нет: лидер с карты даёт кубики боя</p>';
        const faces = c.hand.length
            ? c.hand.map(f => `<li><b>${esc(f.name || '')}</b>
                <span>${f.kind === 'advisor'
                    ? typeName[f.type] + ' · +' + f.skill + ' · содержание ' + fmt(f.upkeep)
                    : 'полководец' + (f.skills ? ' · ' + f.skills.adm + '/' + f.skills.dip + '/' + f.skills.mil : '')
                        + (f.dice ? ' · ' + esc(f.dice) : ' · без кубиков')}</span>
                <span class="eu-hint">${f.appoint === null ? 'генералом быть не может'
                    : f.kind === 'advisor' ? 'назначить из руки' : 'назначить · −' + fmt(f.appoint) + ' ВВ'}</span></li>`).join('')
            : '<li class="eu-none">в руке нет персонажей</li>';
        wrap.innerHTML = `
            <header class="eu-chars-head">
                <h2>Персонажи</h2>
                <span class="eu-hint">Малое действие: назначение не тратит ход.
                    ${c.interregnum ? 'Идёт междуцарствие: лидера можно поставить правителем бесплатно.' : ''}</span>
            </header>
            <section class="eu-chars-serve">
                <h3>Служат державе</h3>
                <ul class="eu-chars-advisors">${advisors}</ul>
                ${general}
            </section>
            <section class="eu-chars-hand">
                <h3>На нижней половине карт в руке</h3>
                <ul class="eu-chars-faces">${faces}</ul>
            </section>`;
        const fire = (who, type) => this.cmd('fireCharacter', type ? { who, type } : { who });
        this.bindFire(wrap, fire);
        this.body.appendChild(wrap);
    },

    /** Wire the "уволить"/"снять" buttons of the Characters tab. */
    bindFire(root, fire) {
        const nodes = root.querySelectorAll ? root.querySelectorAll('[data-fire]') : [];
        for (const b of nodes) {
            b.addEventListener('click', () => {
                const who = b.getAttribute('data-fire');
                fire(who === 'general' ? 'general' : 'advisor', who === 'general' ? null : who);
            });
        }
    },

    renderTrade() {
        const wrap = document.createElement('div');
        wrap.innerHTML = EUContentUI.trade(this.view) || '<p class="eu-lede">Нет открытых торговых карт. Начните торговлю в свой ход, имея свободного купца и дипломатическую власть.</p>';
        EUContentUI.bind(wrap, command => { const { t, ...fields } = command; this.cmd(t, fields); });
        this.body.appendChild(wrap);
    },

    // --- tab: ideas, missions and milestones --------------------------------
    /**
     * Three columns of Ideas with their printed price and text, the Realm's own
     * Tag chits, its Mission hand and the Milestones of the Age. The prestige of
     * a Research or a Mission is never computed here: the view carries the number.
     */
    renderIdeas() {
        const v = this.view;
        if (!v || v.you.seat == null || !v.mats[v.you.seat]) {
            this.body.innerHTML = '<p class="eu-lede">Идеи видны за столом: сядьте за него и выберите державу.</p>';
            return;
        }
        const ideas = v.ideas;
        const missions = v.missions;
        const deckName = { adm: 'Административные', dip: 'Дипломатические', mil: 'Военные' };
        const wrap = document.createElement('div');
        wrap.className = 'eu-ideas';
        const card = idea => `<article class="eu-idea${idea.basic ? ' basic' : ''}${idea.done ? ' done' : ''}${idea.government ? ' gov' : ''}">
            <header><b>${esc(idea.title)}</b><span>${idea.cost}</span></header>
            ${idea.government ? '<span class="eu-idea-tag">форма правления</span>' : ''}
            ${idea.age ? `<span class="eu-idea-tag">эпоха ${idea.age}</span>` : ''}
            <ul>${(idea.text || []).slice(0, 4).map(line => `<li>${esc(CardText(line))}</li>`).join('')}</ul>
            <footer><span class="eu-hint">жетоны: ${idea.owners}</span>
                ${idea.done ? '<span class="eu-idea-mine">ваша</span>'
                    : `<button type="button" class="eu-mini" data-research="${esc(idea.id)}">Исследовать · ${idea.cost}</button>`}
            </footer>
            ${ideas.swapOptions && !idea.owners && (ideas.swapOptions[idea.deck] || []).length ? `<div class="eu-idea-swap">
                <select data-swap-pick="${esc(idea.id)}">${ideas.swapOptions[idea.deck].map(o => `<option value="${esc(o.id)}">${esc(o.title)}</option>`).join('')}</select>
                <button type="button" class="eu-mini" data-swap="${esc(idea.id)}">Заменить · ${ideas.swapPower} АВ</button>
            </div>` : ''}
        </article>`;
        wrap.innerHTML = `
            <header class="eu-ideas-head">
                <h2>Идеи и миссии</h2>
                <span class="eu-hint">Исследование: цена карты в её власти и ${ideas.prestige} престижа.
                    Форма правления — не больше ${ideas.governmentForms}.</span>
            </header>
            <section class="eu-idea-cols">
                ${['adm', 'dip', 'mil'].map(deck => `<div class="eu-idea-col">
                    <h3>${deckName[deck]}</h3>
                    ${(ideas.columns[deck] || []).map(card).join('') || '<p class="eu-hint">витрина пуста</p>'}
                </div>`).join('')}
            </section>
            ${EUContentUI.missions(v)}
            ${this.roundsBox(v)}
            <section class="eu-milestones">
                <h3>Вехи</h3>
                ${(v.milestones || []).length ? v.milestones.map(m => `<article class="eu-milestone">
                    <header><b>${esc(m.title)}</b><span>${m.scored.length} из ${missions.milestonePrestige.length}</span></header>
                    <p class="eu-milestone-req">${esc(CardText(m.requirement || ''))}</p>
                    <footer><span class="eu-hint">${this.milestoneReward(m)}</span>
                        ${m.scored.includes(v.you.seat) ? '<span class="eu-idea-mine">закрыта вами</span>'
                            : 'Автоматический зачёт'}</footer>
                </article>`).join('') : '<p class="eu-hint">Вех в этой эпохе нет.</p>'}
            </section>`;
        for (const btn of this.all(wrap, '[data-research]')) {
            btn.addEventListener('click', () => this.cmd('research', { idea: btn.dataset.research }));
        }
        for (const btn of this.all(wrap, '[data-swap]')) {
            btn.addEventListener('click', () => {
                const pick = /** @type {HTMLSelectElement|null} */ (wrap.querySelector(`[data-swap-pick="${btn.dataset.swap}"]`));
                if (pick && pick.value) this.cmd('swapIdea', { idea: btn.dataset.swap, replacement: pick.value });
            });
        }
        EUContentUI.bind(wrap, cmd => { const { t, ...payload } = cmd; this.cmd(t, payload); });
        this.body.appendChild(wrap);
    },

    /**
     * What the finished Rounds did at their Cleanup, newest first. The numbers
     * come from v.rounds, which the engine writes once per Round; the panel only
     * puts names to them. A Round with no refresh and no end of Age is skipped:
     * there is nothing to tell.
     */
    roundsBox(v) {
        const rounds = (v.rounds || []).slice(-6).reverse();
        if (!rounds.length) return '';
        const lines = rounds.map(r => {
            const back = Object.entries(r.refreshed || {})
                .map(([seat, n]) => `${esc(this.seatName(v, Number(seat)))} +${n}`).join(', ');
            const parts = [];
            if (back) parts.push(`в резерв: ${back}`);
            const dropped = (r.alliancesDropped || [])
                .map(a => `${esc(this.realmName(a.ally))} (налог ${a.tax})`);
            if (dropped.length) parts.push(`союзы сняты: ${dropped.join(', ')}`);
            const expired = (r.botAlliancesEnded || []).map(a => `${esc(this.realmName(a.realm))} ↔ ${esc(this.realmName(a.ally))}`);
            if (expired.length) parts.push(`союзы с ботами завершены: ${expired.join(', ')}`);
            const healed = (r.healed || []).map(h => `${esc(this.realmName(h.realm))} — ${h.tokens}`);
            if (healed.length) parts.push(`здоровье вернулось: ${healed.join(', ')}`);
            if (r.endedAge) parts.push('эпоха закончилась');
            if (!parts.length) return '';
            return `<li><b>Раунд ${r.round}</b> <span class="eu-hint">эпоха ${r.age}</span> — ${parts.join('; ')}</li>`;
        }).filter(Boolean);
        if (!lines.length) return '';
        return `<section class="eu-rounds">
            <h3>Уборка раундов</h3>
            <ul>${lines.join('')}</ul>
        </section>`;
    },

    // --- tab: the hand of Action Cards ------------------------------------
    /**
     * The hand: the non-secret half of a card (title, deck, price, the printed
     * text) plus the one action the current phase allows. The panel never
     * decides a price or a rule: it reads v.hand and v.draw.
     */
    renderHand() {
        const v = this.view;
        if (!v || v.you.seat == null) {
            this.body.innerHTML = '<p class="eu-lede">Сядьте за стол: рука появляется у места с державой.</p>';
            return;
        }
        if (!v.mats[v.you.seat]) {
            this.body.innerHTML = '<p class="eu-lede">Держава ещё не выбрана — вернитесь на вкладку «Стол».</p>';
            return;
        }
        const wrap = document.createElement('div');
        wrap.className = 'eu-hand';
        const hand = v.hand || [];
        const phase = v.turn.phase;
        const paid = hand.filter(c => c.paid).length;
        const over = hand.length - EURulesData.ROUND.HAND_LIMIT;

        wrap.innerHTML = `
            <header class="eu-hand-head">
                <h2>Рука</h2>
                <span class="eu-hand-count">${hand.length} / ${EURulesData.ROUND.HAND_LIMIT}</span>
                <span class="eu-hand-decks">${EURulesData.CARDS.DECKS.map(d =>
                    `<span class="eu-deck" data-deck="${d}">${d} <b>${v.piles && v.piles[d] ? v.piles[d].draw : 0}</b></span>`).join('')}</span>
            </header>
            ${over > 0 ? `<p class="eu-hand-over">Сбросьте ${over} карт(ы): в уборке рука не больше ${EURulesData.ROUND.HAND_LIMIT}.</p>` : ''}
            ${(v.mats[v.you.seat].display || []).length ? `<div class="eu-display">
                ${v.mats[v.you.seat].display.map(d => {
                    const face = (EU_DATA.cards.cards || []).find(c => c.id === d.id) || { title: d.id };
                    return `<span class="eu-display-card"><b>${esc(face.title)}</b><span>${d.used}/${d.uses}</span></span>`;
                }).join('')}
            </div>` : ''}
            <div class="eu-cards"></div>`;
        const list = this.pick(wrap, '.eu-cards');
        if (!hand.length) {
            list.innerHTML = `<p class="eu-lede">${phase === 'draw'
                ? 'Карты раздаются автоматически; выберите колоды, когда придёт ваша очередь.'
                : 'Карт нет. Новые придут в фазе «Карты».'}</p>`;
        }
        for (const card of hand) list.appendChild(this.cardFace(v, card, { phase, over }));
        if (hand.length && phase === 'draw' && paid < hand.length) {
            const hint = document.createElement('p');
            hint.className = 'eu-hint';
            hint.textContent = `Непокрытых карт: ${hand.length - paid}. Оставьте за ${v.draw.cost} дуката или сбросьте — без этого фаза не закроется.`;
            wrap.appendChild(hint);
        }
        const flow = v.draw?.flow;
        if (phase === 'draw' && flow?.canChoose) {
            const hint = document.createElement('p'); hint.textContent = flow.stage === 'bonus'
                ? 'Дополнительная карта за 1 административную власть:' : `Выберите колоду. Осталось: ${flow.remaining}.`;
            wrap.appendChild(hint);
            for (const deck of EURulesData.CARDS.DECKS) {
                const button = this.matButton(deck, () => this.cmd('drawCards', { deck }));
                button.disabled = !flow.available[deck]; button.title = button.disabled ? 'В этой колоде нет доступной карты.' : ''; wrap.appendChild(button);
            }
            if (flow.stage === 'bonus') wrap.appendChild(this.matButton('Без дополнительной карты', () => this.cmd('drawCards', { skipBonus: true })));
        }
        if (flow?.canFinishMissions) {
            wrap.appendChild(this.matButton('Открыть миссии', () => this.show('missions')));
            wrap.appendChild(this.matButton('Выбор миссий завершён', () => this.cmd('finishMissionChoice')));
        }
        this.body.appendChild(wrap);
    },

    /** One card: printed face on top, the action its owner may take below. */
    cardFace(v, card, { phase, over }) {
        const el = document.createElement('article');
        el.className = 'eu-card' + (card.paid ? ' paid' : '') + (card.deck ? ' deck-' + card.deck.toLowerCase() : '');
        el.dataset.id = card.id;
        const power = ['adm', 'dip', 'mil'].filter(k => card.price.power[k] > 0)
            .map(k => `<span class="eu-card-power" data-power="${k}">${card.price.power[k]}</span>`).join('');
        el.innerHTML = `
            <header>
                <span class="eu-card-deck">${esc(card.deck || '')}</span>
                <span class="eu-card-title">${esc(card.title)}</span>
                <span class="eu-card-price">${power}${card.price.ducats ? `<span class="eu-card-ducats">${fmt(card.price.ducats)}</span>` : ''}</span>
            </header>
            ${card.type ? `<span class="eu-card-type">${esc(card.type)}</span>` : ''}
            <div class="eu-card-text">${card.text.map(t => `<p>${esc(CardText(t))}</p>`).join('')}</div>
            ${card.character && card.character.name ? `<footer class="eu-card-char">
                <b>${esc(card.character.name)}</b>
                <span>${card.character.kind === 'leader' ? 'полководец' : 'советник'}</span>
            </footer>` : ''}
            <div class="eu-card-actions"></div>`;
        const actions = this.pick(el, '.eu-card-actions');
        // §5.2: the same card may be Appointed instead of played — a Minor Action,
        // so it sits beside "Сыграть" and not in its place.
        if ((phase === 'action' && v.turn.seat === v.you.seat && !v.mats[v.you.seat].hasPassed || phase === 'draw' && v.draw?.flow?.initial && (v.draw.flow.canKeep ?? (v.draw.flow.stage === 'settle'))) && card.character
            && card.character.kind) {
            const ch = card.character;
            const appoint = ch.kind === 'advisor'
                ? this.matButton('Советник · −' + fmt(ch.upkeep || 0), () => this.cmd('appoint',
                    { instance: card.instance, as: 'advisor' }))
                : this.matButton('Полководец · −' + fmt(ch.appoint || 0) + ' ВВ', () => this.cmd('appoint',
                    { instance: card.instance, as: 'general' }));
            appoint.className = 'eu-btn';
            actions.appendChild(appoint);
        }
        if (phase === 'draw' && !card.paid) {
            const keep = this.matButton('Оставить · −' + fmt(v.draw.cost), () => this.cmd('keepCard', { instance: card.instance, keep: true }));
            keep.className = 'eu-btn primary';
            keep.disabled = v.mats[v.you.seat].ducats < v.draw.cost || !!(v.draw?.flow && (!(v.draw.flow.canKeep ?? (v.draw.flow.stage === 'settle')) || v.draw.flow.initial && v.draw.flow.kept >= v.draw.flow.maxKeep));
            if (keep.disabled) keep.title = v.mats[v.you.seat].ducats < v.draw.cost ? `Требуется ${v.draw.cost} дукатов, у вас ${v.mats[v.you.seat].ducats}.` : v.draw.flow?.initial && v.draw.flow.kept >= v.draw.flow.maxKeep ? 'Стартовый лимит карт исчерпан.' : 'Дождитесь шага выбора карт.';
            actions.appendChild(keep);
            const discard = this.matButton('Сбросить', () => this.cmd('keepCard', { instance: card.instance, keep: false }));
            discard.disabled = !!(v.draw?.flow && !(v.draw.flow.canKeep ?? (v.draw.flow.stage === 'settle'))); discard.title = discard.disabled ? 'Дождитесь шага выбора карт.' : ''; actions.appendChild(discard);
        } else if (phase === 'action' && v.turn.seat === v.you.seat && card.paid) {
            if (card.play) {
                const form = document.createElement('div');
                form.innerHTML = EUContentUI.form(card.play, 'playCard', card.instance);
                actions.appendChild(form);
                EUContentUI.bind(form, payload => this.cmd(payload.t, payload));
            } else {
                const play = this.matButton('Сыграть', () => this.cmd('playCard', { instance: card.instance }));
                play.className = 'eu-btn primary';
                actions.appendChild(play);
            }
        } else if (phase === 'cleanup' && over > 0) {
            actions.appendChild(this.matButton('Сбросить', () => this.cmd('discardCard', { instance: card.instance })));
        } else if (!card.paid) {
            actions.innerHTML = '<span class="eu-hint">не оплачена — сбросьте в фазе «Карты»</span>';
        }
        return el;
    },

    // --- tab: the mat of my Realm -----------------------------------------
    renderMat() {
        const v = this.view;
        if (!v || !v.you || v.you.seat == null) {
            this.body.innerHTML = '<p class="eu-lede">Сначала сядьте за стол: планшет державы появляется, когда у места есть держава.</p>';
            return;
        }
        const mat = v.mats[v.you.seat];
        if (!mat) {
            this.body.innerHTML = '<p class="eu-lede">Держава ещё не выбрана — вернитесь на вкладку «Стол».</p>';
            return;
        }
        const budget = EUBudget.budget(mat, v);
        const power = EUBudget.monarchPower(mat);
        const wrap = document.createElement('div');
        wrap.className = 'eu-mat';
        wrap.innerHTML = `
            <header class="eu-mat-head">
                <h2>${esc(mat.name)}</h2>
                <div class="eu-mat-money">${EUApp.ico('ducats', 20)}<b>${fmt(mat.ducats)}</b></div>
                <div class="eu-mat-stab">${EUApp.ico('stability', 16)}<b>${signed(mat.stability)}</b></div>
                ${mat.interest.length ? `<div class="eu-mat-loan">${EUApp.ico('interest', 16)}<b>${mat.interest.length}</b></div>` : ''}
            </header>
            <div class="eu-mat-grid">
                <section class="eu-mat-budget">
                    <h3>Доход раунда</h3>
                    <table>${budget.rows.map(r => `<tr data-row="${r.id}"><td>${esc(r.label)}</td>
                        <td class="${r.value < 0 ? 'neg' : 'pos'}">${signed(fmt(r.value))}</td></tr>`).join('')}
                        <tr class="total"><td>Итого</td><td class="${budget.total < 0 ? 'neg' : 'pos'}">${signed(fmt(budget.total))}</td></tr>
                    </table>
                </section>
                <section class="eu-mat-power">
                    <h3>Вера</h3>
                    <p class="eu-mat-small eu-mat-faith">${EUApp.ico(religionLabel(v.religion.religion).icon, 16)}
                        ${esc(religionLabel(v.religion.religion).title)}
                        ${v.religion.areas.length
                            ? ' · разномыслие: ' + v.religion.areas.map(a => esc(a.area) + ' (' + esc(religionLabel(a.faith).title) + ')').join(', ')
                            : ' · разномыслия в прочитанных областях нет'}
                        ${v.religion.unprinted ? ' · областей без напечатанной веры: ' + v.religion.unprinted : ''}</p>
                    <h3>Монаршая власть</h3>
                    <ul>
                        ${['adm', 'dip', 'mil'].map(t => `<li>${EUApp.ico(t === 'adm' ? 'admin-power' : t === 'dip' ? 'dip-power' : 'mil-power', 18)}
                            <span>${mat.monarch[t]}</span><em>+${power[t]}${power.bonus ? ' (+' + power.bonus + ')' : ''}</em></li>`).join('')}
                    </ul>
                    ${v.twoPlayers.on ? `<p class="eu-mat-small eu-two-players">Партия вдвоём без ботов: событий
                        за фазу действий — ${v.twoPlayers.events}, первый пас платит ${v.twoPlayers.firstPass} дуката,
                        оставшемуся — два хода до паса</p>` : ''}
                    ${v.retired.length ? `<p class="eu-mat-small eu-retired">Выбыли: ${v.retired
                        .map(r => esc(r.name) + ' с раунда ' + esc(r.round) + ' — ' + r.towns
                            + ' город(ов) и ' + r.vassals + ' вассал(ов) на карте без игрока')
                        .join('; ')}</p>` : ''}
                    <h3>Империя и курия</h3>
                    <p class="eu-mat-small">${v.empire.emperor
                        ? 'император: ' + esc(v.empire.emperor.realm) + ' · власть +' + v.empire.emperor.authority
                            + ' (предел +' + v.empire.cap + ')'
                        : 'императора за столом нет'}
                        </p>
                    <p class="eu-mat-small">религия империи: ${esc(hreReligionLine(v.empire))}</p>
                    ${v.empire.mine.emperor ? `<button type="button" class="eu-mini eu-mat-authority" data-disabled-reason="Авторитет можно повысить в свой ход в фазе действий."
                        ${v.turn.phase === 'action' && v.turn.seat === v.you.seat ? '' : 'disabled'}>Поднять власть · −${v.empire.raiseCost} АВ</button>` : ''}
                    ${v.empire.emperor ? '<button type="button" class="eu-mini eu-mat-elect">Имперские выборы</button>' : ''}
                    <h3>${v.curia.sejm ? 'Сейм' : 'Курия'}</h3>
                    <p class="eu-mat-small eu-mat-curia">${curiaLine(v.curia)}</p>
                    ${!v.curia.sejm && v.curia.catholics ? `<p class="eu-mat-small">${v.curia.catholics.includes(mat.id) ? `Ваши кардиналы: ${v.empire.mine.cardinals}.` : 'Ваша держава не участвует: кардиналы доступны только католическим державам.'}</p>` : ''}
                    ${v.curia.opening && !v.curia.track.some(x => x.realm)
                        ? '<button type="button" class="eu-mini eu-mat-seat-curia">Разложить курию сценария</button>' : ''}
                    <h3>Города и вассалы</h3>
                    <p class="eu-mat-small">${budget.tax.small} малых · ${budget.tax.large} крупных · вассалов ${budget.tax.vassals}</p>
                    <h3>Войска</h3>
                    <p class="eu-mat-small">${budget.upkeep.regular} регуляров · ${budget.upkeep.mercenary} наёмников · ${budget.upkeep.ships} кораблей</p>
                </section>
            </div>
            <div class="eu-mat-actions"></div>`;
        const authorityBtn = this.all(wrap, '.eu-mat-authority')[0];
        if (authorityBtn) authorityBtn.addEventListener('click', () => this.cmd('raiseAuthority', {}));
        const electBtn = this.all(wrap, '.eu-mat-elect')[0];
        if (electBtn) electBtn.addEventListener('click', () => this.cmd('electEmperor', {}));
        const seatCuriaBtn = this.all(wrap, '.eu-mat-seat-curia')[0];
        if (seatCuriaBtn) seatCuriaBtn.addEventListener('click', () => this.cmd('seatCuria', {}));
        const actions = this.pick(wrap, '.eu-mat-actions');
        if (v.phase === 'play' && v.turn.phase === 'income') {
            actions.appendChild(this.matButton('Собрать доход', () => this.cmd('collect')));
            actions.appendChild(this.matButton('Заём (+5)', () => this.cmd('takeLoan')));
            actions.appendChild(this.matButton('Вернуть заём (−6)', () => this.cmd('repayLoan')));
        } else if (v.phase === 'play' && v.turn.phase === 'action' && v.action && v.action.seat === v.you.seat) {
            const needEvent = (v.action.events[v.you.seat] || 0) < (v.events?.perRound || 1);
            const ev = this.matButton('Взять событие', () => this.show('events'));
            ev.disabled = !needEvent; ev.title = needEvent ? '' : 'Все события этого раунда уже выбраны.';
            actions.appendChild(ev);
            // §05 "Trade": the Action starts here, in the seat's own Turn.
            if ((v.trade.merchants || []).some(m => !m.usedRound) || (v.trade.merchants || []).length) {
                const trade = this.matButton('Торговля · −' + v.trade.numbers.power, () => this.cmd('trade'));
                trade.disabled = !v.trade.canStart; trade.title = v.trade.blocked || '';
                actions.appendChild(trade);
            }
            if (!v.action.final) {
                const pass = this.matButton(!v.action.nextReward
                    ? 'Пас' : 'Пас · +' + fmt(v.action.nextReward), () => this.cmd('pass'));
                pass.className = 'eu-btn primary';
                pass.disabled = needEvent; pass.title = needEvent ? 'Сначала возьмите событие раунда.' : '';
                actions.appendChild(pass);
            }
        } else {
            actions.innerHTML = '<span class="eu-hint">Расходы и доход — в фазе «Доход и содержание».</span>';
        }
        this.body.appendChild(wrap);
    },

    matButton(label, onClick) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'eu-btn';
        b.textContent = label;
        b.addEventListener('click', onClick);
        return b;
    },

    lobbyHint(v) {
        const seated = v.seats.filter(s => s.realm);
        if (seated.length < 2) return 'Выберите державы: в партии нужно хотя бы два игрока.';
        if (v.missionChoice && v.missionChoice.chosen.length < v.missionChoice.picks) {
            return `Выберите стартовые миссии: ${v.missionChoice.chosen.length} из ${v.missionChoice.picks}.`;
        }
        if (v.provinceChoice && v.provinceChoice.picked === null) {
            return 'Выберите стартовую пару провинций вашей державы.';
        }
        if (seated.some(s => !s.ready)) return 'Ждём готовности всех за столом.';
        return v.you.role === 'host' ? 'Все готовы — можно начинать.' : 'Все готовы. Партию начинает хозяин стола.';
    },

    /**
     * The starting Missions of this seat (a Scenario that lets players pick them):
     * the candidates with their printed text, and the picks made so far. A click
     * toggles a candidate; the server keeps the picks secret and checks the count.
     */
    missionPick(mc) {
        const box = document.createElement('section');
        box.className = 'eu-mission-pick';
        box.innerHTML = `<h3>Стартовые миссии · ${mc.chosen.length} из ${mc.picks}</h3>
            <p class="eu-hint">Выберите ${mc.picks} из зелёных стартовых миссий державы. Выбор тайный, до начала партии.</p>
            <div class="eu-mission-options">${mc.options.map(o => `<button type="button" class="eu-mission-option${mc.chosen.includes(o.id) ? ' on' : ''}" data-pick="${esc(o.id)}">
                <b>${esc(o.title)}</b><span>+${o.prestige}</span>
                <small>${esc(CardText(o.requirement))}</small></button>`).join('')}</div>`;
        for (const btn of this.all(box, '[data-pick]')) {
            btn.addEventListener('click', () => {
                const id = btn.dataset.pick;
                let ids = mc.chosen.slice();
                if (ids.includes(id)) ids = ids.filter(x => x !== id);
                else if (ids.length < mc.picks) ids.push(id);
                else { this.toast_('Миссии уже выбраны: снимите одну, чтобы взять другую', 'note'); return; }
                this.cmd('pickMissions', { ids });
            });
        }
        return box;
    },

    /**
     * Which page of the box this table plays. Nothing else in the lobby can be
     * chosen until a Scenario is named: the seats, the board side, the Event decks
     * and the Mission picks are all printed on that page. Only the host picks it.
     */
    scenarioPicker(p) {
        const box = document.createElement('section');
        box.className = 'eu-scenario-picker';
        const current = p.options.find(o => o.id === p.current) || null;
        box.innerHTML = `<h3>Сценарий стола</h3>
            <p class="eu-hint">${current
                ? 'играем: ' + esc(current.id) + ' — ' + esc(current.title)
                : 'Сценарий не выбран. Без него нет ни держав, ни стартовых миссий, ни колоды событий.'}</p>
            <div class="eu-scenario-options">${p.options.map(o => `<button type="button"
                class="eu-scenario-option${o.id === p.current ? ' on' : ''}" data-disabled-reason="Сценарий выбирает организатор в лобби." data-scenario="${esc(o.id)}"${p.canChoose ? '' : ' disabled'}>
                <b>${esc(o.id)}</b><span>${esc(o.title)}</span><small>${o.players} держав</small></button>`).join('')}</div>`;
        for (const btn of this.all(box, '[data-scenario]')) {
            btn.addEventListener('click', () => { if (p.canChoose) this.cmd('setScenario', { id: btn.dataset.scenario }); });
        }
        return box;
    },

    /**
     * The Scenario's lobby (S2-01 prints all three): which DNPRs start and in what
     * colour, whether the page's own variant is played (Muscovy instead of Austria),
     * and who sits in every printed seat — a person or a Bot. Each control sends one
     * command; the server owns the rules, this only shows the page's own text.
     */
    /** A printed variant in the player's words: what it changes at the table, not its id. */
    _variantInfo(scenarioId, v) {
        const P = typeof EUPresentation !== 'undefined' ? EUPresentation : null;
        const page = (typeof EU_DATA !== 'undefined' && EU_DATA.scenarios ? EU_DATA.scenarios.scenarios : []).find(s => s.id === scenarioId);
        const full = page && (page.variants || []).find(x => x.id === v.id);
        if (P && typeof P.variantInfo === 'function' && page && full) return P.variantInfo(page, full);
        const facts = [v.adds.length ? '+ ' + v.adds.join(', ') : '', v.removes.length ? '− ' + v.removes.join(', ') : ''].filter(Boolean);
        return { title: v.title, group: v.group || '', facts, requires: v.requires || '' };
    },
    scenarioLobby(L) {
        const box = document.createElement('section');
        box.className = 'eu-scenario-lobby';
        const host = L.canChoose;
        const colours = L.dnprs.printed.map(r => r.colour).filter(Boolean);
        const chosen = new Map(L.dnprs.chosen.map(r => [r.realm, r.colour]));
        const send = (cmd) => this.cmd(cmd.t, cmd);
        const dnprRow = L.roster.map(r => r.realm);
        box.innerHTML = `<h3>Стол сценария ${esc(L.id)}</h3>
            <p class="eu-hint">${esc(L.title || '')}</p>
            <section class="eu-lobby-dnpr">
                <b>Стартовые DNPR</b>
                <p class="eu-hint">Страница предлагает: ${L.dnprs.printed
                    .map(r => esc(r.realm) + (r.colour ? ' (' + esc(r.colour) + ')' : '')).join(', ') || '—'}.</p>
                ${L.dnprs.printed.map(r => {
                    const on = chosen.has(r.realm);
                    const colour = chosen.get(r.realm) || r.colour || '';
                    return `<label class="eu-dnpr-one">
                        <input type="checkbox" data-dnpr="${esc(r.realm)}"${on ? ' checked' : ''}${host ? '' : ' disabled'}>
                        <span>${esc(r.realm)}</span>
                        <select data-colour="${esc(r.realm)}"${host ? '' : ' disabled'}>
                            ${colours.map(c => `<option${c === colour ? ' selected' : ''}>${esc(c)}</option>`).join('')}
                        </select></label>`;
                }).join('')}
            </section>
            ${L.variant ? `<section class="eu-lobby-variant">
                <b>${esc(L.variant.title || 'Вариант')}</b>
                <p class="eu-hint">${esc(L.variant.replaces || '')} заменяется на ${esc(L.variant.with || '')}${
                    L.variant.card ? ' (карта ' + esc(L.variant.card) + ')' : ''}; ${L.variant.swaps.length} замен событий.</p>
                <button type="button" class="eu-btn${L.variant.on ? ' on' : ''}" data-disabled-reason="Вариант меняет организатор в лобби." data-variant="${L.variant.on ? 'off' : 'on'}"
                    ${host ? '' : ' disabled'}>${L.variant.on ? 'Играем вариант' : 'Играть вариант'}</button>
            </section>` : ''}
            ${(L.variants || []).length ? `<section class="eu-lobby-variants">
                <b>Напечатанные варианты</b>
                <p class="eu-hint">Варианты одной группы исключают друг друга; серые — только напоминание о правилах, которые применяются вручную.</p>
                ${L.variants.map(v => { const vi = this._variantInfo(L.id, v); return `<label class="eu-variant-one${v.manual ? ' manual' : ''}">
                    <input type="checkbox" data-variant-id="${esc(v.id)}"${v.on ? ' checked' : ''}${host ? '' : ' disabled'}>
                    <span><b>${esc(vi.title)}</b>${vi.requires ? ' <small>(' + esc(vi.requires) + ')</small>' : ''}</span>
                    <span class="eu-hint">${vi.facts.map(esc).join(' · ')}</span>
                    ${v.notes.length ? `<ul class="eu-variant-notes">${v.notes.map(n => `<li>${esc(n)}</li>`).join('')}</ul>` : ''}
                </label>`; }).join('')}
            </section>` : ''}
            <section class="eu-lobby-roster">
                <b>Кто за кого</b>
                <p class="eu-hint">Каждая напечатанная держава — человек или бот; остальные садятся ботом.</p>
                <ul>${L.roster.map(r => `<li data-realm="${esc(r.realm)}">
                    <span>${esc(r.realm)}</span>
                    <span class="eu-hint">${r.seat === null ? 'не за столом' : (r.bot ? 'бот' : 'человек')}</span>
                </li>`).join('')}</ul>
                ${host ? `<button type="button" class="eu-btn" data-roster-fill>Раздать: я — ${
                    esc(dnprRow[0] || '')}, остальные боты</button>` : ''}
            </section>`;
        for (const cb0 of this.all(box, '[data-dnpr]')) {
            cb0.addEventListener('change', () => {
                const pick = [];
                for (const cb of this.all(box, '[data-dnpr]')) {
                    if (!cb.checked) continue;
                    const sel = this.all(box, `[data-colour="${cb.dataset.dnpr}"]`)[0];
                    pick.push({ realm: cb.dataset.dnpr, colour: sel ? sel.value : null });
                }
                send({ t: 'setDnprs', on: pick.length > 0, dnprs: pick.map(p => p.realm),
                    colours: Object.fromEntries(pick.map(p => [p.realm, p.colour])) });
            });
        }
        const variant = this.all(box, '[data-variant]')[0];
        if (variant) {
            variant.addEventListener('click', () => send({ t: 'setVariant', on: variant.dataset.variant === 'on' }));
        }
        for (const cb of this.all(box, '[data-variant-id]')) {
            cb.addEventListener('change', () => {
                const was = (L.variants || []).filter(v => v.on).map(v => v.id);
                const ids = cb.checked ? was.concat(cb.dataset.variantId) : was.filter(id => id !== cb.dataset.variantId);
                send({ t: 'setVariants', ids });
            });
        }
        const fill = this.all(box, '[data-roster-fill]')[0];
        if (fill) {
            const mine = (L.roster.find(r => r.seat !== null && !r.bot) || L.roster[0] || {}).realm;
            const seat = (L.roster.find(r => r.realm === mine) || {}).seat;
            fill.addEventListener('click', () => send({ t: 'seatRoster', level: 'normal',
                humans: mine === undefined ? [] : [{ seat: seat === null ? 0 : seat, realm: mine }] }));
        }
        return box;
    },

    /**
     * The printed alternative starting Province pairs of this seat's Realm (DEBT-SETUP-1).
     * One click picks a pair; the server keeps it secret until the table starts.
     */
    provincePick(pc) {
        const box = document.createElement('section');
        box.className = 'eu-province-pick';
        box.innerHTML = `<h3>Стартовая пара провинций</h3>
            <p class="eu-hint">Выберите одну из пар. Выбор тайный, до начала партии.</p>
            <div class="eu-mission-options">${pc.options.map((pair, i) => `<button type="button" class="eu-mission-option${pc.picked === i ? ' on' : ''}" data-pair="${i}">
                <b>${esc(pair.join(' и '))}</b></button>`).join('')}</div>`;
        for (const btn of this.all(box, '[data-pair]')) {
            btn.addEventListener('click', () => this.cmd('pickProvinces', { index: Number(btn.dataset.pair) }));
        }
        return box;
    },

    /** One seat: name, Realm, readiness, and the Realm picker when free. */
    seatCard(s, v) {
        const el = document.createElement('article');
        el.className = 'eu-seat' + (s.you ? ' you' : '') + (s.connected ? '' : ' off');
        const realm = s.realm ? realmById(s.realm) : null;
        el.innerHTML = `
            <header>
                <span class="eu-seat-name">${esc(s.name || 'Игрок ' + (s.seat + 1))}</span>
                ${s.host ? '<span class="eu-tag">хозяин</span>' : ''}
                ${s.you ? '<span class="eu-tag you">вы</span>' : ''}
                ${s.connected ? '' : '<span class="eu-tag off">нет связи</span>'}
            </header>
            <div class="eu-seat-realm">
                <b>${realm ? esc(realm.name.replace('*', '')) : 'держава не выбрана'}</b>
                ${realm ? `<span>${esc(EUGeography.capitalAreaFor(realm, v) || '')}</span>` : ''}
            </div>
            <footer>${s.realm ? (s.ready ? 'готов' : 'не готов') : '—'}</footer>`;

        if (s.you && v.phase === 'lobby') {
            const picker = document.createElement('select');
            picker.className = 'eu-picker';
            picker.setAttribute('aria-label', 'Держава');
            const taken = new Set(v.seats.filter(x => x.realm && !x.you).map(x => x.realm));
            const mine = document.createElement('option');
            mine.value = '';
            mine.textContent = '— выбрать державу —';
            picker.appendChild(mine);
            for (const r of playableRealms(v.opts && v.opts.scenario, v.opts && v.opts.startYear)) {
                if (taken.has(r.id)) continue;
                const o = document.createElement('option');
                o.value = r.id;
                const tax = r['tax' + EUGeography.year(v.opts && v.opts.startYear)];
                o.textContent = r.name.replace('*', '') + ' · ' + (tax == null ? '?' : tax) + ' дукатов';
                if (r.id === s.realm) o.selected = true;
                picker.appendChild(o);
            }
            picker.addEventListener('change', () => {
                if (picker.value) this.cmd('pickRealm', { realm: picker.value });
            });
            el.appendChild(picker);
        }
        return el;
    },

    /** The journal: one rendered line per fact, all of them from the server. */
    journal(v) {
        const list = document.createElement('ol');
        list.className = 'eu-journal';
        for (const line of v.log.slice(-40)) {
            const li = document.createElement('li');
            li.dataset.kind = line.kind;
            li.innerHTML = `<span class="eu-j-when">${esc(line.at)}</span>
                <span class="eu-j-who">${esc(this.seatName(v, line.kind === 'peace' && Number.isInteger(line.data?.seat) ? line.data.seat : line.seat))}</span>
                <span class="eu-j-what">${esc(this.lineText(v, line))}</span>`;
            list.appendChild(li);
        }
        if (!v.log.length) list.innerHTML = '<li class="eu-j-empty">пока ничего не произошло</li>';

        const box = document.createElement('div');
        box.className = 'eu-log-box';
        box.innerHTML = '<h3>Журнал</h3>';
        box.appendChild(list);

        const say = document.createElement('form');
        say.className = 'eu-say';
        say.innerHTML = '<input type="text" maxlength="300" placeholder="сказать за столом" aria-label="Сообщение">' +
            '<button type="submit">Отправить</button>';
        say.addEventListener('submit', e => {
            e.preventDefault();
            const input = /** @type {HTMLInputElement} */ (this.pick(say, 'input'));
            const text = input.value.trim();
            if (!text) return;
            this.cmd('say', { text });
            input.value = '';
        });
        box.appendChild(say);
        return box;
    },

    /**
     * The name of a side of a Battle: a seat is its player, and a side of -1 is a
     * Realm with no mat (§13.4), which has a name of its own and no seat at all.
     */
    seatName(v, seat) {
        if (seat == null) return '—';
        if (seat < 0) return 'держава без игрока';
        const s = v.seats.find(x => x.seat === seat);
        return s ? (s.you ? 'вы' : s.name) : 'место ' + seat;
    },

    /** The name of a Battle's side, reading the NPR the Battle names when it has one. */
    sideName(v, battle, seat) {
        if (battle && seat < 0 && battle.npr) {
            const found = ((v.npr && v.npr.enemies) || []).find(e => e.id === battle.npr);
            const realm = found && found.name;
            if (realm) return realm;
            const others = (v.npr && v.npr.others) || [];
            const other = others.find(o => o.id === battle.npr);
            return (other && other.name) || battle.npr;
        }
        return this.seatName(v, seat);
    },

    /** The lower-right corner of a Milestone face, in the words of the mat. */
    milestoneReward(m) {
        const r = m.reward || {};
        if (!Number.isFinite(r.amount)) return '';
        if (r.kind === 'ducats') return `+${r.amount} ${EUApp.ico('ducats', 12)}`;
        if (r.kind === 'power') {
            const icon = r.power === 'adm' ? 'admin-power' : r.power === 'dip' ? 'dip-power' : 'mil-power';
            return `+${r.amount} ${EUApp.ico(icon, 12)}`;
        }
        return '';
    },

    /** The printed name of a Realm, for a log line about a token on the map. */
    realmName(id) {
        const realm = (typeof EU_DATA !== 'undefined' && EU_DATA.realms.realms || [])
            .find(r => r.id === id);
        return realm ? realm.name.replace('*', '') : id;
    },

    /** Journal text from kind+data: the rule writes facts, the panel writes words. */
    lineText(v, line) {
        const d = line.data || {};
        switch (line.kind) {
            case 'chat': return d.text || '';
            case 'pick': return 'берёт державу ' + (realmById(d.realm) ? realmById(d.realm).name.replace('*', '') : d.realm);
            case 'start': return 'начинает партию: ' + d.seats + ' держав';
            case 'undo': return 'откат на ' + d.steps + ' шаг(а)';
            case 'pass': return 'пас: ' + d.place + '-й, получает ' + fmt(d.reward) + ' дукат(ов)';
            case 'event': return 'берёт событие раунда';
            case 'turn': return d.next == null ? 'заканчивает ход' : 'заканчивает ход, дальше ' + this.seatName(v, d.next);
            case 'round': return d.phase === 'peace' ? 'действия закончены' : 'начинает партию';
            case 'draw': return 'берёт карты: ' + d.count;
            case 'keep': return 'оставляет карту ' + d.card + ' (−' + fmt(d.paid) + ')';
            case 'discard': return d.cleanup ? 'сбрасывает карту ' + d.card : 'отказывается от карты ' + d.card;
            case 'playCard': return 'играет «' + d.title + '»';
            case 'recruit': return d.units + ' отр. в ' + d.where + ' (−' + fmt(d.ducats) + ')';
            case 'disband': return 'распускает ' + (UNIT_NAME[d.type] || d.type);
            case 'refresh': return 'возвращает в строй ' + d.count + ' отр.';
            case 'move': return 'идёт из ' + d.from + ' в ' + d.to + (d.battle ? ' — бой!' : '');
            case 'fight': return 'бросает кубики в ' + d.where + ': ' + d.atk + ' против ' + d.def;
            case 'retreat': return 'отступает из ' + d.where + (d.to ? ' в ' + d.to : '');
            case 'naval': return 'выводит ' + d.ships + ' кор. в ' + d.to + (d.battle ? ' — морской бой!' : '');
            case 'lostAtSea': return 'теряет корабль в море: ' + d.where;
            case 'shipRepair': return 'чинит корабль в порту ' + d.where;
            case 'influence': return 'вкладывает влияние в ' + d.area + (d.ducats ? ' за дукаты' : '');
            case 'marriage': return 'заключает брак с ' + d.realm;
            case 'diplomacy': return 'заключает соглашение: ' + EUContentUI.diplomacySummary(d);
            case 'diplomacyWithdrawn': return 'отзывает предложение для ' + d.target;
            case 'diplomacyDeclined': return 'предложение ' + d.from + ' отклонено державой ' + d.target;
            case 'alliance': return 'заключает союз с ' + d.realm;
            case 'war': return 'объявляет войну ' + d.realm + (d.stability ? ' (−' + d.stability + ' стаб.)' : '');
            case 'surrender': return 'сдаётся ' + d.realm;
            case 'research': return 'исследует «' + d.idea + '» (+' + d.prestige + ' престижа)';
            case 'mission': return 'выполняет миссию «' + d.title + '» (+' + d.prestige + ')';
            case 'milestone': return 'закрывает веху «' + d.title + '» (+' + d.prestige + ')';
            case 'peace': return 'заключает мир с ' + d.realm + (d.terms === 'white' ? ' (белый)' : '')
                + (d.exchange?.tax ? ' · взаимный возврат по ' + d.exchange.tax + ' Tax: ' + d.exchange.toBot.join(', ') + ' ↔ ' + d.exchange.toEnemy.join(', ') : '')
                + (d.ruler ? ' · новый правитель ' + this.realmName(d.ruler.realm) + ': ' + d.ruler.name : '')
                + (d.alliance ? ' · союз заключён' : '');
            case 'over': return d.final && d.final.winners
                ? 'партия окончена: ' + d.final.winners.map(x => this.seatName(v, x)).join(', ') + ' — победа'
                : 'партия окончена';
            case 'battleEnd': return d.winner == null ? 'бой в ' + d.where + ' закончился вничью'
                : 'победа в ' + d.where + ': ' + d.winner;
            default: return line.kind;
        }
    },

    /**
     * `<option>`s of every Scenario this build has read (`data/scenarios.json`),
     * the empty option first — the generic 1444 setup this engine has always
     * dealt, unrestricted to any Realm list. A Scenario whose Player Realms this
     * build could not resolve to a playable 1444 Realm (1618-only, or a merged
     * faction no setup card names) is still offered: naming it only narrows what
     * `pickRealm` already enforced before, through the same `r.setup` gate —
     * a host sees the printed title and decides, this build never hides one.
     */
    scenarioOptions_() {
        const list = (typeof EU_DATA !== 'undefined' && EU_DATA.scenarios && EU_DATA.scenarios.scenarios) || [];
        const opts = ['<option value="">— обычная партия (без сценария) —</option>'];
        for (const s of list) {
            opts.push(`<option value="${esc(s.id)}">${esc(s.id)}: ${esc(s.title)}</option>`);
        }
        return opts.join('');
    },

    /** No seat yet: create a party or join one by code. */
    renderDoor() {
        const wrap = document.createElement('div');
        wrap.className = 'eu-door';
        const name = (typeof Store !== 'undefined' && Store.get('euName')) || '';
        const L = (key, vars) => t(key, vars);
        wrap.innerHTML = `
            <p class="eu-lede">${esc(L('door.lede'))}</p>
            <div class="eu-door-row">
                <label>${esc(L('door.name'))} <input type="text" data-name maxlength="40" placeholder="как звать" value="${esc(name)}"></label>
            </div>
            <div class="eu-door-row">
                <label>${esc(L('door.code'))} <input type="text" data-code maxlength="4" placeholder="ABCD" autocomplete="off"></label>
                <button type="button" class="eu-btn" data-join>${esc(L('door.join'))}</button>
            </div>
            <div class="eu-door-row">
                <label>${esc(L('door.scenario'))} <select data-scenario>${this.scenarioOptions_()}</select></label>
            </div>
            <div class="eu-door-row">
                <button type="button" class="eu-btn primary" data-create>${esc(L('door.create'))}</button>
                <span class="eu-hint" data-hint>${EUNet.state === 'lost' ? esc(L('door.hint')) : ''}</span>
            </div>
            <div class="eu-door-row eu-lang-row">
                <span class="eu-hint">${esc(L('hud.language'))}</span>
                <button type="button" class="eu-btn eu-lang ${(typeof EUI18n !== 'undefined' && EUI18n.lang === 'ru') ? 'primary' : ''}" data-lang="ru">RU</button>
                <button type="button" class="eu-btn eu-lang ${(typeof EUI18n !== 'undefined' && EUI18n.lang === 'en') ? 'primary' : ''}" data-lang="en">EN</button>
            </div>`;
        const input = this.pick(wrap, '[data-name]');
        const code = this.pick(wrap, '[data-code]');
        const scenario = this.pick(wrap, '[data-scenario]');
        wrap.querySelectorAll('[data-lang]').forEach(button => {
            const el = /** @type {HTMLElement} */ (button);
            el.addEventListener('click', () => {
                EUI18n.set(el.dataset.lang);
                this.renderDoor();
            });
        });
        const remember = () => { if (typeof Store !== 'undefined') Store.set('euName', input.value.trim()); };
        this.pick(wrap, '[data-create]').addEventListener('click', () => {
            remember();
            EUNet.create(input.value.trim(), scenario.value);
            this.toast_('создаём партию…');
        });
        this.pick(wrap, '[data-join]').addEventListener('click', () => {
            remember();
            if (!code.value.trim()) { this.toast_('введите код комнаты', 'bad'); return; }
            EUNet.join(code.value.trim(), input.value.trim());
        });
        code.addEventListener('keydown', e => {
            if (e.key === 'Enter') this.pick(wrap, '[data-join]').click();
        });
        wrap.appendChild(this.saveBar(null));
        this.body.appendChild(wrap);
    },

    // --- tab: the 17 starting positions -----------------------------------
    renderRealms() {
        const year = EUGeography.year(this.view && this.view.opts && this.view.opts.startYear);
        const wrap = document.createElement('div');
        wrap.className = 'eu-realms';
        wrap.innerHTML = '<p class="eu-lede">Державы, с которых начинается партия ' + esc(String(year))
            + ' года: столичная область, стартовый налог, религия, провинции, влияние, армия и правитель.</p>';
        const grid = document.createElement('div');
        grid.className = 'eu-grid';
        for (const r of playableRealms('', year)) grid.appendChild(this.realmCard(r, year));
        wrap.appendChild(grid);
        this.body.appendChild(wrap);
    },

    /**
     * One Realm card: the face a player sees on the table.
     * @param {any} r record from EU_DATA.realms.realms
     */
    realmCard(r, year) {
        const s = realmSetup(r, year);
        const side = EUGeography.year(year);
        const el = document.createElement('article');
        el.className = 'eu-card';
        const ruler = s.ruler || {};
        const title = ruler.name || (ruler.council
            ? (ruler.council === 'Privy Council' ? 'Тайный совет' : 'Генеральные штаты') : 'Междуцарствие');
        const provinces = (s.provinces || []).map(p =>
            `<li><span class="eu-town${p.large ? ' lg' : ''}">${esc(p.name)}</span>${p.large ? '<i>крупный</i>' : ''}</li>`).join('');
        const vassals = (s.vassals || []).map(p => `<li>${esc(p.name)}</li>`).join('');
        const influence = (s.influence || []).map(i =>
            `<li><span>${esc(i.area)}</span>${EUApp.ico('influence', 16)}<b>${i.value}</b></li>`).join('');
        const military = (s.military || []).map(m =>
            `<li><span>${esc(m.where)}</span><em>${esc(m.what)}</em></li>`).join('');
        const merchants = (s.merchants || []).map(m => `<li>${EUApp.ico('trade-node', 14)}${esc(m)}</li>`).join('');
        const rel = religionLabel(r['religion' + side] || r.religion1444);

        el.innerHTML = `
            <div class="eu-card-head">
                <h2>${esc(r.name.replace('*', ''))}</h2>
                <div class="eu-money">${EUApp.ico('ducats', 18)}<b>${r['tax' + side] == null ? '—' : r['tax' + side]}</b></div>
            </div>
            <div class="eu-card-sub">
                <span class="eu-rel">${EUApp.ico(rel.icon, 14)}${rel.title}</span>
                <span class="eu-cap">${esc(EUGeography.capitalAreaFor(r, side) || '—')}</span>
            </div>
            <div class="eu-ruler">
                <span class="eu-ruler-name">${esc(title)}</span>
                ${ruler.years ? `<span class="eu-ruler-years">${esc(ruler.years)}</span>` : ''}
                ${ruler.abilities ? `<span class="eu-powers">${EUApp.power('admin-power', ruler.abilities.adm)}` +
                    `${EUApp.power('dip-power', ruler.abilities.dip)}${EUApp.power('mil-power', ruler.abilities.mil)}</span>` : ''}
            </div>
            <div class="eu-card-grid">
                <section><h3>Провинции <i>${(s.provinces || []).length}</i></h3><ul class="eu-towns">${provinces || '<li class="eu-none">—</li>'}</ul></section>
                ${vassals ? `<section><h3>Вассалы</h3><ul class="eu-towns">${vassals}</ul></section>` : ''}
                <section><h3>Влияние</h3><ul class="eu-inf">${influence || '<li class="eu-none">—</li>'}</ul></section>
                <section><h3>Войска</h3><ul class="eu-mil">${military || '<li class="eu-none">—</li>'}</ul></section>
                ${merchants ? `<section><h3>Купцы</h3><ul class="eu-merch">${merchants}</ul></section>` : ''}
            </div>
            <div class="eu-card-foot">
                ${s.colonists ? EUApp.ico('colonist', 14) + `<span>колонистов: ${s.colonists}</span>` : ''}
                ${r['marker' + side] ? `<span class="eu-marker">${esc(r['marker' + side])}</span>` : ''}
            </div>`;
        return el;
    },

    // --- tab: the bots (M8, rules/solo-bot-*) ------------------------------
    /**
     * The bots of the Solo & Bot booklet: what each one is, what it has left, and
     * what the printed chart says it will do next. Seating a bot and stepping its
     * Turn are the host's two buttons; every number on the page comes from the view
     * (EUBot and EURulesData), never from the panel.
     */
    renderBots() {
        const wrap = document.createElement('div');
        wrap.className = 'eu-bots';
        const v = this.view;
        if (!EUNet.code || !v) { this.renderDoor(); return; }
        const b = v.bots || { on: false, rows: [], levels: [] };
        wrap.innerHTML = '<p class="eu-lede">Одиночная игра с буклетом Solo &amp; Bot: за столом '
            + 'сидят боты. У бота своя колода из 24 карт, своя сложность и Bot Power вместо '
            + 'власти монарха; ход он делает по напечатанной схеме страниц 7–9.</p>';

        // --- the seats of the table that are bots
        const list = document.createElement('div');
        list.className = 'eu-grid';
        if (!b.rows.length) {
            const none = document.createElement('p');
            none.className = 'eu-none';
            none.textContent = b.said || 'за столом нет ботов';
            list.appendChild(none);
        }
        for (const row of b.rows) {
            const card = document.createElement('article');
            card.className = 'eu-card eu-bot';
            const left = Number(row.left) || 0;
            const pips = Array.from({ length: Math.max(0, Number(row.power) || 0) },
                (_, i) => `<i class="${i < left ? 'on' : 'spent'}"></i>`).join('');
            card.innerHTML = `
                <div class="eu-card-head">
                    <h2>${esc(row.realm || 'место ' + row.seat)}</h2>
                    <div class="eu-money">${esc(row.level || '')}</div>
                </div>
                <div class="eu-card-sub">
                    <span class="eu-rel">место ${row.seat}${row.mine ? ' · вы' : ''}</span>
                    <span class="eu-cap">колода ${row.deck} из ${row.deckSize}${(row.deckRemoved || []).length
                        ? ' · изъяты на эту эпоху: ' + esc(row.deckRemoved.join(', ')) : ''}</span>
                </div>
                <div class="eu-bot-power">
                    <span class="eu-hint">Bot Power</span>
                    <span class="eu-pips">${pips || '<i class="spent"></i>'}</span>
                    <span class="eu-num"><b>${left}</b> свободно · ${row.power} всего · ${row.spent} потрачено</span>
                </div>
                <ul class="eu-bot-row">
                    <li><span>сложность</span><b>${esc(row.level || '—')}</b></li>
                    <li><span>Focus</span><b>${row.focus == null ? '—' : esc(String(row.focus))}</b></li>
                    <li><span>наём за 1 BP</span><b>${row.units == null ? '—' : row.units}</b></li>
                    <li><span>минимум BP при войне</span><b>${row.minPower == null ? '—' : row.minPower}</b></li>
                </ul>
                <div class="eu-card-foot">
                    <span>следующий шаг по схеме: <b>${row.next ? esc(row.next.action) : '—'}</b></span>
                    ${row.next ? `<span class="eu-hint">${esc(row.next.why)}</span>` : ''}
                    ${row.chart ? `<span class="eu-hint">открыта схема: <b>${esc(row.chart)}</b></span>` : ''}
                    ${(row.claims || []).length ? `<span class="eu-hint">щиты: ${esc(row.claims.join(', '))}</span>` : ''}
                </div>`;
            list.appendChild(card);
        }
        wrap.appendChild(list);

        // --- the printed difficulty rows
        if (b.levels.length) {
            const table = document.createElement('table');
            table.className = 'eu-table-bots';
            table.innerHTML = '<caption>Сложность бота</caption>'
                + '<thead><tr><th>сложность</th><th>Bot Power за раунд</th><th>Focus</th>'
                + '<th>минимум BP при объявлении войны</th><th>отрядов за наём</th></tr></thead><tbody>'
                + b.levels.map(l => `<tr><td>${esc(l.level)}</td><td>${l.power}</td><td>${l.focus}</td>`
                    + `<td>${l.minPower}</td><td>${l.units}</td></tr>`).join('')
                + '</tbody>';
            wrap.appendChild(table);
        }

        // --- the booklet's facts the table uses
        const facts = document.createElement('ul');
        facts.className = 'eu-bot-facts';
        facts.innerHTML = [
            `пас: первый — +${b.passPower.first} BP, второй — +${b.passPower.second} BP`,
            `защита: ${b.defendPower} BP за наём по сложности`,
            `маньпауэр бота — не меньше ${b.minManpower}`,
            `в колоде ${b.facts.deck || 24} карт; действий ${b.actions.length}`,
        ].map(t => `<li>${esc(t)}</li>`).join('');
        wrap.appendChild(facts);

        // --- what the chart asks for that this build cannot do, and why
        const limits = document.createElement('div');
        limits.className = 'eu-bot-limits';
        const later = Object.entries(b.later || {}).map(([k, why]) =>
            `<li><b>${esc(k)}</b> — ${esc(why)}</li>`).join('');
        const missing = Object.entries(b.limits || {}).map(([k, why]) =>
            `<li><b>${esc(k)}</b> — ${esc(why)}</li>`).join('');
        limits.innerHTML = '<h3>Чего в этой сборке нет и почему</h3>'
            + '<p class="eu-hint">Это «ещё не сделано» и «нет данных», а не одно и то же:</p>'
            + `<ul class="eu-bot-later">${later || '<li class="eu-none">—</li>'}</ul>`
            + `<ul class="eu-bot-missing">${missing || '<li class="eu-none">—</li>'}</ul>`;
        wrap.appendChild(limits);

        // --- the host's two buttons: seat a bot, step its Turn
        if (v.you && v.you.role === 'host') {
            const bar = document.createElement('div');
            bar.className = 'eu-bot-bar';
            bar.innerHTML = `<span class="eu-hint">${b.canSeat
                ? 'бот садится за свободное место в лобби и играет по схеме страниц 7–9'
                : 'шаг бота делает хозяин стола, когда ход у бота'}</span>`;
            if (b.canSeat) {
                const label = document.createElement('label');
                label.className = 'eu-hint';
                label.textContent = 'место бота: ';
                const seatSel = document.createElement('select');
                for (const s of v.seats) {
                    const free = !s.realm;
                    const opt = document.createElement('option');
                    opt.value = String(s.seat);
                    opt.textContent = `место ${s.seat}` + (s.realm ? ` — ${s.realm}` : ' — свободно');
                    opt.disabled = !free;
                    seatSel.appendChild(opt);
                }
                const levelSel = document.createElement('select');
                for (const l of (b.levels.length ? b.levels : [{ level: b.defaultLevel }])) {
                    const opt = document.createElement('option');
                    opt.value = l.level;
                    opt.textContent = l.level;
                    if (l.level === b.defaultLevel) opt.selected = true;
                    levelSel.appendChild(opt);
                }
                const seat = document.createElement('button');
                seat.type = 'button';
                seat.className = 'eu-btn';
                seat.textContent = 'Посадить бота';
                seat.addEventListener('click', () => this.cmd('botSeat',
                    { seat: Number(seatSel.value), level: levelSel.value }));
                bar.appendChild(label);
                bar.appendChild(seatSel);
                bar.appendChild(levelSel);
                bar.appendChild(seat);
            }
            const step = document.createElement('button');
            step.type = 'button';
            step.className = 'eu-btn primary';
            step.textContent = 'Следующий ход';
            step.disabled = !b.canStep; step.title = step.disabled ? 'Сейчас нет хода бота, который вы можете выполнить.' : '';
            step.title = b.canStep ? 'весь ход по напечатанной схеме, одним нажатием'
                : 'ход бота — в фазе действий, когда ход у бота';
            step.addEventListener('click', () => this.cmd('botTurnAll'));
            bar.appendChild(step);
            wrap.appendChild(bar);
        }
        this.body.appendChild(wrap);
    },

    // --- tab: the dictionary, drawn ---------------------------------------
    renderIcons() {
        const ids = EU_DATA.icons.canonical || [];
        const byIcon = new Map();
        for (const a of EU_DATA.icons.aliases) {
            if (a.kind !== 'icon' && a.kind !== 'value') continue;
            const list = byIcon.get(a.icon) || [];
            list.push(a);
            byIcon.set(a.icon, list);
        }
        const wrap = document.createElement('div');
        wrap.className = 'eu-icons';
        wrap.innerHTML = `<p class="eu-lede">${ids.length} обозначений корпуса, каждое нарисовано вектором. ` +
            `Всего в тексте ${EU_DATA.icons.aliases.length} различных написаний символов.</p>`;
        const grid = document.createElement('div');
        grid.className = 'eu-icon-grid';
        for (const id of ids) {
            const items = (byIcon.get(id) || []).sort((a, b) => b.count - a.count);
            const el = document.createElement('figure');
            el.className = 'eu-icon-cell';
            el.innerHTML = `<div class="eu-icon-art">${EUApp.ico(id, EU_ICON_CELL)}</div>
                <figcaption><code>${esc(id)}</code>
                <span class="eu-icon-use">${items.reduce((n, a) => n + a.count, 0)}×</span>
                <small>${items.slice(0, 3).map(a => esc(a.raw)).join(' · ') || '—'}</small></figcaption>`;
            grid.appendChild(el);
        }
        wrap.appendChild(grid);
        this.body.appendChild(wrap);
    },

    // --- tab: what the numbers mean ---------------------------------------
    renderRules() {
        const rows = [
            ['Дукаты', 'ducats', 'Стартовый налог державы; доход в фазу Income & Upkeep.'],
            ['Провинция', 'province', 'Клетка области; город отмечен жетоном [Town].'],
            ['Город', 'town', '(L) — крупный город: две клетки при осаде.'],
            ['Вассал', 'vassal-token', 'Держава под сюзереном: налог идёт сюзерену.'],
            ['Влияние', 'influence', 'Кубик в области на старте: 2 в столичной, 1 в соседних.'],
            ['Монаршая власть', 'monarch-power', 'ADM / DIP / MIL: от 0 до 3 на треке правителя.'],
            ['Кубики боя', 'die-infantry', 'Три пехотных кубика плюс кубики генерала.'],
            ['Беспорядки', 'unrest', 'В фазе III бросьте кубик мятежников за каждый город или вассала с беспорядками. Восстание может стоить отряда или провинции.'],
        ];
        const wrap = document.createElement('div');
        wrap.className = 'eu-rules';
        wrap.innerHTML = '<p class="eu-lede">Короткая справка по знакам, которые встречаются на картах ' +
            'и в правилах. Полные правила — следующими ломтями.</p>';
        const dl = document.createElement('dl');
        dl.className = 'eu-gloss';
        for (const [name, icon, text] of rows) {
            const d = document.createElement('div');
            d.innerHTML = `<dt>${EUApp.ico(icon, 22)}<span>${esc(name)}</span></dt><dd>${esc(text)}</dd>`;
            dl.appendChild(d);
        }
        wrap.appendChild(dl);
        this.body.appendChild(wrap);
    },

    // --- helpers ----------------------------------------------------------
    ico(id, size) { return (typeof EUIcons !== 'undefined') ? EUIcons.svg(id, size) : ''; },

    power(id, value) { return `<span class="eu-pw">${EUApp.ico(id, 15)}<b>${value}</b></span>`; },
};

/**
 * Every playable Realm of one side of the board, in the order of the setup
 * cards: the 1444 side is every Realm with `setup` (the book's default), the
 * 1618 side every Realm whose Scenario table prints a 1618 card.
 * @param {string} [scenarioId]
 * @param {number} [year]
 */
function playableRealms(scenarioId, year) {
    const side = EUGeography.year(year);
    const all = (EU_DATA.realms.realms || []).filter(r => EUPlayers.setupOf(r, side));
    const list = (EU_DATA.scenarios && EU_DATA.scenarios.scenarios) || [];
    const sc = scenarioId ? list.find(s => s.id === scenarioId) : null;
    // A Scenario with a resolved Player Realms list only offers those Realms in
    // the picker — the same list `pickRealm` enforces on the server (§2 of the
    // Scenario's Key Information); a Scenario this build could not resolve
    // (realms: null) offers every playable Realm, exactly as an unnamed table does.
    return sc && sc.realms ? all.filter(r => sc.realms.includes(r.id)) : all;
}

/**
 * The setup card a Realm shows on the board of `year`: the 1618 table of a
 * 1618 side, the printed 1444 card otherwise.
 * @param {any} r
 * @param {number} [year]
 */
function realmSetup(r, year) {
    const side = EUGeography.year(year);
    return EUPlayers.setupOf(r, side) || r.setup || {};
}

/** One Realm record by id (or null). */
function realmById(id) {
    return (EU_DATA.realms.realms || []).find(r => r.id === id) || null;
}

/** Russian name of a Round phase. */
function phaseName(id) {
    return ({
        draw: 'Карты', action: 'Действия', peace: 'Мир и мятежи', income: 'Доход', cleanup: 'Уборка',
    })[id] || id;
}

/**
 * The printed card text in the panel's language of symbols: the transcription
 * writes game symbols as [Stability] and costs as **3*** — the asterisk of a
 * display-card action is a Power cost, and it stays visible as printed.
 */
function CardText(line) {
    return String(line)
        .replace(/\*\*(.+?)\*\*/g, '$1')
        .replace(/\*/g, '')
        .trim();
}

/** Faces of a battle die, as the rule names them, in short. */
const DIENAME = {
    infantry: 'пех', 'infantry-double': 'пех×2', cavalry: 'кав', artillery: 'арт', blank: '—',
};

/** Russian name of a unit type; the ids themselves are the rule data. */
const UNIT_NAME = {
    infantry: 'пехота', cavalry: 'кавалерия', artillery: 'артиллерия',
    lightShip: 'лёгкий корабль', heavyShip: 'тяжёлый корабль', galley: 'галера',
};

/** Is this amount nothing? A pass past the ladder pays no Ducats at all. */
function isZero(n) {
    return Math.round(Number(n) * 10) === 0;
}

/** A number with at most one decimal, for coins and half-coins. */
function fmt(n) {
    const v = Math.round(Number(n) * 10) / 10;
    return Number.isInteger(v) ? String(v) : v.toFixed(1);
}

/** "+3" / "−2" / "0" — the sign is part of the meaning. */
function signed(n) {
    const v = Number(n);
    if (!v) return '0';
    return (v > 0 ? '+' : '−') + fmt(Math.abs(v));
}

/** One user-facing string; the dictionary is optional in the headless tests. */
function t(key, vars) {
    if (typeof EUI18n === 'undefined' || !EUI18n || typeof EUI18n.t !== 'function') return key;
    return vars ? EUI18n.t(key, vars) : EUI18n.t(key);
}

function phaseLabel(phase) {
    const key = ({ lobby: 'phase.lobby', play: 'phase.play' })[phase];
    if (!key) return phase;
    const text = t(key);
    return text === key ? phase : text;
}

/** Escape a string for innerHTML. */
function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, ch =>
        ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch] || ch);
}

/**
 * §19.1-19.2 on the mat: the Cardinal track left to right, the Roma slot, and who
 * controls the Curia — with the printed "Uncontested" qualification.
 */
/** §18.7: the Empire's official Religion as the panel names it. */
function hreReligionLine(e) {
    if (!e) return '—';
    if (e.religion === 'dissolved') return 'HRE распущена (революционная идеология императора)';
    if (e.religion === null || e.religion === undefined) return 'официальной религии нет';
    if (e.religion === 'protestant') return 'протестантская';
    if (e.religion === 'catholic') return 'католическая';
    return String(e.religion);
}

function curiaLine(c) {
    if (!c) return 'курия не заведена';
    if (!c.track.some(x => x.realm) && !c.roma) {
        return c.opening ? 'печатная стартовая курия сценария ' + esc(c.opening) + ' не разложена'
            : esc(c.said || 'курия пуста');
    }
    const slots = c.track.map(x => x.realm ? esc(x.realm) : '—').join(' · ');
    const control = c.controller
        ? 'контролёр: ' + esc(c.controller) + (c.sejm ? ' · мест: ' : ' · кардиналов: ') + c.most + (c.uncontested ? ' (без спора)' : '')
        : 'контролёра нет';
    return esc(slots) + (c.roma ? ' · Roma: ' + esc(c.roma) : '') + ' · ' + control;
}

/**
 * §16.5: a printed Secondary Effect symbol -> its Russian name and whether this
 * build can carry it. The second half is printed too, so a card never looks
 * stronger than the table plays it.
 */
function secondaryLabel(key) {
    const map = {
        unrest: ['Беспокойство/мятеж: кубики за каждый город с беспокойством', false],
        native: ['Восстание туземцев: колонист и беспокойство в далёком городе', true],
        lostAtSea: ['Потеря в море: корабль у соседа без родного порта', true],
        pirates: ['Пираты: корабль в морской торговый узел', false],
        cardinal: ['Смерть кардинала: кардинал уходит с курии', false],
        attrition: ['Потери: 1 сухопутная единица на каждые 4 в войне', false],
        disloyal: ['Непослушные вассалы: беспокойство и повстанцы', false],
        dnpr: ['Расширение малых держав', false],
        religious: ['Распространение заразной веры', false],
        revolution: ['Распространение революции', true],
        powerStruggle: ['Борьба за власть', true],
    };
    return map[key] || null;
}

/** Printed religion letter -> the icon and the Russian name. */
function religionLabel(id) {
    const map = {
        catholic: ['religion', 'католицизм'],
        'counter-reformed': ['protestant-counter-reformed-token', 'контрреформация'],
        protestant: ['protestant-counter-reformed-token', 'протестантизм'],
        orthodox: ['religion', 'православие'],
        muslim: ['religion', 'ислам'],
        // §15 "Diverse Faiths": no faith dominates an Area — a token, not a faith
        // a Realm can hold.
        diverse: ['religion', 'разные веры'],
        revolutionary: ['religion', 'революционная идеология'],
    };
    const hit = map[id] || ['religion', id || '—'];
    return { icon: hit[0], title: hit[1] };
}
