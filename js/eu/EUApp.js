// EUApp.js — the EU4 overlay: its own panel layer on top of ArcEngine.
//
// The board game is played on a table; the screen only has to do what a table cannot:
// hold the state, count the money, show the map and hand each player their own sheet.
// This file is the shell of that layer — one panel, tabs, and the first two screens
// that prove the data: the 17 Realm cards and the icon dictionary.
//
// UI rule of the port: elements built here are NOT UI_LAYOUT records. The panel is a
// dynamic table (rows per Realm, cells per province) exactly like the "waha" supergame
// overlay, and UILayout.js describes fixed HUD anchors only.
// Kit numbers of the panel stay literals, here or in Constants.js, never in CSS strings.
const EU_ICON_CELL = 40;                 // px: icon size in the dictionary grid
const EU_PANEL_TITLE = 'Цена власти';    // printed title of the game

/** @satisfies {Record<string, any>} */
const EUApp = {
    /** Tabs: id -> title. Order is the order of the buttons. */
    TABS: [
        ['realms', 'Державы'],
        ['icons', 'Иконки'],
        ['rules', 'Справка'],
    ],

    root: null,
    body: null,
    tab: 'realms',
    open: false,

    /** Called once from main.js or by the ?eu URL flag. */
    init() {
        if (this.root) return this;
        if (typeof EUIcons !== 'undefined' && typeof EU_DATA !== 'undefined') {
            EUIcons.setIds(EU_DATA.icons.canonical);
        }
        this.root = document.createElement('div');
        this.root.id = 'eu-overlay';
        this.root.className = 'eu-overlay';
        this.root.setAttribute('aria-hidden', 'true');
        this.root.innerHTML = `
            <div class="eu-panel" role="dialog" aria-label="Europa Universalis">
                <header class="eu-head">
                    <h1>${EU_PANEL_TITLE} <span class="eu-sub">1444</span></h1>
                    <nav class="eu-tabs" role="tablist"></nav>
                    <button class="eu-close" type="button" aria-label="Закрыть">×</button>
                </header>
                <div class="eu-body"></div>
                <footer class="eu-foot">
                    <span class="eu-foot-src">текст корпуса · EU4/transcription</span>
                    <span class="eu-foot-net">локальная сеть: сервер держит состояние</span>
                </footer>
            </div>`;
        document.body.appendChild(this.root);
        this.body = this.root.querySelector('.eu-body');

        const nav = this.root.querySelector('.eu-tabs');
        for (const [id, title] of this.TABS) {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'eu-tab';
            b.dataset.tab = id;
            b.textContent = title;
            b.addEventListener('click', () => this.show(id));
            nav.appendChild(b);
        }
        this.root.querySelector('.eu-close').addEventListener('click', () => this.hide());
        this.root.addEventListener('keydown', e => { if (e.key === 'Escape') this.hide(); });

        // A small launcher, so the overlay is reachable without a URL flag.
        const launcher = document.createElement('button');
        launcher.type = 'button';
        launcher.className = 'eu-launch';
        launcher.textContent = 'EU4';
        launcher.title = 'Europa Universalis — Цена власти (F8)';
        launcher.addEventListener('click', () => this.toggle());
        document.body.appendChild(launcher);

        window.addEventListener('keydown', e => {
            if (e.key === 'F8') { e.preventDefault(); this.toggle(); }
        });

        const saved = (typeof Store !== 'undefined' && Store.get('euTab')) || 'realms';
        this.show(this.TABS.some(t => t[0] === saved) ? saved : 'realms');
        if (/[?&]eu(=|&|$)/.test(location.search)) this.show(this.tab, true);
        return this;
    },

    show(tab, force = false) {
        this.tab = tab;
        for (const b of this.root.querySelectorAll('.eu-tab')) {
            b.classList.toggle('on', b.dataset.tab === tab);
            b.setAttribute('aria-selected', String(b.dataset.tab === tab));
        }
        this.body.innerHTML = '';
        if (tab === 'realms') this.renderRealms();
        else if (tab === 'icons') this.renderIcons();
        else this.renderRules();
        if (typeof Store !== 'undefined') Store.set('euTab', tab);
        if (force) this.openPanel();
    },

    openPanel() {
        this.open = true;
        this.root.classList.add('on');
        this.root.setAttribute('aria-hidden', 'false');
    },

    hide() {
        this.open = false;
        this.root.classList.remove('on');
        this.root.setAttribute('aria-hidden', 'true');
    },

    toggle() {
        this.open ? this.hide() : this.openPanel();
    },

    // --- screen 1: the 17 starting positions --------------------------------
    renderRealms() {
        const realms = (EU_DATA.realms.realms || []).filter(r => r.setup);
        const wrap = document.createElement('div');
        wrap.className = 'eu-realms';

        const intro = document.createElement('p');
        intro.className = 'eu-lede';
        intro.textContent = 'Семнадцать держав, с которых начинается партия 1444 года: ' +
            'столичная область, стартовый налог, религия, провинции, влияние, армия и правитель.';
        wrap.appendChild(intro);

        const grid = document.createElement('div');
        grid.className = 'eu-grid';
        for (const r of realms) grid.appendChild(this.realmCard(r));
        wrap.appendChild(grid);
        this.body.appendChild(wrap);
        this.drawIcons(this.body);
    },

    /**
     * One Realm card: the face a player sees on the table.
     * @param {any} r record from EU_DATA.realms.realms
     */
    realmCard(r) {
        const s = r.setup || {};
        const el = document.createElement('article');
        el.className = 'eu-card';
        el.dataset.religion = r.religion1444 || '';

        const ruler = s.ruler || {};
        const title = ruler.name || (ruler.council ? (ruler.council === 'Privy Council' ? 'Тайный совет' : 'Генеральные штаты') : 'Междуцарствие');

        const provinces = (s.provinces || []).map(p =>
            `<li><span class="eu-town${p.large ? ' lg' : ''}">${esc(p.name)}</span>${p.large ? '<i>крупный</i>' : ''}</li>`).join('');
        const vassals = (s.vassals || []).map(p => `<li>${esc(p.name)}</li>`).join('');
        const influence = (s.influence || []).map(i =>
            `<li><span>${esc(i.area)}</span>${EUApp.ico('influence', 16)}<b>${i.value}</b></li>`).join('');
        const military = (s.military || []).map(m =>
            `<li><span>${esc(m.where)}</span><em>${esc(m.what)}</em></li>`).join('');
        const merchants = (s.merchants || []).map(m => `<li>${EUApp.ico('trade-node', 14)}${esc(m)}</li>`).join('');
        const rel = religionLabel(r.religion1444);

        el.innerHTML = `
            <div class="eu-card-head">
                <h2>${esc(r.name)}</h2>
                <div class="eu-money">${EUApp.ico('ducats', 18)}<b>${r.tax1444 == null ? '—' : r.tax1444}</b></div>
            </div>
            <div class="eu-card-sub">
                <span class="eu-rel">${EUApp.ico(rel.icon, 14)}${rel.title}</span>
                <span class="eu-cap">${esc(r.capitalArea || '—')}</span>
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
                ${r.hasVassalToken ? EUApp.ico('vassal-token', 14) + '<span>вассал</span>' : ''}
                ${r.marker1444 ? `<span class="eu-marker">${esc(r.marker1444)}</span>` : ''}
            </div>`;
        return el;
    },

    // --- screen 2: the dictionary, drawn --------------------------------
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

    // --- screen 3: what the numbers mean --------------------------------
    renderRules() {
        const rows = [
            ['Дукаты', 'ducats', 'Стартовый налог державы; доход в фазу Income & Upkeep.'],
            ['Провинция', 'province', 'Клетка области; город отмечен жетоном [Town].'],
            ['Город', 'town', '(L) — крупный город: две клетки при осаде.'],
            ['Вассал', 'vassal-token', 'Держава под сюзереном: налог идёт сюзерену.'],
            ['Влияние', 'influence', 'Кубик в области на старте: 2 в столичной, 1 в соседних.'],
            ['Монаршая власть', 'monarch-power', 'ADM / DIP / MIL: от 0 до 3 на треке правителя.'],
            ['Кубики боя', 'die-infantry', 'Три пехотных кубика плюс кубики генерала.'],
            ['Беспорядки', 'unrest', 'Растут от налогов и войн, дают повстанцев.'],
        ];
        const wrap = document.createElement('div');
        wrap.className = 'eu-rules';
        wrap.innerHTML = '<p class="eu-lede">Короткая справка по знакам, которые встречаются на картах ' +
            'и в правилах. Полные правила — вкладка «Правила» следующего этапа.</p>';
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

    // --- icon helpers ----------------------------------------------------
    /** Inline SVG of one canonical icon (safe: built here, not from data). */
    ico(id, size) {
        return (typeof EUIcons !== 'undefined') ? EUIcons.svg(id, size) : '';
    },

    /** One Monarch Power value: icon + digit. */
    power(id, value) {
        return `<span class="eu-pw">${EUApp.ico(id, 15)}<b>${value}</b></span>`;
    },

    /** Turn every <canvas data-eu-icon> into a painted icon (map markers later). */
    drawIcons(root) {
        if (typeof EUIcons === 'undefined') return;
        for (const c of root.querySelectorAll('canvas[data-eu-icon]')) {
            const size = Number(c.getAttribute('width')) || 24;
            EUIcons.paint(/** @type {CanvasRenderingContext2D} */ (c.getContext('2d')),
                c.dataset.euIcon, 0, 0, size);
        }
    },
};

/** Escape a string for innerHTML. */
function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, ch =>
        ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch] || ch);
}

/** Printed religion letter -> the icon and the Russian name. */
function religionLabel(id) {
    const map = {
        catholic: ['religion', 'католицизм'],
        'counter-reformed': ['protestant-counter-reformed-token', 'контрреформация'],
        protestant: ['protestant-counter-reformed-token', 'протестантизм'],
        orthodox: ['religion', 'православие'],
        muslim: ['religion', 'ислам'],
    };
    const hit = map[id] || ['religion', id || '—'];
    return { icon: hit[0], title: hit[1] };
}
