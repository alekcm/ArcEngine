// Presentation vocabulary shared by the atlas and HUD. No game decisions live here.
/** @satisfies {Record<string, any>} */
const EUPresentation = {
    credits: ['assets/eu/CREDITS.md', 'assets/eu/fonts/OFL-Cormorant.txt', 'assets/eu/fonts/OFL-Manrope.txt'],
    realms: {
        england: ['Англия', '#aa5a50', 'Ланкастеры', 'Лондон'],
        france: ['Франция', '#527c9b', 'Валуа', 'Париж'],
        castile: ['Кастилия', '#baa15f', 'Трастамара', 'Кастилия'],
        austria: ['Австрия', '#d2c6ac', 'Габсбурги', 'Вена'],
        ottomans: ['Османы', '#5f927d', 'Османская династия', 'Эдирне'],
        poland: ['Польша', '#b57b81', 'Ягеллоны', 'Краков'],
        venice: ['Венеция', '#71a3a1', 'Морская республика', 'Венеция'],
        portugal: ['Португалия', '#91a182', 'Ависская династия', 'Лиссабон'],
        aragon: ['Арагон', '#c3a878', 'Трастамара', 'Барселона'],
        burgundy: ['Бургундия', '#8f6a82', 'Валуа-Бургундские', 'Дижон'],
        scotland: ['Шотландия', '#b7a66e', 'Стюарты', 'Лотиан'],
        denmark: ['Дания', '#a96d63', 'Ольденбурги', 'Копенгаген'],
        sweden: ['Швеция', '#86a2a5', '', 'Стокгольм'],
        norway: ['Норвегия', '#8c9fa1', '', 'Акерсхус'],
        muscovy: ['Московия', '#b5a17b', 'Рюриковичи', 'Москва'],
        lithuania: ['Литва', '#aa9299', 'Ягеллоны', 'Вильнюс'],
        hungary: ['Венгрия', '#b28c72', '', 'Пешт'],
        bohemia: ['Богемия', '#9aa28b', '', 'Прага'],
        mamluks: ['Мамлюки', '#bca66b', '', 'Каир'],
        morocco: ['Марокко', '#b8a183', '', 'Фес'],
        tunis: ['Тунис', '#aba589', '', 'Тунис'],
        novgorod: ['Новгород', '#899c8d', 'Вечевая республика', 'Новгород'],
        'papal-states': ['Папская область', '#c3b38d', '', 'Рим'],
        'teutonic-order': ['Тевтонский орден', '#b7b8a3', '', 'Мариенбург'],
        brandenburg: ['Бранденбург', '#a58e7c', 'Гогенцоллерны', 'Берлин'],
        milan: ['Милан', '#8caa9e', '', 'Милан'],
        savoy: ['Савойя', '#b09386', '', 'Шамбери'],
        naples: ['Неаполь', '#9c8f98', '', 'Неаполь'],
        byzantium: ['Византия', '#a77c97', 'Палеологи', 'Константинополь'],
    },
    // Display modes. "terrain" (Рельеф) was removed: relief lives in the shading of
    // the ground, not in a mode of its own. "trade" paints every trade node of the
    // deck — land and sea — and the Sea Zones where ships can guard sea trade.
    mapLayers: { political: 'Державы', religion: 'Религия', hre: 'СРИ', trade: 'Торговля' },
    religions: {
        catholic: { label: 'Католичество', color: '#d8c687' },
        orthodox: { label: 'Православие', color: '#a39ac6' },
        muslim: { label: 'Ислам', color: '#75aa91' },
        protestant: { label: 'Протестантизм', color: '#6d9fbe' },
        'counter-reformed': { label: 'Контрреформация', color: '#be7969' },
        diverse: { label: 'Смешанная вера', color: '#c79d7f' },
        unknown: { label: 'Не указана', color: '#929b95' },
    },
    empireColors: { inside: '#c3a163', elector: '#e1c77d', outside: '#7e8d83', left: '#ad796c',
        border: '#f8d985', outerBorder: '#974d43', closed: '#58665e' },
    _isRu() { return typeof EUI18n === 'undefined' || !EUI18n || EUI18n.lang !== 'en'; },
    _ru() {
        if (typeof EU_LOCALE_RU !== 'undefined') return EU_LOCALE_RU;
        if (this._ruCache !== undefined) return this._ruCache;
        try { this._ruCache = typeof module !== 'undefined' && module && typeof (/** @type {any} */ (module).require) === 'function' ? /** @type {any} */ (module).require('./EULocaleRu.js') : null; }
        catch { this._ruCache = null; }
        return this._ruCache;
    },
    _content() {
        if (typeof EU_LOCALE_RU_CONTENT !== 'undefined') return EU_LOCALE_RU_CONTENT;
        if (this._contentCache !== undefined) return this._contentCache;
        try { this._contentCache = typeof module !== 'undefined' && module && typeof (/** @type {any} */ (module).require) === 'function' ? /** @type {any} */ (module).require('./EULocaleRuEvents.js') : null; }
        catch { this._contentCache = null; }
        return this._contentCache;
    },
    _ciLookup(bucket, map, key) {
        if (!map || !key) return null;
        if (Object.hasOwn(map, key)) return map[key];
        const low = String(key).toLowerCase();
        if (Object.hasOwn(map, low)) return map[low];
        const up = String(key).toUpperCase();
        if (Object.hasOwn(map, up)) return map[up];
        if (!this._ciMaps) this._ciMaps = {};
        if (!this._ciMaps[bucket]) {
            const idx = Object.create(null);
            for (const [k, v] of Object.entries(map)) idx[k.toLowerCase()] = v;
            this._ciMaps[bucket] = idx;
        }
        return this._ciMaps[bucket][low] || null;
    },
    religion(faith) {
        const key = String(faith || '').toLowerCase();
        const base = Object.hasOwn(this.religions, key) ? this.religions[key] : this.religions.unknown;
        if (typeof EUI18n !== 'undefined' && EUI18n && typeof EUI18n.t === 'function') {
            const ik = 'faith.' + (key === 'counter-reformed' ? 'counterReformed' : key || 'unknown');
            const tr = EUI18n.t(ik);
            if (tr && tr !== ik) return { label: tr, color: base.color };
        }
        return base;
    },
    areaFaith(area, view, printed = null) {
        const faiths = view && view.religion && view.religion.faiths;
        // An explicit null is a fact too, not permission to guess from the owner.
        return faiths && Object.hasOwn(faiths, area) ? faiths[area] : printed;
    },
    leftHre(area, view) { return !!(view && view.hre && view.hre.left && view.hre.left[String(area).toUpperCase()]); },
    hreDescription(status, left = false) {
        const printed = status === 'inside' ? 'Внутри границы СРИ' : status === 'partial' ? 'Частично внутри границы СРИ' : 'Вне границы СРИ';
        return printed + (left ? ' · жетон «Вне СРИ»' : '');
    },
    titles: {
        'Central Authority': 'Центральная власть', 'Development': 'Развитие',
        'Exceptional Year': 'Урожайный год', 'Commercial Growth': 'Рост торговли',
        'Harbor Refugees': 'Приют для беженцев', 'Increase Stability': 'Стабильность',
        'Man of the Church': 'Служитель церкви', 'Revolutionary Ideas': 'Новые идеи',
        'Counterespionage': 'Контрразведка', 'Naval Traditions': 'Морские традиции',
        'New Alliance': 'Новый союз', 'Royal Marriage': 'Династический брак',
        'Spy Network': 'Шпионская сеть', 'Study Technology': 'Изучение технологий',
        'Subjugate': 'Подчинение', 'Forced March': 'Форсированный марш',
        'Inspired Leadership': 'Вдохновенное командование', 'Logistics Master': 'Мастер снабжения',
        'Mercenaries': 'Наёмники', 'Military Reforms': 'Военные реформы',
        'Military Traditions': 'Военные традиции', 'Naval Maneuver': 'Морской манёвр',
        'One Step Ahead': 'На шаг впереди', 'Siege Assault': 'Штурм крепости',
        'Superior Tactics': 'Превосходная тактика', 'Tactical Retreat': 'Тактическое отступление',
        'Comet Sighted': 'Явление кометы', 'Plague': 'Чума', 'Revolts': 'Восстания',
        'Disputed Succession': 'Спор о наследовании', 'Pretender to the Throne': 'Претендент на престол',
        'The Lollard Heresy': 'Ересь лоллардов', 'Wars of the Roses': 'Война Алой и Белой розы',
        'Vlad the Impaler': 'Влад Цепеш', 'The Renaissance!': 'Возрождение',
        'Black Army of Hungary': 'Чёрная армия Венгрии', 'Imperial Intervention': 'Вмешательство империи',
        'The Peasants’ War': 'Крестьянская война', 'Border Friction': 'Пограничный конфликт',
        'The Printing Press': 'Печатный станок', 'Iberian Wedding': 'Иберийская свадьба',
        'Christopher Columbus': 'Христофор Колумб', 'Religious Zeal': 'Религиозное рвение',
        'Heretics': 'Еретики', 'Disloyal Allies': 'Неверные союзники',
        'Unhappy Artisans': 'Недовольство ремесленников', 'Unhappy Peasants': 'Недовольство крестьян',
        'Treaty of Tordesillas': 'Тордесильясский договор', 'Growth of Cities': 'Рост городов',
        'A Bountiful Harvest': 'Богатый урожай', 'Iberian Diaspora': 'Иберийская диаспора',
        'Scandal at the Curia': 'Скандал в курии', 'Nobles Demand Privileges': 'Привилегии для знати',
    },
    cities: {
        London: 'Лондон', Paris: 'Париж', Madrid: 'Мадрид', Wien: 'Вена', Lisboa: 'Лиссабон',
        Constantinople: 'Константинополь', Edirne: 'Эдирне', Moskva: 'Москва', Roma: 'Рим',
        Venezia: 'Венеция', Stockholm: 'Стокгольм', København: 'Копенгаген', Kraków: 'Краков',
        Vilnius: 'Вильнюс', Praha: 'Прага', Pest: 'Пешт', Bordeaux: 'Бордо', Lothian: 'Лотиан',
        Barcelona: 'Барселона', Napoli: 'Неаполь', Qahirah: 'Каир', Tunis: 'Тунис', Fez: 'Фес',
        Novgorod: 'Новгород', Berlin: 'Берлин', Genova: 'Генуя', Milano: 'Милан',
    },
    decks: {
        ADM: ['Управление', 'crown', '#4e745d', 'УПР', 'Admin'],
        DIP: ['Дипломатия', 'quill', '#4b7187', 'ДИП', 'Diplo'],
        MIL: ['Военное дело', 'swords', '#995c51', 'ВОЕН', 'Mil'],
    },
    deckLabel(deck, short = false) {
        const k = String(deck || '').toUpperCase();
        const d = this.decks[k];
        if (!d) return this._isRu() ? 'Карта' : 'Card';
        if (!this._isRu()) return short ? k : d[4];
        return short ? d[3] : d[0];
    },
    paths: {
        crown: '<path d="m3 7 4 3 5-6 5 6 4-3-2 12H5L3 7Z"/><path d="M5 16h14"/>',
        coin: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="6"/><path d="M10 8h2a4 4 0 0 1 0 8h-2V8Z"/>',
        reserve: '<circle cx="12" cy="7" r="3"/><path d="M6 21v-4a6 6 0 0 1 12 0v4M4 10a3 3 0 0 0-1 5M20 10a3 3 0 0 1 1 5"/>',
        balance: '<path d="M12 3v17M5 21h14M4 7h16M5 7l-3 7h6L5 7Zm14 0-3 7h6l-3-7Z"/>',
        laurel: '<path d="M10 21C1 16 2 6 7 3M14 21c9-5 8-15 3-18M5 8l4 1M4 12l5 1M6 17l4-1M19 8l-4 1M20 12l-5 1M18 17l-4-1"/>',
        swords: '<path d="m4 3 3 1 13 15-1 2L4 7 4 3Zm16 0-3 1-4 5M11 13l-6 8-2-2 5-6M3 16l5 5M16 21l5-5"/>',
        castle: '<path d="M4 21V5h4v3h3V5h3v3h3V5h3v16H4Z"/><path d="M10 21v-6h4v6M7 11v2m10-2v2"/>',
        ship: '<path d="m2 17 3 4h13l4-4H2ZM12 3v14M10 5 4 14h6V5Zm4 1v8h6l-6-8Z"/>',
        quill: '<path d="M4 20 16 8M5 17C6 5 12 3 21 3c0 9-5 13-13 14M7 14l3 3M10 10l4 3"/>',
        map: '<path d="m3 5 6-2 6 2 6-2v16l-6 2-6-2-6 2V5Zm6-2v16m6-14v16"/>',
        compass: '<circle cx="12" cy="12" r="9"/><path d="m16 8-2 6-6 2 2-6 6-2Z"/>',
        search: '<circle cx="10" cy="10" r="6"/><path d="m15 15 6 6"/>',
        plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>',
        close: '<path d="m6 6 12 12M18 6 6 18"/>', arrow: '<path d="M4 12h16m-6-6 6 6-6 6"/>',
        chevron: '<path d="m8 4 8 8-8 8"/>', book: '<path d="M12 5C8 2 4 3 2 4v16c3-2 7-2 10 0 3-2 7-2 10 0V4c-3-2-7-2-10 1Zm0 0v15"/>',
        cards: '<rect x="7" y="3" width="13" height="18" rx="1"/><path d="M4 6H2v15h3M10 8h7m-7 4h7m-7 4h4"/>',
        globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c-6 5-6 13 0 18 6-5 6-13 0-18Z"/>',
        check: '<path d="m5 12 4 4L20 5"/>', eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
        flag: '<path d="M5 22V3m0 0c5-5 9 5 15 0v11c-6 5-10-5-15 0"/>',
        help: '<circle cx="12" cy="12" r="9"/><path d="M9 9a3 3 0 1 1 5 2c-2 1-2 2-2 3m0 3v.1"/>',
        undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
        play: '<polygon points="7 4 20 12 7 20 7 4"/>',
        pause: '<rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/>',
        shield: '<path d="M12 3 4 6v6c0 5 3.4 8.5 8 10 4.6-1.5 8-5 8-10V6l-8-3Z"/>',
        list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
        // Board-game iconography matching the top-bar 24×24 stroke style.
        star: '<polygon points="12 2 15.1 8.3 22 9.3 17 14.1 18.2 21 12 17.7 5.8 21 7 14.1 2 9.3 8.9 8.3 12 2"/>',
        cube: '<path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Z"/><path d="m12 12 8-4.5M12 12v9M12 12 4 7.5"/>',
        flame: '<path d="M12 2c2 3 5 5.5 5 10a5 5 0 0 1-10 0c0-2.5 1.2-4.6 2.6-6.2C9.4 7.8 10.6 9 12 9c-.4-2.5-.6-4.7 0-7Z"/>',
        ring: '<circle cx="12" cy="14" r="6"/><path d="m9 6 3-3 3 3-3 2-3-2Z"/>',
        brokenRing: '<circle cx="12" cy="14" r="6"/><path d="m12 4-2 5 4 2-2 5"/>',
        alliance: '<path d="m8 12 3 3a2 2 0 0 0 3 0l4-4-3-3-3 1-4-2-4 4 4 4"/><path d="m16 12 2-2 2 2-4 4"/>',
        scroll: '<path d="M8 3h10a2 2 0 0 1 2 2v12a4 4 0 0 1-4 4H6a2 2 0 0 1-2-2V7a4 4 0 0 1 4-4Z"/><path d="M8 8h7M8 12h7M8 16h4"/>',
        seal: '<circle cx="12" cy="10" r="6"/><circle cx="12" cy="10" r="2.5"/><path d="m9 15-1.5 6L12 18.5 16.5 21 15 15"/>',
        town: '<path d="m3 12 9-7 9 7"/><path d="M6 10v10h12V10"/><path d="M10 20v-5h4v5"/>',
        vassal: '<path d="M12 4 5 7v5c0 4 2.8 7 7 8 4.2-1 7-4 7-8V7l-7-3Z"/><path d="M9 13h6l.8-3.5L13.5 11 12 8.5 10.5 11 8.2 9.5 9 13Z"/>',
        infantry: '<path d="M12 3v18M9 6l3-3 3 3M8 10h8v4a4 4 0 0 1-8 0v-4Z"/>',
        cavalry: '<path d="M6 20v-7l3-5 4-3 3 1-1 3 3 2-1 2-3-1-1 3 3 5H6Z"/><circle cx="14" cy="7.5" r=".7"/>',
        artillery: '<path d="m4 14 14-5 1.5 3.5L5.5 17.5 4 14Z"/><circle cx="10" cy="17" r="3.5"/><path d="M10 13.5v7M6.5 17h7"/>',
        dice: '<rect x="4" y="4" width="16" height="16" rx="3"/><circle cx="9" cy="9" r="1"/><circle cx="15" cy="9" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="9" cy="15" r="1"/><circle cx="15" cy="15" r="1"/>',
        mitre: '<path d="M12 3C7.5 7 6 11 6 15l6 2 6-2c0-4-1.5-8-6-12Z"/><path d="M6 15v3h12v-3M12 7v6M9.5 10h5"/>',
        anchor: '<circle cx="12" cy="5" r="2"/><path d="M12 7v14M7 10h10M5 14a7 7 0 0 0 14 0"/>',
        colonist: '<circle cx="12" cy="12" r="9"/><path d="M12 3v18M3 12h18"/><path d="m12 7 3 5-3 5-3-5 3-5Z"/>',
        loan: '<circle cx="12" cy="12" r="9"/><path d="m9 15 6-6"/><circle cx="9.5" cy="9.5" r="1"/><circle cx="14.5" cy="14.5" r="1"/>',
        tradePower: '<path d="M3 17h18M5 17V9l7-5 7 5v8M9 17v-5h6v5"/>',
        eagle: '<path d="M12 4c-1.5 0-2.5 1-2.5 2.5L4 5l1.5 5L3 11.5 7.5 14 6 20l6-3 6 3-1.5-6 4.5-2.5L18.5 10 20 5l-5.5 1.5C14.5 5 13.5 4 12 4Z"/>',
        elector: '<path d="M4 17h16v3H4v-3Z"/><path d="M6 17c0-5 2.5-9 6-10 3.5 1 6 5 6 10"/><path d="M12 4v3M10.5 5.5h3"/>',
        notHre: '<path d="M12 3 4 6v6c0 5 3.4 8.5 8 10 4.6-1.5 8-5 8-10V6l-8-3Z"/><path d="m5 19 14-14"/>',
        rebel: '<path d="M5 22V3m0 0h14v11H5"/><path d="M5 14 19 3"/>',
        torch: '<path d="M12 2c2 2.2 3 4 3 6a3 3 0 0 1-6 0c0-2 1-3.8 3-6Z"/><path d="M9 11h6l-1.5 10h-3L9 11Z"/>',
        skull: '<path d="M12 3a7 7 0 0 0-7 7c0 2.5 1.3 4.6 3 5.8V19h8v-3.2c1.7-1.2 3-3.3 3-5.8a7 7 0 0 0-7-7Z"/><circle cx="9.5" cy="10.5" r="1.2"/><circle cx="14.5" cy="10.5" r="1.2"/><path d="M10 19v-2m4 2v-2"/>',
        dagger: '<path d="m19 3-9 9m0 0-3-3m3 3 3 3m-3-3-5 5 2 2 5-5"/>',
        bolt: '<polygon points="13 2 4 14 11 14 10 22 20 10 13 10 13 2"/>',
        cross: '<path d="M12 3v18M7 9h10"/>',
        target: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r="1"/>',
        tower: '<path d="M6 21V6h3v3h2V6h2v3h2V6h3v15H6Z"/><path d="M10 21v-5a2 2 0 0 1 4 0v5"/>',
        minor: '<polygon points="12 3 20 7.5 20 16.5 12 21 4 16.5 4 7.5 12 3"/>',
        bot: '<rect x="5" y="7" width="14" height="12" rx="2"/><path d="M12 3v4"/><circle cx="9.5" cy="12.5" r="1"/><circle cx="14.5" cy="12.5" r="1"/><path d="M9 16h6"/>',
        action: '<polygon points="12 3 21 12 12 21 3 12 12 3"/>',
    },
    icon(name, cls = '') {
        return `<svg class="eu-icon ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${this.paths[name] || this.paths.flag}</svg>`;
    },
    esc(value) { return String(value == null ? '' : value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]); },
    realm(id) {
        if (!id) return this._isRu() ? 'Независимая' : 'Independent';
        if (this._isRu()) {
            const r = this.realms[id];
            if (r) return r[0];
            const ru = this._ru();
            if (ru && ru.realms) {
                const hit = this._ciLookup('realms', ru.realms, id)
                    || this._ciLookup('realms', ru.realms, String(id).replace(/-/g, ' '));
                if (hit) return hit;
            }
        }
        const original = typeof EU_DATA !== 'undefined' && EU_DATA.realms && EU_DATA.realms.realms
            && EU_DATA.realms.realms.find(item => item.id === id);
        if (original) return String(original.name).replace(/\*/g, '');
        return String(id).replace(/\*/g, '');
    },
    color(id) {
        const r = this.realms[id];
        if (r) return r[1];
        let n = 0; for (const ch of id || '') n = ((n * 31) + ch.charCodeAt(0)) >>> 0;
        return ['#9a9e88', '#a5a68d', '#9eaa99', '#b1a08c', '#a4988e', '#97a1a0', '#aaa38d'][n % 7];
    },
    owner(row) { return row && (row.owner === 'npr' ? row.npr : row.owner) || null; },
    title(text) {
        if (!text) return '';
        if (!this._isRu()) return String(text);
        const ru = this._ru();
        return (ru && ru.titles && ru.titles[text]) || this.titles[text] || String(text);
    },
    city(name) {
        if (!name) return '';
        if (!this._isRu()) return String(name);
        const ru = this._ru();
        return (ru && ru.cities && this._ciLookup('cities', ru.cities, name)) || this.cities[name] || String(name);
    },
    area(name) {
        if (!name) return '';
        if (!this._isRu()) return String(name);
        const ru = this._ru();
        return (ru && ru.areas && this._ciLookup('areas', ru.areas, name)) || String(name);
    },
    sea(name) {
        if (!name) return '';
        const s = String(name);
        if (/^port:/i.test(s)) return this.city(s.slice(5)) + (this._isRu() ? ' (порт)' : ' (port)');
        const slug = s.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
        if (typeof EUI18n !== 'undefined' && EUI18n && typeof EUI18n.t === 'function') {
            const tr = EUI18n.t('map.sea.' + slug);
            if (tr && tr !== 'map.sea.' + slug) return tr;
        }
        return s;
    },
    good(name) {
        if (!name) return '';
        if (!this._isRu()) return String(name);
        const ru = this._ru();
        return (ru && ru.goods && this._ciLookup('goods', ru.goods, name)) || String(name);
    },
    tradeNode(idOrName) {
        if (!idOrName) return '';
        const ru = this._ru();
        if (this._isRu() && ru && ru.tradeNodes) {
            const hit = this._ciLookup('tradeNodes', ru.tradeNodes, idOrName);
            if (hit) return hit;
        }
        return String(idOrName);
    },
    tradeRequirement(text) {
        if (!text) return '';
        if (!this._isRu()) return String(text);
        const ru = this._ru();
        return (ru && ru.tradeRequirements && ru.tradeRequirements[text]) || String(text);
    },
    scenario(id, fallback) {
        if (!id) return fallback || '';
        if (this._isRu()) {
            const ru = this._ru();
            if (ru && ru.scenarios && ru.scenarios[id]) return ru.scenarios[id];
        }
        return fallback || id;
    },
    cardType(type) {
        if (!type) return '';
        if (!this._isRu()) return String(type);
        const ru = this._ru();
        return (ru && ru.cardTypes && ru.cardTypes[type]) || String(type);
    },
    cardText(card) {
        if (!card) return '';
        if (this._isRu() && card.title) {
            const ru = this._ru();
            if (ru && ru.cards && ru.cards[card.title]) return ru.cards[card.title];
        }
        return card.text || '';
    },
    idea(item) {
        if (!item) return { title: '', text: '' };
        if (!this._isRu()) return { title: item.title || item.id || '', text: item.text || '' };
        const ru = this._ru();
        return {
            title: this.title(item.title || item.id || ''),
            text: (ru && ru.ideas && ru.ideas[item.id]) || item.text || '',
        };
    },
    milestone(item) {
        if (!item) return { title: '', req: '', rew: '' };
        const rawReq = item.requirement || item.req || '';
        const rawRew = (item.reward && item.reward.text) || item.rew || '';
        if (!this._isRu()) return { title: item.title || item.id || '', req: rawReq, rew: rawRew };
        const ru = this._ru();
        const entry = ru && ru.milestones && ru.milestones[item.id];
        return {
            title: this.title(item.title || item.id || ''),
            req: (entry && entry[0]) || rawReq,
            rew: (entry && entry[1]) || rawRew,
        };
    },
    mission(m) {
        if (!m) return { title: '', req: '', rew: '' };
        const rawReq = m.requirement || m.req || '';
        const rawRew = (m.reward && m.reward.text) || m.rew || '';
        if (!this._isRu()) return { title: m.title || m.id || '', req: rawReq, rew: rawRew };
        const content = this._content();
        const entry = content && content.missions && content.missions[m.id];
        return {
            title: this.title(m.title || m.id || ''),
            req: (entry && entry[0]) ? entry[0] : rawReq,
            rew: (entry && entry[1]) ? entry[1] : rawRew,
        };
    },
    eventText(card) {
        if (!card) return '';
        if (this._isRu() && card.id) {
            const content = this._content();
            const entry = content && content.events && content.events[card.id + ':_'];
            if (entry && entry[1]) return entry[1];
        }
        return card.text || '';
    },
    eventOption(cardId, opt) {
        if (!opt) return { title: '', text: '' };
        const rawTitle = String(opt.title || '');
        const cleanTitle = rawTitle.replace(/^\[корона\]\s*/i, '');
        if (!this._isRu()) return { title: cleanTitle, text: opt.text || '' };
        const content = this._content();
        const ev = content && content.events;
        const choice = opt.choice || opt.key || '';
        const entry = ev && (ev[cardId + ':' + rawTitle] || ev[cardId + ':' + cleanTitle] || ev[cardId + ':' + choice]);
        return {
            title: (entry && entry[0]) || this.title(cleanTitle) || cleanTitle,
            text: (entry && entry[1]) || opt.text || '',
        };
    },
    powerStruggle(item) {
        if (!item) return { title: '', bg: '', criteria: [] };
        if (!this._isRu()) return { title: item.title || item.id || '', bg: item.battlegroundRaw || '', criteria: item.criteria || [] };
        const ru = this._ru();
        const entry = ru && ru.powerStruggles && ru.powerStruggles[item.id];
        return {
            title: this.title(item.title || item.id || ''),
            bg: (entry && entry.bg) || item.battlegroundRaw || '',
            criteria: (entry && entry.criteria) || item.criteria || [],
        };
    },
    /** Translate an unknown canonical board identifier (city, area, realm, sea, trade node, good, title). */
    entity(value) {
        if (value == null) return '';
        const s = String(value);
        if (!s || !this._isRu()) return s;
        if (/^port:/i.test(s)) return this.sea(s);
        const ru = this._ru();
        if (Object.hasOwn(this.realms, s)) return this.realms[s][0];
        if (ru) {
            const r = this._ciLookup('realms', ru.realms, s); if (r) return r;
            const c = this._ciLookup('cities', ru.cities, s); if (c) return c;
            const a = this._ciLookup('areas', ru.areas, s); if (a) return a;
            const n = this._ciLookup('tradeNodes', ru.tradeNodes, s); if (n) return n;
            const g = this._ciLookup('goods', ru.goods, s); if (g) return g;
            if (ru.titles && ru.titles[s]) return ru.titles[s];
            if (ru.cardTypes && ru.cardTypes[s]) return ru.cardTypes[s];
        }
        if (this.cities[s]) return this.cities[s];
        if (this.titles[s]) return this.titles[s];
        const sea = this.sea(s);
        if (sea !== s) return sea;
        const unitMap = {
            infantry: 'Пехота', cavalry: 'Кавалерия', artillery: 'Артиллерия',
            lightShip: 'Лёгкий корабль', galley: 'Галера', heavyShip: 'Тяжёлый корабль',
            rebel: 'Мятежники', rebels: 'Мятежники', npr: 'Малая держава',
            catholic: 'Католичество', protestant: 'Протестантизм', orthodox: 'Православие',
            muslim: 'Ислам', 'counter-reformed': 'Контрреформация',
            draw: 'Добор', action: 'Действия', peace: 'Мир', income: 'Доход', cleanup: 'Конец раунда',
            adm: 'Управление', dip: 'Дипломатия', mil: 'Военное дело',
        };
        if (Object.hasOwn(unitMap, s)) return unitMap[s];
        if (Object.hasOwn(unitMap, s.toLowerCase())) return unitMap[s.toLowerCase()];
        return s;
    },
    /** Convert compact English rule tokens inside dynamic server decision labels into [Token] placeholders or Russian. */
    translateRulesText(text) {
        if (!text) return '';
        let s = String(text);
        if (!this._isRu()) return s;
        // Skip replacements inside existing [Tokens].
        const parts = s.split(/(\[[^\]]+\])/);
        for (let i = 0; i < parts.length; i += 2) {
            let p = parts[i];
            p = p.replace(/\bForge Alliance\b/gi, 'Заключить союз')
                .replace(/\bNPR\s*\/\s*Rebels\b/gi, 'Малые державы / мятежники')
                .replace(/\bWhite Peace\b/gi, 'Белый мир')
                .replace(/\bAdministrative Power\b/gi, '[Administrative Power]')
                .replace(/\bDiplomatic Power\b/gi, '[Diplomatic Power]')
                .replace(/\bMilitary Power\b/gi, '[Military Power]')
                .replace(/\bMonarch Power\b/gi, '[Monarch Power]')
                .replace(/\bRoyal Marriages?\b/gi, '[Royal Marriage]')
                .replace(/\bCore-?токен(?:а|ов|ы)?\b/gi, 'жетон [Core]')
                .replace(/\bClaims?\b/g, '[Claim]')
                .replace(/\bCore\b/g, '[Core]')
                .replace(/\bUnrest\b/g, '[Unrest]')
                .replace(/\bInfluence\b/g, '[Influence]')
                .replace(/\bPrestige\b/g, '[Prestige]')
                .replace(/\bStability\b/g, '[Stability]')
                .replace(/\bManpower\b/g, '[Manpower]')
                .replace(/\bDucats?\b/g, '[Ducats]')
                .replace(/\bVassals?\b/g, '[Vassal]')
                .replace(/\bTax\b/g, 'Налог')
                .replace(/\bSupply\b/g, 'запаса')
                .replace(/\bNPR\b/g, 'малая держава')
                .replace(/\bDNPR\b/g, 'ДМД')
                .replace(/\bPR\b/g, 'держава')
                .replace(/\bADM\b/g, '[Administrative Power]')
                .replace(/\bDIP\b/g, '[Diplomatic Power]')
                .replace(/\bMIL\b/g, '[Military Power]');
            parts[i] = p;
        }
        return parts.join('');
    },
    /** Map [Token] names to [glyph, toneClass, ruLabel, enLabel, badge?]. */
    _tokenSpec(raw) {
        const key = String(raw || '').trim();
        const low = key.toLowerCase();
        const table = {
            'administrative power': ['crown', 'adm', 'Административная власть', 'Administrative Power'],
            'diplomatic power': ['quill', 'dip', 'Дипломатическая власть', 'Diplomatic Power'],
            'military power': ['swords', 'mil', 'Военная власть', 'Military Power'],
            'monarch power': ['star', 'gold', 'Власть монарха (любая)', 'Monarch Power'],
            'bot power': ['bot', 'muted', 'Сила бота', 'Bot Power'],
            'ducat': ['coin', 'ducat', 'Дукат', 'Ducat'],
            'ducats': ['coin', 'ducat', 'Дукаты', 'Ducats'],
            'prestige': ['laurel', 'prestige', 'Престиж', 'Prestige'],
            '1 prestige': ['laurel', 'prestige', '1 престижа', '1 Prestige', '1'],
            '2 prestige': ['laurel', 'prestige', '2 престижа', '2 Prestige', '2'],
            '3 prestige': ['laurel', 'prestige', '3 престижа', '3 Prestige', '3'],
            '5 prestige': ['laurel', 'prestige', '5 престижа', '5 Prestige', '5'],
            'stability': ['balance', 'stab', 'Стабильность', 'Stability'],
            'manpower': ['reserve', 'mil', 'Рекрутский резерв', 'Manpower'],
            'unrest': ['flame', 'unrest', 'Беспорядки', 'Unrest'],
            'town': ['town', 'town', 'Город', 'Town'],
            'towns': ['town', 'town', 'Города', 'Towns'],
            'vassal': ['vassal', 'vassal', 'Вассал', 'Vassal'],
            'vassals': ['vassal', 'vassal', 'Вассалы', 'Vassals'],
            'vassal token': ['vassal', 'vassal', 'Жетон вассала', 'Vassal token'],
            'vassal tokens': ['vassal', 'vassal', 'Жетоны вассалов', 'Vassal tokens'],
            'influence': ['cube', 'dip', 'Влияние', 'Influence'],
            'cube': ['cube', 'dip', 'Кубик', 'Cube'],
            'claim': ['scroll', 'claim', 'Претензия', 'Claim'],
            'claims': ['scroll', 'claim', 'Претензии', 'Claims'],
            'claim token': ['scroll', 'claim', 'Жетон претензии', 'Claim token'],
            'claim tokens': ['scroll', 'claim', 'Жетоны претензий', 'Claim tokens'],
            'core': ['seal', 'core', 'Щитовая область', 'Core'],
            'core token': ['seal', 'core', 'Жетон щитовой области', 'Core token'],
            'core tokens': ['seal', 'core', 'Жетоны щитовых областей', 'Core tokens'],
            'alliance': ['alliance', 'dip', 'Союз', 'Alliance'],
            'alliances': ['alliance', 'dip', 'Союзы', 'Alliances'],
            'allies': ['alliance', 'dip', 'Союзники', 'Allies'],
            'royal marriage': ['ring', 'prestige', 'Династический брак', 'Royal Marriage'],
            'royal marriages': ['ring', 'prestige', 'Династические браки', 'Royal Marriages'],
            'royal marriage token': ['ring', 'prestige', 'Жетон брака', 'Royal Marriage token'],
            'royal marriage tokens': ['ring', 'prestige', 'Жетоны брака', 'Royal Marriage tokens'],
            'disputed succession': ['brokenRing', 'unrest', 'Спорное наследование', 'Disputed Succession'],
            'infantry': ['infantry', 'mil', 'Пехота', 'Infantry'],
            'double infantry': ['infantry', 'mil', 'Двойная пехота', 'Double Infantry', '×2'],
            'cavalry': ['cavalry', 'mil', 'Кавалерия', 'Cavalry'],
            'artillery': ['artillery', 'mil', 'Артиллерия', 'Artillery'],
            'artillery hit': ['artillery', 'unrest', 'Попадание артиллерии', 'Artillery hit', '!'],
            '2 artillery dice': ['dice', 'mil', '2 кубика артиллерии', '2 Artillery Dice', '2'],
            '2 infantry dice, 1 cavalry die': ['dice', 'mil', '2 кубика пехоты и 1 кавалерии', '2 Infantry Dice, 1 Cavalry Die', '2+1'],
            '3 battle dice of your choice': ['dice', 'gold', '3 боевых кубика на выбор', '3 Battle Dice of your choice', '3'],
            'cardinal': ['mitre', 'faith', 'Кардинал', 'Cardinal'],
            'cardinals': ['mitre', 'faith', 'Кардиналы', 'Cardinals'],
            'colonist': ['colonist', 'adm', 'Колонист', 'Colonist'],
            'colonists': ['colonist', 'adm', 'Колонисты', 'Colonists'],
            'interest': ['loan', 'unrest', 'Заём (процент)', 'Interest'],
            'interest token': ['loan', 'unrest', 'Жетон займа', 'Interest token'],
            'interest tokens': ['loan', 'unrest', 'Жетоны займов', 'Interest tokens'],
            'trade node': ['globe', 'dip', 'Торговый узел', 'Trade Node'],
            'trade power': ['tradePower', 'ducat', 'Торговая мощь', 'Trade Power'],
            'imperial authority': ['eagle', 'gold', 'Имперский авторитет', 'Imperial Authority'],
            'battleground': ['target', 'unrest', 'Поле борьбы', 'Battleground'],
            'fortresses': ['tower', 'town', 'Крепости', 'Fortresses'],
            'blockade token': ['anchor', 'dip', 'Жетон блокады', 'Blockade token'],
            'dnpr token': ['minor', 'vassal', 'Жетон динамической малой державы', 'DNPR token'],
            'dnpr tokens': ['minor', 'vassal', 'Жетоны динамических малых держав', 'DNPR tokens'],
            'elector token': ['elector', 'gold', 'Жетон курфюрста', 'Elector token'],
            'not hre': ['notHre', 'muted', 'Вне СРИ', 'Not HRE'],
            'not hre token': ['notHre', 'muted', 'Жетон «Вне СРИ»', 'Not HRE token'],
            'not hre tokens': ['notHre', 'muted', 'Жетоны «Вне СРИ»', 'Not HRE tokens'],
            'revolutionary token': ['torch', 'unrest', 'Жетон революции', 'Revolutionary token'],
            'revolutionary tokens': ['torch', 'unrest', 'Жетоны революции', 'Revolutionary tokens'],
            'ill health': ['skull', 'muted', 'Болезнь / упадок', 'Ill Health'],
            'ill health token': ['skull', 'muted', 'Жетон болезни', 'Ill Health token'],
            'rebel town': ['castle', 'unrest', 'Город мятежников', 'Rebel Town'],
            'rebel towns': ['castle', 'unrest', 'Города мятежников', 'Rebel Towns'],
            'rebel unit': ['rebel', 'unrest', 'Отряд мятежников', 'Rebel Unit'],
            'rebel units': ['rebel', 'unrest', 'Отряды мятежников', 'Rebel Units'],
            'battle action': ['swords', 'mil', 'Боевое действие', 'Battle Action'],
            'covert action': ['dagger', 'prestige', 'Тайное действие', 'Covert Action'],
            'reaction': ['bolt', 'gold', 'Реакция', 'Reaction'],
            'action': ['action', 'gold', 'Действие', 'Action'],
            'action card': ['cards', 'gold', 'Карта действий', 'Action Card'],
            'covert action; reaction': ['dagger', 'prestige', 'Тайное действие · Реакция', 'Covert Action; Reaction'],
            'protestant/counter-reformed token': ['cross', 'faith', 'Жетон протестантизма / контрреформации', 'Protestant/Counter-Reformed token'],
            'skull': ['skull', 'muted', 'Потеря / череп', 'Skull'],
            'корона': ['crown', 'gold', 'Особый выбор правителя', 'Ruler choice'],
            'пиктограмма «куб со звездой»': ['cube', 'gold', 'Влияние / особый кубик', 'Star cube'],
            'пиктограмма «скрещённые молотки/топоры»': ['swords', 'mil', 'Военный / рабочий символ', 'Crossed tools'],
            'пиктограмма «три короны»': ['crown', 'gold', 'Три короны (власть)', 'Three crowns'],
        };
        return Object.hasOwn(table, low) ? table[low] : null;
    },
    _glossary() {
        if (typeof EUGlossary !== 'undefined') return EUGlossary;
        if (this._glossaryCache !== undefined) return this._glossaryCache;
        try {
            if (typeof module !== 'undefined' && /** @type {any} */ (module).require) {
                return (this._glossaryCache = /** @type {any} */ (module).require('./EUGlossary.js'));
            }
        } catch (_) { /* browser test sandbox without EUGlossary */ }
        return (this._glossaryCache = null);
    },
    /** Compact '?' button that opens the mechanic cheat-sheet for termId on click. */
    helpBtn(termId, cls = '') {
        if (!termId) return '';
        const G = this._glossary();
        const entry = G && G.get ? G.get(termId) : null;
        if (!entry) return '';
        const idx = this._isRu() ? 0 : 1;
        const prefix = this._isRu() ? 'Справка: ' : 'Help: ';
        const aria = prefix + (entry.title[idx] || entry.title[0]);
        return `<button type="button" class="eu-help-q${cls ? ' ' + cls : ''}" data-help-term="${this.esc(termId)}" aria-label="${this.esc(aria)}" title="${this.esc(aria)}">?</button>`;
    },
    tokenHtml(raw) {
        const spec = this._tokenSpec(raw);
        const G = this._glossary();
        const term = G && G.termForToken ? G.termForToken(raw) : null;
        const termAttr = term ? ` data-term="${this.esc(term)}" tabindex="0"` : '';
        if (!spec) return `<span class="eu-tok eu-tok-muted${term ? ' has-term' : ''}"${termAttr}${term ? '' : ` title="${this.esc(raw)}"`} aria-label="${this.esc(raw)}">${this.esc(raw)}</span>`;
        const [glyph, tone, ru, en, badge] = spec;
        const label = this._isRu() ? ru : en;
        return `<span class="eu-tok eu-tok-${tone}${term ? ' has-term' : ''}"${termAttr}${term ? '' : ` title="${this.esc(label)}"`} aria-label="${this.esc(label)}">${this.icon(glyph)}${badge ? `<i>${this.esc(badge)}</i>` : ''}</span>`;
    },
    mpChip(kind, amount, cls = '') {
        const map = {
            adm: ['crown', 'adm', 'Административная власть', 'ADM', 'adm'],
            dip: ['quill', 'dip', 'Дипломатическая власть', 'DIP', 'dip'],
            mil: ['swords', 'mil', 'Военная власть', 'MIL', 'mil'],
            ducat: ['coin', 'ducat', 'Дукаты', 'Ducats', 'ducats'],
            ducats: ['coin', 'ducat', 'Дукаты', 'Ducats', 'ducats'],
            prestige: ['laurel', 'prestige', 'Престиж', 'Prestige', 'prestige'],
            stability: ['balance', 'stab', 'Стабильность', 'Stability', 'stability'],
            manpower: ['reserve', 'mil', 'Рекрутский резерв', 'Manpower', 'manpower'],
            mp: ['star', 'gold', 'Власть монарха', 'Monarch Power', 'monarchPower'],
        };
        const spec = map[String(kind || '').toLowerCase()];
        if (!spec) return this.esc(amount == null ? kind : `${amount} ${kind}`);
        const [glyph, tone, ru, en, term] = spec;
        const tip = this._isRu() ? ru : en;
        const val = amount === '' || amount == null ? '' : `<b>${this.esc(amount)}</b>`;
        const G = this._glossary();
        const hasTerm = !!(G && G.get && G.get(term));
        return `<span class="eu-tok eu-tok-${tone} eu-tok-chip${hasTerm ? ' has-term' : ''}${cls ? ' ' + cls : ''}"${hasTerm ? ` data-term="${this.esc(term)}"` : ` title="${this.esc(tip)}"`} aria-label="${this.esc(amount == null ? tip : `${amount} ${tip}`)}">${val}${this.icon(glyph)}</span>`;
    },
    /** Render a cost object ({ adm, dip, mil, ducats }) or compact cost string ("1 ADM + 2 д.") as inline icon chips. */
    costHtml(spec) {
        if (spec == null || spec === '') return '';
        if (typeof spec === 'object') {
            const parts = [];
            for (const k of ['adm', 'dip', 'mil', 'mp', 'ducats', 'prestige', 'stability', 'manpower']) {
                if (spec[k]) parts.push(this.mpChip(k, spec[k]));
            }
            return parts.length ? `<span class="eu-cost">${parts.join('')}</span>` : '';
        }
        const kindMap = {
            ADM: 'adm', DIP: 'dip', MIL: 'mil', D: 'dip', M: 'mil', A: 'adm', MP: 'mp',
            'УПР': 'adm', 'ДИП': 'dip', 'ВОЕН': 'mil',
        };
        const rx = /([+\-−]?\d+)\s*(?:(ADM|DIP|MIL|MP)\b|(УПР|ДИП|ВОЕН)(?=\s|$|[,.;:·/)+])|([ADM])(?=\s*\/|\b)|(дукатов|дуката|дукат|дук\.?|д\.|[Dd]ucats?)(?=\s|$|[,.;:·/)+]))|\b(ADM|DIP|MIL)\b|(дукатов|дук\.)(?=\s|$|[,.;:·/)+])/g;
        const s = this.esc(String(spec)).replace(rx, (m, n, mpLong, mpRu, mpShort, duc, bareMp, bareDuc) => {
            if (mpLong) return this.mpChip(kindMap[mpLong], n);
            if (mpRu) return this.mpChip(kindMap[mpRu], n);
            if (mpShort) return this.mpChip(kindMap[mpShort], n);
            if (duc) return this.mpChip('ducats', n);
            if (bareMp) return this.mpChip(kindMap[bareMp], '');
            if (bareDuc) return this.mpChip('ducats', '');
            return m;
        });
        return `<span class="eu-cost">${s}</span>`;
    },
    /** Escape and render rules text with bold/italic/underline, [Token] SVG icons, and interactive glossary/map links. */
    rich(text, opts = {}) {
        const raw = (Array.isArray(text) ? text.join('\n') : String(text || '')).replace(/⚑\s*/g, '');
        let s = this.esc(raw);
        s = s.replace(/&lt;u&gt;([\s\S]*?)&lt;\/u&gt;/gi, '<u>$1</u>');
        s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
        s = s.replace(/\*([^*\n]+)\*/g, '<em>$1</em>');
        s = s.replace(/\[([^\]]+)\]/g, (_, tok) => this.tokenHtml(tok.replace(/&#39;/g, "'").replace(/&quot;/g, '"')));
        if (!opts || opts.annotate !== false) {
            const G = this._glossary();
            if (G && G.annotateHtml) {
                s = G.annotateHtml(s, {
                    lang: this._isRu() ? 'ru' : 'en',
                    excludeTerm: opts && opts.excludeTerm,
                    map: opts && opts.map,
                    terms: opts && opts.terms,
                });
            }
        }
        return s;
    },
    richText(text, opts) { return this.rich(text, opts); },
    art(card) { return typeof EU_CARD_ART !== 'undefined' && EU_CARD_ART[card.title] || null; },
    plain(text) {
        return (Array.isArray(text) ? text.join('\n') : String(text || ''))
            .replace(/⚑\s*/g, '').replace(/<\/?u>/gi, '').replace(/\*\*|\\\*/g, '').replace(/\*/g, '')
            .replace(/\[([^\]]+)\]/g, (_, tok) => {
                const sp = this._tokenSpec(tok);
                return sp ? (this._isRu() ? sp[2] : sp[3]) : tok;
            });
    },
    shield(id, cls = '') {
        const color = id === 'austria' ? '#a35d56' : this.color(id);
        // Compact, deliberately simplified heraldic devices rather than emoji.
        const lily = '<path d="M20 9c-5 5-4 9-1 12-6-7-12-2-6 3l5 1-2 5h8l-2-5 5-1c6-5 0-10-6-3 3-3 4-7-1-12Z"/>';
        let device = lily;
        if (id === 'england') device = '<path d="m11 10 5 2 9-1 3 2-2 3H14l-3-3Zm0 8 5 2 9-1 3 2-2 3H14l-3-3Zm0 8 5 2 9-1 3 2-2 3H14l-3-3Z"/>';
        else if (id === 'austria') device = '<path fill="#f8f0db" d="M5 16h30v9H5z"/>';
        else if (id === 'ottomans') device = `<path d="M25 11a10 10 0 1 0 0 18 9 9 0 1 1 0-18Z"/><path d="m28 14 1.4 4.1H34l-3.6 2.7 1.3 4.2-3.7-2.6-3.6 2.6 1.3-4.2-3.6-2.7h4.4Z"/>`;
        else if (['castile', 'aragon'].includes(id)) device = '<path d="M11 30V13h4v4h3V10h4v7h3v-4h4v17H11Z"/><path fill="#725335" d="M18 30v-7h4v7Z"/>';
        else if (id !== 'france') device = '<path d="m20 9 3 7 8 1-6 5 2 8-7-4-7 4 2-8-6-5 8-1 3-7Z"/>';
        return `<svg class="realm-shield ${cls}" viewBox="0 0 40 46" aria-hidden="true"><path d="M3 3h34v21c0 10-9 15-17 19C12 39 3 34 3 24V3Z" fill="${color}" stroke="#d5bd84" stroke-width="1.2"/><path d="M6 6h28v18c0 8-7 12-14 16C13 36 6 32 6 24V6Z" fill="none" stroke="#ffffff" stroke-opacity=".16"/><g fill="#e9d4a2">${device}</g></svg>`;
    },
};
if (typeof module !== 'undefined') module.exports = EUPresentation;
