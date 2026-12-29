// Presentation vocabulary shared by the atlas and HUD. No game decisions live here.
const EU_FLAME_PATH = 'M12 2c2 3 5 5.5 5 10a5 5 0 0 1-10 0c0-2.5 1.2-4.6 2.6-6.2C9.4 7.8 10.6 9 12 9c-.4-2.5-.6-4.7 0-7Z';
// Raised fist: knuckles, curled thumb and upright wrist.
const EU_FIST_PATH = 'M7 21v-4l-3-4V8a1.6 1.6 0 0 1 3.2 0v2-5a1.6 1.6 0 0 1 3.2 0v4-5.5a1.6 1.6 0 0 1 3.2 0V9 4.6a1.6 1.6 0 0 1 3.2 0V10 6.4a1.6 1.6 0 0 1 3.2 0V13l-3 4v4ZM19 10h-6a2 2 0 0 0 0 4h2';
/** @satisfies {Record<string, any>} */
const EUPresentation = {
    flamePath: EU_FLAME_PATH,
    fistPath: EU_FIST_PATH,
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
        persia: ['Персия', '#4e8c74', 'Кара-Коюнлу / Сефевиды', 'Тебриз'],
        'great-horde': ['Большая Орда', '#b09a68', 'Борджигины', 'Сарай'],
        florence: ['Флоренция', '#b9695e', 'Медичи', 'Флоренция'],
        bavaria: ['Бавария', '#6c92b0', 'Виттельсбахи', 'Мюнхен'],
        saxony: ['Саксония', '#8e7c9b', 'Веттины', 'Дрезден'],
        inca: ['Инки', '#c5a059', 'Тауантинсуйу', 'Куско'],
    },
    // Display modes. "terrain" (Рельеф) was removed: relief lives in the shading of
    // the ground, not in a mode of its own. "trade" paints every trade node of the
    // deck — land and sea — and the Sea Zones where ships can guard sea trade.
    mapLayers: { political: 'Державы', religion: 'Религия', hre: 'СРИ', trade: 'Торговля' },
    religions: {
        catholic: { label: 'Католичество', color: '#d8c687' },
        orthodox: { label: 'Православие', color: '#a39ac6' },
        muslim: { label: 'Ислам', color: '#75aa91' },
        sunni: { label: 'Суннизм', color: '#6ea88a' },
        shia: { label: 'Шиизм', color: '#5b8e6b' },
        inti: { label: 'Инти', color: '#d4ae5e' },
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
        goldBar: '<path d="M6 8h12l3 10H3L6 8ZM6 8l2-3h8l2 3M3 18h18"/>',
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
        // The influence token lies tilted: elliptical face, metal rim beneath,
        // the printed emblem squashed onto the face (user sketch).
        influenceToken: '<path d="M3.7 9.9v3a8.3 4.5 0 0 0 16.6 0v-3"/><ellipse cx="12" cy="9.9" rx="8.3" ry="4.5"/><ellipse cx="12" cy="9.9" rx="5.8" ry="3.1"/><path d="M9.4 7.9h5.2v2.3c0 1.4-1.1 2.3-2.6 3-1.5-.7-2.6-1.6-2.6-3z"/>',
        cube: '<path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Z"/><path d="m12 12 8-4.5M12 12v9M12 12 4 7.5"/>',
        fist: `<path d="${EU_FIST_PATH}"/>`,
        flame: `<path d="${EU_FLAME_PATH}"/>`,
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
        dieFrame: '<rect x="3" y="3" width="18" height="18" rx="4" fill="currentColor" stroke="#2a1c08" stroke-width="1.2"/>',
        dice: '<rect x="4" y="4" width="16" height="16" rx="3"/><circle cx="9" cy="9" r="1"/><circle cx="15" cy="9" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="9" cy="15" r="1"/><circle cx="15" cy="15" r="1"/>',
        mitre: '<path d="M12 3C7.5 7 6 11 6 15l6 2 6-2c0-4-1.5-8-6-12Z"/><path d="M6 15v3h12v-3M12 7v6M9.5 10h5"/>',
        anchor: '<circle cx="12" cy="5" r="2"/><path d="M12 7v14M7 10h10M5 14a7 7 0 0 0 14 0"/>',
        galley: '<path d="M3 15h18l-3 4H6l-3-4ZM5 15l1-3h12l1 3M8 12V9m4 3V8m4 4V9M3 11l2 1M21 11l-2 1"/>',
        heavyShip: '<path d="M3 16h18l-2 4H5l-2-4ZM12 3v13M8 6 5 14h7V6Zm5 0v8h7l-7-8ZM6 12h12"/>',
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
    // §3 Age III identities — mirror of EURulesData.SETUP.RENAME_1618 (the
    // browser never loads EURulesData): from the third Age on, these Realms
    // read with their 1618 name and the printed 1618 arms (`shield` spec key).
    RENAME_1618: {
        castile: { en: 'Spain I (Castile)', ru: 'Испания I (Кастилия)', shield: 'spain' },
        aragon: { en: 'Spain II (Aragon)', ru: 'Испания II (Арагон)', shield: 'spain-ii' },
        ottomans: { en: 'Ottomans I (Rumelia)', ru: 'Османы I (Румелия)', shield: 'ottomans-i' },
        mamluks: { en: 'Ottomans II (Egypt)', ru: 'Османы II (Египет)', shield: 'ottomans-ii' },
        brandenburg: { en: 'Brandenburg-Prussia', ru: 'Бранденбург-Пруссия', shield: 'prussia' },
        poland: { en: 'Polish-Lithuanian Commonwealth', ru: 'Речь Посполитая', shield: 'polish-lithuania' },
        muscovy: { en: 'Russia', ru: 'Россия', shield: 'russia' },
    },
    realm(id) {
        if (!id) return this._isRu() ? 'Независимая' : 'Independent';
        const minor = { 'dnpr-peru': ['Вице-королевство Перу', 'Viceroyalty of Peru'],
            'dnpr-new-spain': ['Вице-королевство Новая Испания', 'Viceroyalty of New Spain'],
            'dnpr-qing': ['Цин', 'Qing'], 'dnpr-dzungar': ['Джунгария', 'Dzungar'],
            'dnpr-united-states': ['Соединённые Штаты Америки', 'United States of America'],
            'dnpr-two-sicilies': ['Королевство Обеих Сицилий', 'Two Sicilies'] }[id];
        if (minor) return minor[this._isRu() ? 0 : 1];
        if (typeof id === 'string' && id.startsWith('dnpr-')) {
            // A newly independent town may have no Realm-aid entry. Do not expose
            // internal IDs (or mistake an unassigned colour for a named realm).
            const base = id.slice(5);
            if (/^(pink|blue|green|orange|red|yellow|violet)$/.test(base)) return this._isRu() ? 'Новая малая держава' : 'New minor realm';
            const name = this.realm(base);
            return name !== base ? name : this.entity(base.replace(/-/g, ' '));
        }
        const rn1618 = this._side1618 && this.RENAME_1618?.[id];
        if (rn1618) return this._isRu() ? rn1618.ru : rn1618.en;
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
    _hash(str) {
        let h = 2166136261;
        const s = String(str || '');
        for (let i = 0; i < s.length; i++) {
            h ^= s.charCodeAt(i);
            h = Math.imul(h, 16777619) >>> 0;
        }
        return h >>> 0;
    },
    color(id) {
        if (typeof id === 'string' && id.startsWith('dnpr-')) id = id.slice(5);
        const r = this.realms[id];
        if (r) return r[1];
        if (!id) return '#9c9e8a';
        const palette = [
            '#8d9d7a', '#b59272', '#7d98a3', '#a8838a', '#9ea16f', '#7f9e8f',
            '#b08568', '#8988a8', '#a89c78', '#78968a', '#9e7d74', '#8697b0',
            '#a39468', '#7d8f72', '#b28e96', '#6f8e99', '#9b8d7e', '#8f7d99',
            '#a8a382', '#7b997d', '#ad887c', '#748aa3', '#99926c', '#8a9e99',
        ];
        return palette[this._hash(id) % palette.length];
    },
    // Political identity for inspectors; owner() remains the holder for orders and sieges.
    provinceRealm(row) { return row?.vassal ? row.vassalRealm : this.owner(row); },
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
        // A Battle or a Fleet stands in a Sea Zone: the same field holds its name.
        return (ru && ru.areas && this._ciLookup('areas', ru.areas, name)) || this.sea(name);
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
    /** Inline glyph of a printed Trade Good (grain, silk, ivory...), one per good. */
    goodIcon(name, size = 22, cls = 'good-ico') {
        if (!name || typeof EUIcons === 'undefined' || !EUIcons.svg) return '';
        return EUIcons.svg(EUIcons.goodId(name), size, cls);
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
    scenarioFilters: [
        { id: 'all', label: ['Все', 'All'] },
        { id: 'short', label: ['Быстрые', 'Short'] },
        { id: 'medium', label: ['Средние', 'Medium'] },
        { id: 'long', label: ['Долгие', 'Long'] },
        { id: 'solo', label: ['Соло', 'Solo'] },
        { id: 'explore', label: ['Море и колонии', 'Sea & Colonies'] },
        { id: 'faith', label: ['Религия и СРИ', 'Faith & HRE'] },
        { id: 'diplo', label: ['Дипломатия', 'Diplomacy'] },
        { id: 'war', label: ['Войны', 'Warfare'] },
        { id: 'trade', label: ['Торговля', 'Trade'] },
        { id: 'bot', label: ['С ботом', 'With a Bot'] },
    ],
    // Catalog bounds include printed variants and optional ages. Fixed counts use
    // the scenario’s players (humans, not realms) and rounds from Key Information.
    scenarioMeta: {
        'S1-00': {
            tags: ['short'],
            badge: ['Обучение', 'Tutorial'],
            hook: ['Учебная партия на 2 раунда с облегчёнными правилами', 'A 2-round tutorial game with lightened rules'],
            summary: [
                'Учебный сценарий на 2 раунда для первой партии без сложных систем: отключены СРИ, Курия, идеи, вассалы, колонизация и дальние земли. Игра идёт только в Западной Европе с фиксированными миссиями — удобно спокойно освоить карты, найм, торговлю и базовый бой.',
                'A 2-round introductory game with complex systems turned off: no HRE, Curia, ideas, vassals, colonization, or distant lands. Played strictly in Western Europe with fixed missions so you can focus on cards, recruiting, trade, and basic combat.',
            ],
            diff: ['Без СРИ, Курии, идей и колоний · Фиксированные миссии · 3 державы', 'No HRE, Curia, ideas, or colonies · Fixed missions · 3 realms'],
        },
        'S1-01': {
            playerRange: [3, 5], roundRange: [4, 12],
            tags: ['explore', 'faith'],
            badge: ['Классика', 'Classic'],
            hook: ['Западная Европа: открытия, торговля и Реформация', 'Western Europe: discovery, trade and Reformation'],
            summary: [
                'Сбалансированный сценарий вдвое короче Большой кампании. В игре только Западная и Центральная Европа (без Османов, Польши и Востока), зато работают все ключевые механики: гонка за Новым Светом, СРИ, Курия и бурная Реформация во II эпохе.',
                'A balanced campaign half the length of the Grand Campaign. Only Western and Central Europe are open (no Ottomans, Poland, or the East), yet every core system is active: New World exploration, HRE, Curia, and the Age II Reformation.',
            ],
            diff: ['Эпохи I–II · Восток закрыт · Все базовые механики', 'Ages I–II · East closed · All core mechanics'],
        },
        'S1-02': {
            tags: ['long', 'faith', 'diplo'],
            badge: ['Интриги в СРИ', 'HRE Intrigue'],
            hook: ['Тесная борьба за влияние, торговлю и веру в центре Европы', 'A tight race for influence, trade and faith in Central Europe'],
            summary: [
                'Необычная кампания за средние державы — Папскую область, Нидерланды и Бранденбург — на сжатой карте без Британии, Иберии и Востока. Императором всегда остаётся бот-Австрия (выборы отключены), а Нидерланды при Генеральных штатах не могут объявлять войны и заключать браки — упор на дипломатию, влияние и религию.',
                'An asymmetric campaign for medium powers — Papal States, Netherlands, and Brandenburg — on a tight map without Britain, Iberia, or the East. Bot Austria remains permanent Emperor (no elections), and the Netherlands under the Estates-General cannot declare war or marry — emphasizing diplomacy, influence, and faith.',
            ],
            diff: ['Без выборов Императора · Бот-Австрия · Сжатая карта', 'No Imperial elections · Bot Austria · Compact map'],
        },
        'S1-03': {
            playerRange: [3, 4],
            tags: ['explore'],
            badge: ['Колонизация', 'Colonization'],
            hook: ['Гонка морских держав за далёкими землями и торговлей', 'A race of sea powers for distant lands and trade'],
            summary: [
                'Сценарий про заморские экспедиции, колонии и морскую торговлю со старта в 1492 году (середина I эпохи). Португалия начинает с идеей «Поиск Нового Света», но не может исследовать Америку, пока туда не заявит претензию соперник — главный акцент на пути в Африку и Индию и торговых узлах, а не на сухопутных войнах.',
                'A scenario built around overseas exploration, colonies, and maritime trade starting in 1492 (mid-Age I). Portugal starts with Quest for the New World, yet cannot explore America until a rival places a claim there — putting the spotlight on Africa, India, and trade routes rather than land wars.',
            ],
            diff: ['Старт 1492 · Идея открытий у Португалии · Фокус на море', '1492 start · Portugal starts with exploration · Naval focus'],
        },
        'S1-04': {
            playerRange: [2, 3],
            tags: ['faith', 'war'],
            badge: ['Раскол веры', 'Religious Strife'],
            hook: ['Старт сразу в эпоху Реформации. Главный конфликт — битва за веру.', 'Starts straight in the Reformation. The main conflict is the battle for faith.'],
            summary: [
                'Партия начинается сразу со II эпохи (1511) в разгар Реформации — минуя медленный ранний разгон. Державы стартуют с уже открытыми идеями (включая «Терпимость» и «Пушки») и +2 к стартовой власти, а главный конфликт строится вокруг обращения областей, смены веры и борьбы за авторитет.',
                'Starts directly in Age II (1511) at the height of the Reformation, skipping the slow early buildup. Realms begin with several ideas already unlocked (including Tolerance and Cannons) and +2 starting power, centering on conversion, switching faith, and religious clashes.',
            ],
            diff: ['Эпохи II–III · 5 готовых идей · +2 к власти на старте', 'Ages II–III · 5 starter ideas · +2 starting power'],
        },
        'S1-05': {
            playerRange: [4, 6], roundRange: [6, 8],
            tags: ['short', 'war'],
            badge: ['Блиц-конфликт', 'Mid-Game Blitz'],
            hook: ['Тридцатилетняя война: Европа 1618 года в огне', 'Thirty Years’ War: Europe of 1618 in flames'],
            summary: [
                'Динамичная 6-раундовая партия III эпохи (1618) о Тридцатилетней войне и росте могущества династии Бурбонов во Франции — это не сценарий про болезнь, а напряжённое военное противостояние. Открыто 9 идей, у Испании и Арагона постоянный союз, на старте +3 власти, а на витрине сразу 4 события.',
                'A punchy 6-round Age III scenario (1618) covering the Thirty Years’ War and the rise of France’s Bourbon dynasty — not about a literal plague, but intense warfare. Opens with 9 ideas unlocked, a permanent Spain–Aragon alliance, +3 starting power, and 4 face-up events.',
            ],
            diff: ['Эпоха III (1618) · Союз Испании и Арагона · +3 власти', 'Age III (1618) · Permanent Spain–Aragon alliance · +3 power'],
        },
        'S1-06': {
            tags: ['long', 'solo', 'war'],
            badge: ['Соло-вызов', 'Solo Challenge'],
            hook: ['Поднимите Бранденбург против ботов Австрии и Дании', 'Lead Brandenburg against bot Austria and Denmark'],
            summary: [
                'Одиночная кампания за Бранденбург против обязательных ботов Австрии и Дании на западноевропейской карте. Выборы Императора отключены (трон держит бот), а особое правило даёт мгновенную победу, если сумеете удержать одновременно Копенгаген, Вену и Париж.',
                'A solo campaign as Brandenburg facing mandatory bot rivals Austria and Denmark on the Western European map. Imperial elections are disabled (the bot keeps the crown), and a special rule awards instant victory if you hold Copenhagen, Vienna, and Paris at once.',
            ],
            diff: ['1 игрок vs 2 бота · Мгновенная победа за 3 столицы', '1 player vs 2 bots · Instant win via 3 capitals'],
        },
        'S2-01': {
            playerRange: [6, 7], roundRange: [8, 16],
            tags: ['long', 'diplo', 'explore', 'war'],
            badge: ['Флагман', 'Grand Campaign'],
            hook: ['Вся Европа, все 4 эпохи и полный набор механик', 'All of Europe, all 4 Ages, and the full ruleset'],
            summary: [
                'Главная и самая масштабная кампания на 16 раундов через все четыре эпохи (1444–1821). Открыт весь европейский театр, действуют все 6 «Борьб за власть» (от Итальянских до Наполеоновских войн) и 3 динамические малые державы (Дания, Португалия, Мамлюки). Можно свободно комбинировать дипломатию, торговлю, колонии и войны.',
                'The flagship 16-round campaign spanning all four Ages (1444–1821). The entire European theater is open with all 6 Power Struggles (from the Italian to the Napoleonic Wars) and 3 dynamic minor realms (Denmark, Portugal, Mamluks). Play freely through diplomacy, trade, colonies, or conquest.',
            ],
            diff: ['Эпохи I–IV · Вся карта открыта · 6 борьб за власть', 'Ages I–IV · Full map open · 6 Power Struggles'],
        },
        'S2-02': {
            playerRange: [3, 6], roundRange: [12, 16],
            tags: ['long', 'war'],
            badge: ['Восточный фронт', 'Eastern Front'],
            hook: ['Сухопутное столкновение империй Востока и Османов', 'A land clash of the Eastern empires and the Ottomans'],
            summary: [
                'Жёсткий сухопутный сценарий на 12 раундов: Британия, Франция и Иберия закрыты, а в центре внимания — Балканы, Речь Посполитая, Степь и натиск Османов. Минимум колониальной суеты, зато постоянное давление на границах и 4 борьбы за власть (включая Северную войну и Священную лигу).',
                'A gritty 12-round land-warfare scenario: Britain, France, and Iberia are closed, focusing on the Balkans, Poland, the steppe, and the Ottoman advance. Minimal colonial detour, constant border pressure, and 4 Power Struggles (including the Great Northern War and Holy League).',
            ],
            diff: ['Запад закрыт · 4 борьбы за власть · Упор на сушу', 'West closed · 4 Power Struggles · Land warfare'],
        },
        'S2-03': {
            playerRange: [5, 6], roundRange: [8, 12],
            tags: ['long', 'explore', 'war'],
            badge: ['Морская торговля', 'Maritime Control'],
            hook: ['Борьба флотов и торговли за ключевые порты Средиземноморья', 'Fleets and trade fight over the key Mediterranean ports'],
            summary: [
                'Южноевропейский и морской сценарий с Венецией и Мамлюками: Британия, Скандинавия, Германия и Венгрия закрыты. Главная особенность — 10 целевых портов и островов (Афины, Кипр, Родос, Генуя, Неаполь, Тунис, Танжер и др.): здесь решают галеры, контроль морских узлов и торговые пути.',
                'A southern maritime scenario featuring Venice and the Mamluks, with Britain, Scandinavia, Germany, and Hungary closed. Its defining twist is 10 key objective ports and islands (Athens, Cyprus, Rhodes, Genoa, Naples, Tunis, Tangiers, and more) — rewarding galleys, sea control, and trade.',
            ],
            diff: ['10 провинций-целей · Север закрыт · Флот и торговля', '10 objective provinces · North closed · Navy & trade'],
        },
        'S2-04': {
            tags: ['short', 'war'],
            badge: ['Сверхбыстрый блиц', '3-Round Blitz'],
            hook: ['Три раунда тотальной войны в эпоху революций', 'Three rounds of total war in the age of revolutions'],
            summary: [
                'Самая быстрая «взрослая» партия: всего 3 напряжённых раунда в IV эпохе (1783) без скрытых миссий. На старте уже открыто 9 идей, выдаётся +4 к власти монарха, а на витрине сразу 6 событий — можно с первого хода вести масштабные войны шести великих держав (союзы с Османами запрещены).',
                'The fastest full-scale clash: just 3 intense rounds in Age IV (1783) with no private missions. Opens with 9 ideas unlocked, +4 starting monarch power, and 6 face-up events — launching straight into great-power wars across Europe (alliances with the Ottomans are forbidden).',
            ],
            diff: ['Эпоха IV (1783) · Без миссий · 9 идей и +4 власти', 'Age IV (1783) · No missions · 9 ideas & +4 power'],
        },
        'S2-05': {
            tags: ['short', 'faith', 'diplo'],
            badge: ['Асимметричная', 'Asymmetric'],
            hook: ['Реформация: шесть непохожих сторон в битве за веру', 'Reformation: six unlike sides in the battle for faith'],
            summary: [
                'Быстрая 6-раундовая партия без миссий с оммажем классической дипломатической игре: объединённые Габсбурги (Испания и Австрия) противостоят Франции, Англии, Османам, Папству и Протестантской лиге. На Лигу нельзя нападать до события о Шмалькальденском союзе, а Папа и Лига перетягивают области в свою веру через влияние.',
                'A brisk 6-round scenario with no missions, inspired by the classic diplomatic board game: united Habsburgs (Spain + Austria) face France, England, the Ottomans, the Papal States, and the Protestant League. The League is protected until the Schmalkaldic League event, while Pope and League convert rival areas using influence.',
            ],
            diff: ['Без миссий · Объединённые Габсбурги · Особая механика веры', 'No missions · United Habsburgs · Special faith struggle'],
        },
        'S2-06': {
            tags: ['long', 'solo', 'war'],
            badge: ['Соло · хардкор', 'Solo · Hardcore'],
            hook: ['Спасите Византию и возродите Римскую империю', 'Save Byzantium and restore the Roman Empire'],
            summary: [
                'Сюжетное соло-испытание с 12 многоуровневыми миссиями (от возвращения Греции и мести за IV крестовый поход до Пентархии и Западной империи). Вы стартуете с 20 дукатами против ботов Османов и Венеции; заморские идеи отключены — вся кампания про выживание и реванш на Средиземноморье.',
                'A narrative solo challenge with 12 tiered missions (from recovering Greece and avenging the 4th Crusade to restoring the Pentarchy and Western Empire). You begin with 20 ducats against bot Ottomans and Venice; distant ideas are disabled — pure survival and Mediterranean reconquest.',
            ],
            diff: ['12 миссий (4 уровня) · Без заморских идей · 2 бота', '12 tiered missions · No distant ideas · 2 bots'],
        },
        'S2-07': {
            tags: ['long', 'solo', 'diplo'],
            badge: ['Соло · интриги', 'Solo · Underdog'],
            hook: ['Превратите крошечный Ульм в «Римскую Ульмерию»', 'Turn tiny Ulm into “Roman Ulmeria”'],
            summary: [
                'Ироничный и хитрый соло-сценарий за крошечный вольный город Ульм против гигантов-ботов Австрии и Франции (у Франции усиленный старт). Вместо лобовых атак — шпионские сети, стартовые дипломатические карты и 12 ступенчатых миссий вплоть до постройки «городского флота» и титула тайного Императора.',
                'A tongue-in-cheek, tactical solo scenario as tiny free city Ulm against powerhouse bots Austria and France (France starts boosted). Instead of brute force, lean on spy networks, starter diplomatic cards, and 12 tiered missions culminating in a city fleet and becoming Emperor in the Shadows.',
            ],
            diff: ['12 миссий (4 уровня) · Стартовые дип-карты · Интриги', '12 tiered missions · Starter DIP cards · Espionage'],
        },
        'S3-01': {
            playerRange: [4, 5],
            tags: ['long', 'explore', 'diplo'],
            badge: ['Книга III · кампания', 'Book III · Campaign'],
            hook: ['Четыре амбициозные державы в тени гигантов', 'Four ambitious realms in the shadow of giants'],
            summary: [
                'Полная 16-раундовая гранд-кампания с 1444 года на всей карте мира (Запад, Восток и дальние континенты) за Нидерланды, Швецию, Венецию и Португалию. Англия, Франция и Кастилия выступают неуправляемыми DNPR, с которыми нельзя заключать союзы, а Нидерланды и Швеция стартуют с советами-правителями вместо монархов.',
                'A full 16-round grand campaign from 1444 across the entire world map (West, East, and Distant Continents) as the Netherlands, Sweden, Venice, and Portugal. England, France, and Castile act as rival DNPRs you can never ally, while the Netherlands and Sweden start ruled by councils instead of monarchs.',
            ],
            diff: ['Вся карта мира · 3 гиганта-DNPR без союзов · Советы-правители', 'Full world map · 3 unallied DNPR giants · Council rulers'],
        },
        'S3-02': {
            tags: ['short', 'war', 'diplo'],
            badge: ['Книга III · дуэль', 'Book III · Duel'],
            hook: ['Итальянские войны: три бурных раунда против тяжеловесов', 'Italian Wars: three stormy rounds against heavyweights'],
            summary: [
                'Короткая, предельно напряжённая дуэль Папской области и Венеции в 1494 году на компактной карте вокруг Италии, где вторгаются обязательные боты Франции и Испании (+10 рекрутов). Налоговый доход удвоен, стартовых вассалов нет, на столе 1 купец и узкая торговая колода из 18 карт, а финал решается борьбой за Италию в 3-м раунде.',
                'A crisp, intense 1494 duel between the Papal States and Venice on a tight Italian theater flanked by mandatory France and Spain bots (+10 manpower). Tax income is doubled, there are no starting vassals, one merchant each, an 18-card trade deck, and the Italian Wars power struggle settles the score in round 3.',
            ],
            diff: ['2 игрока + 2 бота · Двойной налог · 18 торговых карт · 3 раунда', '2 players + 2 bots · Double tax · 18 trade cards · 3 rounds'],
        },
        'S3-03': {
            playerRange: [3, 5],
            tags: ['long', 'diplo', 'war'],
            badge: ['Книга III · интриги', 'Book III · Intrigue'],
            hook: ['Раздел Речи Посполитой: три соседа и польский Сейм', 'Partition of Poland: three neighbours and the Polish Sejm'],
            summary: [
                'Кампания 1618 года на 8 раундов за Австрию, Пруссию и Россию вокруг ослабленной Речи Посполитой (бот с 10 силой/раунд, не набирающий престиж). Без миссий, вех и СРИ: трек Курии превращается в польский Сейм, открытый любой вере, а победные очки приносят только Сейм и 9 спорных областей в 4-м и 8-м раундах.',
                'An 8-round 1618 campaign as Austria, Prussia, and Russia orbiting Poland-Lithuania (a bot gaining 10 power/round that scores no prestige). With no missions, milestones, or HRE, the Curia becomes the Polish Sejm open to every faith, and victory points come solely from the Sejm and 9 battleground areas on rounds 4 and 8.',
            ],
            diff: ['Трек Сейма вместо Курии · Только очки Сейма и 9 областей · Без финала', 'Sejm track replaces Curia · Sejm & 9 battlegrounds only · No final scoring'],
        },
        'S3-04': {
            tags: ['long', 'diplo', 'faith'],
            badge: ['Книга III · политика', 'Book III · Politics'],
            hook: ['1490 год: шесть держав борются за благосклонность Австрии', '1490: six realms vie for Austria’s favour'],
            summary: [
                'Политическая 10-раундовая партия на шестерых (Англия, Дания, Польша, Османы, Франция, Португалия) без миссий и без России. Могучая Австрия-DNPR с 12 городами остаётся Императором СРИ, а игроки соревнуются за 6 жетонов императорской милости и три перемешанные карты борьбы за власть.',
                'A 6-player, 10-round political scenario (England, Denmark, Poland, Ottomans, France, Portugal) with no missions and Russia closed. A towering 12-town Austria DNPR holds the Imperial throne while players compete over 6 Imperial Favors and three shuffled Power Struggles.',
            ],
            diff: ['Без миссий · 6 императорских милостей · Перемешанные борьбы за власть', 'No missions · 6 Imperial Favors · Shuffled Power Struggles'],
        },
        'S3-05': {
            playerRange: [1, 4],
            tags: ['long', 'solo', 'explore'],
            badge: ['Книга III · экзотика', 'Book III · Asymmetric'],
            hook: ['Пробудите империю Инков до прибытия европейцев', 'Awaken the Inca Empire before the Europeans arrive'],
            summary: [
                'Уникальный асимметричный сценарий (на 4 или в соло) на 12 раундов: Франция, Кастилия и Англия играют обычными колодами, а Куско/Инки развиваются по собственной ветке из 15 миссий (8 уровней), объединяют Анды против 3 племенных DNPR и постепенно снимают стартовые ограничения веры, управления и армии.',
                'A standout 12-round asymmetric scenario (4 players or solo): France, Castile, and England use standard decks while Cusco/Inca climbs a bespoke 15-mission, 8-tier tree, uniting the Andes against 3 native DNPRs and lifting its starting religious, administrative, diplomatic, and military limits.',
            ],
            diff: ['15 уникальных миссий Инков · Религия Инти · 3 племенных DNPR', '15 unique Inca missions · Inti faith · 3 native DNPRs'],
        },
        'S3-06': {
            playerRange: [1, 3], roundRange: [4, 12],
            tags: ['long', 'solo', 'war', 'explore'],
            badge: ['Книга III · север', 'Book III · Baltic'],
            hook: ['Битва за Балтику: Швеция, Московия и Польша', 'Battle for the Baltic: Sweden, Muscovy and Poland'],
            summary: [
                'Северная кампания 1444 года на 12 раундов (на троих или соло) с открытой Сибирью, без заморских идей и с DNPR Австрии, Османов и Дании. В конце каждой эпохи начисляется отдельный балтийский подсчёт за новые порты и господство флота в Балтийском море; в соло-режиме при ослаблении соперника его заменяет Австрия.',
                'A 12-round 1444 northern campaign (3 players or solo) with Siberia open, distant ideas removed, and Austria, Ottoman, and Denmark DNPRs. Each end of age scores extra Baltic points for new ports and naval supremacy; in solo play, Austria steps in to replace a faltering rival bot.',
            ],
            diff: ['Балтийский подсчёт портов и флота · Без заморских идей · Соло-замена бота', 'Baltic port & fleet scoring · No distant ideas · Solo bot replacement'],
        },
        'S3-07': {
            tags: ['long', 'war', 'diplo'],
            badge: ['Книга III · классика', 'Book III · Expanded'],
            hook: ['Шестеро в Западной Европе: Бургундия и Арагон в деле', 'Six in Western Europe: Burgundy and Aragon join in'],
            summary: [
                'Плотная 8-раундовая партия на шестерых в Западной Европе 1444 года: к классической четвёрке (Португалия, Франция, Кастилия, Англия) добавляются играбельные Бургундия и Арагон со своими составными колодами миссий и +4 стартовыми картами. Открыто 6 событий на витрине, а миром можно захватывать столицы.',
                'A packed 6-player, 8-round 1444 Western Europe campaign: Burgundy and Aragon join Portugal, France, Castile, and England with bespoke mission decks and +4 extra starting cards. Six events appear on display, and capitals may be captured in peace deals.',
            ],
            diff: ['Бургундия и Арагон (+4 карты) · 6 событий · Захват столиц', 'Burgundy & Aragon (+4 cards) · 6-card display · Capital capture'],
        },
        'S3-08': {
            tags: ['short', 'war', 'faith'],
            badge: ['Книга III · блиц', 'Book III · Blitz'],
            hook: ['Тридцатилетняя война: четыре раунда тотальной схватки', 'Thirty Years’ War: four rounds of all-out struggle'],
            summary: [
                'Мощный 4-раундовый сценарий 1618 года на шестерых (Нидерланды, Дания, Швеция, Австрия, Испания II [Арагон], Франция) в самом сердце Европы без миссий и финального подсчёта. На столе сразу 12 идей, 3 фиксированных события, бонусный налоговый доход и три плановые борьбы за власть (2-й и 4-й раунды).',
                'An explosive 6-player, 4-round 1618 clash (Netherlands, Denmark, Sweden, Austria, Spain II [Aragon], France) across central Europe with no missions or final scoring. Starts with 12 ideas on display, 3 pinned events, bonus tax income, and three scheduled Power Struggles scoring on rounds 2 and 4.',
            ],
            diff: ['4 раунда · 12 стартовых идей · Доп. налог · Борьба по расписанию', '4 rounds · 12 opening ideas · Bonus tax · Scheduled Power Struggles'],
        },
        'S4-01': {
            playerRange: [6, 7],
            tags: ['long', 'war', 'diplo'],
            badge: ['Книга IV · Defying Destiny', 'Book IV · Defying Destiny'],
            hook: ['Большая кампания за альтернативные державы 1444 года', 'A grand campaign for the alternative realms of 1444'],
            summary: [
                'Полная 16-раундовая кампания (эпохи I–IV) за Новгород (республика), Персию (шиизм), Венгрию, Арагон, Бургундию и Литву. Старые гиганты — Франция, Дания, Кастилия, Австрия (император +5 ИА) и Османы — выступают как ДНПР с двойным расширением, а в колоде событий есть ветка перехода Новгорода в Россию.',
                'A full 16-round (Ages I–IV) campaign for Novgorod (Republic), Persia (Shia), Hungary, Aragon, Burgundy, and Lithuania. Traditional giants act as DNPRs expanding twice at start, Austria rules the HRE at +5 IA, and Novgorod branches into Russian events if it forms Russia.',
            ],
            diff: ['6 держав DD · Шиизм и Республики · ДНПР ×2 · 16 раундов', '6 DD realms · Shia & Republics · DNPR ×2 · 16 rounds'],
        },
        'S4-02': {
            playerRange: [2, 3], roundRange: [4, 8],
            tags: ['short', 'war', 'trade'],
            badge: ['Книга IV · дуэль', 'Book IV · Duel'],
            hook: ['Шотландия против Норвегии: дуэль на севере Европы', 'Scotland against Norway: a duel in Europe’s north'],
            summary: [
                'Быстрый сценарий для двоих (2 раунда на эпоху, 2 события за раунд, витрина PR×2+1, смертность в фазе 5A). Шотландия и Норвегия стартуют в тени мощных ДНПР — Англии, Дании и Франции — на карте Западной Европы и Дальних континентов.',
                'A brisk 2-player speed scenario (2 rounds/Age, 2 Event Actions/round, PR×2+1 display, Phase 5A mortality). Scotland and Norway rise beneath powerful DNPRs (England, Denmark, France) on Western Europe and Distant Continents.',
            ],
            diff: ['2 игрока · 2 раунда на эпоху · Без курии · ДНПР Англия/Дания/Франция', '2 players · 2 rounds per Age · No Curia · England/Denmark/France DNPRs'],
        },
        'S4-03': {
            playerRange: [1, 5], roundRange: [4, 12],
            tags: ['medium', 'war', 'trade'],
            badge: ['Книга IV · Азия', 'Book IV · Asia'],
            hook: ['Четыре исламские державы от Балкан до Азии', 'Four Islamic realms from the Balkans to Asia'],
            summary: [
                'Кампания на 4 игроков (8 раундов, эпохи I–II): Большая Орда (степная орда), Персия (шиизм), Мамлюки и Османы на Восточной Европе и Азиатском континенте (без курии и СРИ). Сунниты против шиитов, 4 новые торговые карты DD, идея «Далеко идущая династия» и борьба за Шёлковый путь и Понтийские степи.',
                'An 8-round (Ages I–II) 4-player campaign for Great Horde (Steppe Horde), Persia (Shia), Mamluks, and Ottomans across Eastern Europe and Asia (no Curia or HRE). Features Sunni vs. Shia, DD trade cards, Far-Reaching Dynasty, and Silk Route / Pontic Steppes Power Struggles.',
            ],
            diff: ['Все исламские · Степная орда и шиизм · Восточная Европа + Азия', 'All-Muslim · Steppe Horde & Shia · Eastern Europe + Asia'],
        },
        'S4-04': {
            playerRange: [3, 4], roundRange: [4, 6],
            tags: ['short', 'diplo', 'trade'],
            badge: ['Книга IV · Италия', 'Book IV · Italy'],
            hook: ['Флоренция, Милан, Папа и Савойя: Итальянские войны', 'Florence, Milan, the Pope and Savoy: the Italian Wars'],
            summary: [
                'Динамичный 6-раундовый сценарий (2 раунда на эпоху, эпохи I–III) на южной половине поля «СРИ и Италия». Идеально сбалансированная борьба за Италию с 4 внешними ДНПР (Франция, Австрия, Арагон, Османы), республиканской Флоренцией и теократической Папской областью.',
                'A fast 6-round scenario (2 rounds/Age, Ages I–III) on the southern HRE & Italy board. Four Italian powers clash under the shadow of France, Austria, Aragon, and Ottoman DNPRs, featuring Republican Florence and Theocratic Papal States.',
            ],
            diff: ['2 раунда на эпоху · Только Италия · Без правил СРИ · 4 внешних ДНПР', '2 rounds per Age · Italy focus · No HRE rules · 4 external DNPRs'],
        },
        'S4-05': {
            playerRange: [5, 7], roundRange: [4, 12],
            tags: ['medium', 'diplo', 'war'],
            badge: ['Книга IV · СРИ', 'Book IV · HRE'],
            hook: ['Шесть князей Империи: борьба за трон и выживание', 'Six princes of the Empire: a fight for the throne and survival'],
            summary: [
                'Плотная партия 1444 года на поле «СРИ и Италия» для 6 игроков: Бавария, Саксония, Бранденбург, Богемия, Милан и Савойя (4 раунда, эпоха I; опционально II–III). Включает «Торговые привилегии», императора-ДНПР Австрию (+3 ИА), 3 боевых провинции Богемии; действуют союзы между державами без игроков, имперская солидарность и дополнительные поводы для выборов императора.',
                'A tight 6-player 1444 contest on the HRE & Italy board for Bavaria, Saxony, Brandenburg, Bohemia, Milan, and Savoy (4 rounds, Age I; II–III optional). Uses Trade Privileges, Austrian DNPR Emperor (+3 IA), Bohemian battlegrounds, and alliances between non-player realms, imperial solidarity and additional triggers for imperial elections.',
            ],
            diff: ['6 князей · Поле «СРИ и Италия» · Австрия-император ДНПР', '6 princes · HRE & Italy board · Austria DNPR Emperor'],
        },
        'S4-06': {
            playerRange: [4, 5],
            tags: ['medium', 'trade', 'war'],
            badge: ['Книга IV · торговля', 'Book IV · Trade'],
            hook: ['Западное Средиземноморье: корсары, порты и торговля', 'Western Mediterranean: corsairs, ports and trade'],
            summary: [
                '8-раундовая партия (эпохи I–II) на пятерых: Тунис, Марокко, Португалия, Кастилия и Арагон на карте Западной Европы и Дальних континентов. В торговле можно брать престиж вместо дукатов (3/2/1), а в фазе 4E начисляется +1 престижа за каждый слот защиты торговли и каждый новый порт.',
                'An 8-round (Ages I–II) 5-player clash: Tunis, Morocco, Portugal, Castile, and Aragon across Western Europe and Distant Continents. Trade may award 3/2/1 Prestige instead of ducats, and Phase 4E grants +1 Prestige per trade-protection slot and new main-map port.',
            ],
            diff: ['5 держав · Престиж за торговлю (3/2/1) · Бонус портов в фазе 4E', '5 realms · Trade-to-Prestige (3/2/1) · Phase 4E port bonus'],
        },
        'S4-07': {
            tags: ['medium', 'war', 'diplo'],
            badge: ['Книга IV · 2×2', 'Book IV · Teams 2v2'],
            hook: ['Габсбурги против Османов: командное противостояние 1545 года', 'Habsburgs against Ottomans: a team contest of 1545'],
            summary: [
                'Командный 6-раундовый сценарий на стороне 1618 года (старт со 2-й половины эпохи II, без миссий и вех): Испания I (Кастилия) + Испания II (Арагон) против Османов I + Османов II (Мамлюки). Вечные союзы, 12 стартовых идей (4×3) и 4 исторических правителя (Карл I, Мария, Сулейман I, Хайреддин Барбаросса).',
                'A 6-round team scenario on the 1618 board starting in the 2nd half of Age II (no missions or milestones): Spain I + Spain II vs. Ottomans I + Ottomans II. Permanent alliances, a 4×3 opening idea grid, and iconic rulers (Carlos I, Marie, Süleyman I, Hayreddin).',
            ],
            diff: ['Команды 2×2 · Сторона 1618 · Старт со 2-й пол. эпохи II · Идеи 4×3', 'Teams 2v2 · 1618 side · Starts 2nd half Age II · 4×3 ideas'],
        },
        'S4-08': {
            roundRange: [8, 12],
            tags: ['medium', 'war', 'bot'],
            badge: ['Книга IV · босс-бот', 'Book IV · Boss Bot'],
            hook: ['Пятеро европейцев против усиленного Османского бота', 'Five Europeans against a strengthened Ottoman bot'],
            summary: [
                'Асимметричный 8-раундовый сценарий 1453 года (эпохи I–II): Венгрия, Венеция, Арагон, Австрия и Литва против усиленного OttomanBot (Very Hard, 12 силы/раунд, столица — Константинополь). Бонусы престижа за победы (+3/+2/+8) и удержание Константинополя (+5); бот побеждает мгновенно при 2 оккупированных столицах, захвате Рима или всех своих городах на карте.',
                'An asymmetric 8-round 1453 scenario (Ages I–II): Hungary, Venice, Aragon, Austria, and Lithuania face a super-charged OttomanBot (Very Hard, 12 Power/round, capital Constantinople). Earn +3/+2/+8 Prestige for victories and +5 for holding Constantinople; OttomanBot wins instantly on 2 occupied capitals, owning Roma, or placing all towns.',
            ],
            diff: ['5 против босс-бота · 12 силы/раунд · Мгновенная победа бота · Курфюрст Бавария', '5 vs. boss bot · 12 Power/round · Instant bot win · Bavaria Elector'],
        },
        'S4-09': {
            tags: ['solo', 'long', 'bot'],
            badge: ['Книга IV · соло', 'Book IV · Solo'],
            hook: ['Бургундия между Францией и Австрией: соло на 12 раундов', 'Burgundy between France and Austria: a 12-round solo'],
            summary: [
                'Соло-кампания 1444 года (эпохи I–III, 12 раундов) за Бургундию против FranceBot и AustriaBot (Австрия — император +4 ИА). Если ваш доход выше дохода бота, в конце раунда его заменяют на Англию, Данию или Испанию с подменой карт событий.',
                'A 12-round 1444 solo campaign (Ages I–III) for Burgundy against FranceBot and AustriaBot (Emperor +4 IA). Eclipsed bots are replaced by England, Denmark, or Spain with matching event swaps.',
            ],
            diff: ['Соло · 2 бота с заменой · Западная Европа + Дальние континенты', 'Solo · 2 bots with replacements · Western Europe + Distant'],
        },
        'S4-10': {
            tags: ['solo', 'long', 'bot'],
            badge: ['Книга IV · соло', 'Book IV · Solo'],
            hook: ['Тевтонский орден: два пути против Польши и Литвы', 'Teutonic Order: two paths against Poland and Lithuania'],
            summary: [
                'Соло-кампания 1444 года (эпохи I–III, 12 раундов) за Тевтонский орден (теократия) против PolandBot и LithuaniaBot на полной карте мира. Если ваш доход выше дохода бота, в конце раунда его заменяет Швеция или Московия, а в конце эпохи II выбирается один из двух путей развития.',
                'A 12-round 1444 solo campaign (Ages I–III) for the Teutonic Order (Theocracy) against PolandBot and LithuaniaBot on the full map. Eclipsed bots are replaced by Sweden and Muscovy, with the Two Paths fork at the end of Age II.',
            ],
            diff: ['Соло · Теократия · Замена ботов (Швеция/Московия) · Два пути', 'Solo · Theocracy · Bot replacement (Sweden/Muscovy) · Two Paths'],
        },
    },
    scenario(id, fallback) {
        if (!id) return fallback || '';
        if (this._isRu()) {
            const ru = this._ru();
            if (ru && ru.scenarios && ru.scenarios[id]) return ru.scenarios[id];
        }
        return fallback || id;
    },
    /**
     * Victory conditions and the Scenario-specific rules of the 32 Book I–IV
     * scenarios, said in the player's words (the booklets' "Victory Conditions"
     * and "Scenario-specific Rules" sections; `tools/eu-extract.mjs` is not
     * involved — this is lobby prose, not engine data).
     */
    scenarioRules: {
        'S1-00': { goal: ['Больше всего престижа в конце 2-го раунда эпохи I.', 'Most Prestige at the end of Round 2 of Age I.'],
            rules: [['Нет действий «Исследовать», «Колонизировать», «Сменить веру», «Изучить идею».', 'No Explore, Colonize, Change State Religion or Research Ideas actions.'],
                ['Нет Курии, СРИ, идей, вассалов и вторичных эффектов событий.', 'No Curia, HRE, Ideas, Vassals or secondary Event effects.'],
                ['Мирные условия только: белый мир, сохранить положение, унижение, полная аннексия.', 'Peace terms: White Peace, Keep Board State, Humiliation, Full Annexation only.']] },
        'S1-01': { goal: ['Больше всего престижа в конце эпохи II.', 'Most Prestige at the end of Age II.'], rules: [['Открыты только Западная и Центральная Европа: Османы, Польша и Восток вне игры.', 'Only Western and Central Europe are open: Ottomans, Poland and the East are out of play.']] },
        'S1-02': { goal: ['Больше всего престижа в конце эпохи III.', 'Most Prestige at the end of Age III.'],
            rules: [['Англию и Арагон нельзя сделать вассалами.', '›England and ›Aragon cannot be Vassalized.'],
                ['Австрия-бот — император; имперских выборов нет.', 'AustriaBot is the Emperor: no Imperial Elections.'],
                ['Папская область держит только римского кардинала.', '›Papal States may hold only the Roma Cardinal.'],
                ['Нидерланды при «Генеральных штатах» не объявляют войн и не заключают браков.', '›Netherlands under the Estates-General declare no wars and make no Royal Marriages.']] },
        'S1-03': { goal: ['Мгновенная победа: 16 городов на дальних континентах (минимум 2 на каждой карте). Иначе — больше всего престижа в конце эпохи III; в финале города в Америке +1, Африке +2, на Дальнем Востоке +3, в Индии и Аравии +4, золотые провинции ещё +2.', 'Instant win: 16 Towns on the Distant Continents (2+ per map). Otherwise most Prestige at the end of Age III; Final Scoring adds per Town: America 1, Africa 2, Far East 3, India & Arabia 4, Gold Province +2.'],
            rules: [['Старт в 1492 году; у Португалии с начала идея «Поиск Нового Света».', 'Starts in 1492; Portugal begins with the Quest for the New World idea.'], ['Нидерланды и Фландрию нельзя осаждать и подчинять до события «Голландцы объявляют независимость».', 'No Sieges or Subjugation in NETHERLANDS and FLANDERS & WALLONIA before Dutch Declare Independence.'],
                ['Португалия не исследует Америку, пока соперник не поставит там щит.', '›Portugal cannot Explore America until an Opponent has a Claim there.']] },
        'S1-04': { goal: ['Больше всего престижа в конце эпохи III.', 'Most Prestige at the end of Age III.'], rules: [['Старт в 1511 году (эпоха II): у каждой державы 5 готовых идей и +2 к власти монарха.', 'Starts in 1511 (Age II): every realm has 5 ideas unlocked and +2 Monarch Power.']] },
        'S1-05': { goal: ['Больше всего престижа в конце эпохи III.', 'Most Prestige at the end of Age III.'],
            rules: [['Испания и Арагон играют единой державой; +3 к власти на старте.', 'Spain and Aragon play as one realm; +3 starting Power.'], ['Финальный подсчёт: Нидерланды +1 за каждую свою провинцию во Фландрии.', 'Final Scoring: ›Netherlands +1 per Province Owned in FLANDERS & WALLONIA.']] },
        'S1-06': { goal: ['Мгновенная победа: владеть (город ваш) или занимать (оккупировать армией) Копенгаген, Вену и Париж одновременно. Иначе — больше всего престижа в конце эпохи III.', 'Instant win: Own (the town is yours) or Occupy (held by your army) København, Wien and Paris at once. Otherwise most Prestige at the end of Age III.'],
            rules: [['Обогнали бота по доходу или аннексировали его — на его место встаёт Франция-бот.', 'Eclipse a Bot (annex it or out-earn it) and FranceBot takes its place.']] },
        'S2-01': { goal: ['Больше всего престижа в конце эпохи IV.', 'Most Prestige at the end of Age IV.'], rules: [] },
        'S2-02': { goal: ['Больше всего престижа в конце эпохи III.', 'Most Prestige at the end of Age III.'], rules: [['Западная Европа закрыта; четыре борьбы за власть.', 'Western Europe is closed; four Struggles for Power.']] },
        'S2-03': { goal: ['Мгновенная победа: владеть 4 из провинций Афины, Балеары, Кипр, Флоренция, Генуя, Неаполь, Прованс, Родос, Танжер, Тунис (контроль чужой провинции тоже считается). Иначе — больше всего престижа в конце эпохи III.', 'Instant win: Own 4 of Athína, Baleares, Cyprus, Firenze, Genova, Napoli, Provence, Rhodes, Tangiers, Tunis (Control counts). Otherwise most Prestige at the end of Age III.'], rules: [['Север карты закрыт; упор на флот и торговлю.', 'The north of the map is closed; fleets and trade are the focus.']] },
        'S2-04': { goal: ['Больше всего престижа в конце 3-го раунда.', 'Most Prestige at the end of Round 3.'],
            rules: [['Без миссий; у держав 9 стартовых идей и +4 к власти.', 'No missions; realms start with 9 ideas and +4 Power.'], ['С Османами нельзя заключать союз и делать их вассалом.', 'No one may Ally or Vassalize ›Ottomans.'],
                ['Без «+1 события»: на столе 6 событий.', 'No “+1 Event”: 6 Events on display.'],
                ['Во 2-м раунде боты заключают мир только при полной победе.', 'Bots accept Peace in Round 2 only on Total Victory.']] },
        'S2-05': { goal: ['Больше всего престижа в конце 6-го раунда; в финале бонусы за протестантские и католические области (Нортумбрия, Луара, СРИ, курфюрсты).', 'Most Prestige at the end of Round 6; Final Scoring adds Prestige for Protestant/Catholic Areas (Northumbria, Loire, the HRE, Electors).'],
            rules: [['Без миссий; Кастилия и Австрия — единые Габсбурги.', 'No missions; Castile and Austria are one Habsburg realm.'], ['Папская область и Протестантская лига — религиозные соперники: обращают области друг друга.', '›Papal States and ›Protestant League are Religious Rivals and may Convert each other’s Areas.'],
                ['Лиге нельзя объявлять войну до события «Шмалькальденская лига».', '›Protestant League cannot be Declared War upon before League of Schmalkalden.'],
                ['Кастильские и австрийские события — события Габсбургов; столица Габсбургов — Мадрид.', '›Castilian and ›Austrian Events are ›Habsburg Events; the Habsburg Capital is Madrid.']] },
        'S2-06': { goal: ['Мгновенная победа Византии: выполнить миссию 4C и иметь доход выше каждого бота. Иначе — больше всего престижа в конце эпохи IV.', '›Byzantium wins instantly with Mission 4C and a higher Tax Income than each Bot. Otherwise most Prestige at the end of Age IV.'],
            rules: [['Без заморских идей; 12 миссий в 4 уровня.', 'No overseas ideas; 12 missions in 4 tiers.'], ['Аннексия Австрии распускает СРИ.', 'Full Annexation of ›Austria disbands the HRE.'],
                ['Османы-бот всегда объявляют войну, если событие даёт выбор.', 'OttomanBot always Declares War when an Event offers it.'],
                ['Нет престижа за безраздельный контроль Курии.', 'No Prestige for Uncontested Control of the Curia.']] },
        'S2-07': { goal: ['Мгновенная победа Ульма: миссии 4A и 4B и доход выше каждого бота. Иначе — больше всего престижа в конце эпохи IV.', '›Ulm wins instantly with Missions 4A and 4B and a higher Tax Income than each Bot. Otherwise most Prestige at the end of Age IV.'],
            rules: [['12 миссий в 4 уровня.', '12 missions in 4 tiers.'], ['Старт с картами «Шпионская сеть» и «Подчинить» в руке.', 'Start with Spy Network and Subjugate in hand.'],
                ['Провинции вассалов — ключевые для торговли; корабли можно строить у портов вассалов.', 'Vassal Provinces are Key Provinces for Trade; Ships may be built at Vassal Ports.'],
                ['Подчинять более богатые NPR можно при королевском браке с ними.', 'Richer NPRs may be Subjugated with a Royal Marriage.']] },
        'S3-01': { goal: ['Больше всего престижа в конце эпохи IV.', 'Most Prestige at the end of Age IV.'], rules: [['Открыта вся карта мира; три гиганта-DNPR не вступают в союзы; державами правят советы.', 'The whole world map is open; three DNPR giants make no alliances; the realms are ruled by councils.']] },
        'S3-02': { goal: ['Больше всего престижа в конце 3-го раунда; боты получают престиж только за города.', 'Most Prestige at the end of Round 3; Bots score Prestige for Towns only.'], rules: [['2 игрока и 2 бота; двойной налог; 18 торговых карт.', '2 players and 2 bots; double tax; 18 trade cards.']] },
        'S3-03': { goal: ['Престиж только за контроль Сейма и за области борьбы; финального подсчёта нет. Победитель — по престижу в конце эпохи IV.', 'Prestige only for the Sejm Controller and the Battleground Areas; no Final Scoring. Ranked by Prestige at the end of Age IV.'], rules: [['Вместо Курии — трек Сейма; финального подсчёта нет.', 'The Sejm track replaces the Curia; no final scoring.']] },
        'S3-04': { goal: ['Больше всего престижа в конце эпохи III.', 'Most Prestige at the end of Age III.'], rules: [['Без миссий; престиж за 6 императорских милостей; борьбы за власть перемешаны.', 'No missions; Prestige for 6 Imperial favours; Struggles for Power shuffled.']] },
        'S3-05': { goal: ['Больше всего престижа в конце эпохи III.', 'Most Prestige at the end of Age III.'],
            rules: [['15 особых миссий Инков; 3 племенных DNPR.', '15 unique Inca missions; 3 tribal DNPRs.'], ['Религия Инти даёт дополнительного колониста в фазе дохода и позволяет заключать династические браки с малыми державами Америки.', 'The Inti faith grants an extra colonist in the Income phase and allows royal marriages with minor realms in America.']] },
        'S3-06': { goal: ['Больше всего престижа в конце эпохи III. В конце каждой эпохи: +2 за город или вассала в новом балтийском порту, +4/+2 за первое/второе место по кораблям на Балтике; −4 без новых портов, −2 без кораблей.', 'Most Prestige at the end of Age III. Each Age: +2 per Town/Vassal on a new Baltic Port, +4/+2 for most/second-most Ships in the Baltic; −4 with no new Ports, −2 with no Ships.'], rules: [['Без заморских идей; в соло бот заменяется по доп. правилу.', 'No overseas ideas; in solo the bot is replaced per the optional rule.']] },
        'S3-07': { goal: ['Больше всего престижа в конце эпохи II.', 'Most Prestige at the end of Age II.'], rules: [['Бургундия и Арагон получают +4 карты; на столе 6 событий; престиж за захват столиц.', 'Burgundy and Aragon get +4 cards; 6 Events on display; Prestige for taking capitals.']] },
        'S3-08': { goal: ['Больше всего престижа в конце эпохи III; подсчёт борьбы за власть после 2-го и 4-го раундов. Финального подсчёта нет.', 'Most Prestige at the end of Age III; Power Struggle scoring after Rounds 2 and 4. No Final Scoring.'], rules: [['12 стартовых идей; дополнительный налог; борьбы за власть по расписанию.', '12 starting ideas; extra tax; Struggles for Power on a schedule.']] },
        'S4-01': { goal: ['Больше всего престижа в конце последнего раунда.', 'Most Prestige at the end of the final Round.'],
            rules: [['Шиизм и республики в игре; 16 раундов.', 'Shia faith and republics in play; 16 rounds.'], ['Жетоны +1 людских ресурсов на столицах нескольких NPR.', '+1 Manpower tokens on several NPR Capitals.'],
                ['Динамические NPR расширяются дважды за символ.', 'Each DNPR expands twice per Expansion symbol.']] },
        'S4-02': { goal: ['Больше всего престижа в конце последнего раунда.', 'Most Prestige at the end of the final Round.'],
            rules: [['Ускоренный режим: 2 раунда на эпоху.', 'Fast mode: 2 rounds per Age.'], ['Австрия — NPR-император с +3 власти; Курии нет.', '›Austria is the NPR Emperor at +3 IA; no Papal Curia.'],
                ['Франция, Англия и Дания — динамические NPR.', '›France, ›England and ›Denmark start as DNPRs.']] },
        'S4-03': { goal: ['Больше всего престижа в конце последнего раунда.', 'Most Prestige at the end of the final Round.'],
            rules: [['Степная орда и шиизм в игре.', 'The steppe horde and the Shia faith are in play.'], ['Доска Восточной Европы и Азии; степные державы и Персия.', 'The Eastern Europe & Asia board; steppe Realms and Persia.']] },
        'S4-04': { goal: ['Больше всего престижа в конце эпохи III.', 'Most Prestige at the end of Age III.'],
            rules: [['Только карта Италии, правила СРИ не действуют; 2 раунда на эпоху; 4 внешних ДНПР.', 'Italy only, HRE rules are off; 2 rounds per Age; 4 outside DNPRs.'], ['Папская область может держать кардиналов, даже владея Римом.', '›Papal States may hold Cardinals even while Owning Roma.']] },
        'S4-05': { goal: ['Больше всего престижа в конце последнего раунда.', 'Most Prestige at the end of the final Round.'],
            rules: [['Поле «СРИ и Италия»; действуют союзы между державами без игроков, имперская солидарность и дополнительные поводы для выборов императора.', 'The HRE & Italy board; alliances between non-player realms, imperial solidarity and additional triggers for imperial elections are in effect.'], ['Австрия — император-DNPR с +3 власти; кардиналы розданы с самого начала.', '›Austria is the DNPR Emperor at +3 IA; Cardinals are dealt at setup.'],
                ['Богемия начинает с маркерами борьбы в Праге, Рудогорье и Оломоуце.', '›Bohemia starts with Battleground markers in Praha, Rudohoří and Olomouc.']] },
        'S4-06': { goal: ['Больше всего престижа в конце эпохи II. Торговый доход можно менять на престиж (3/2/1), в фазе 4E +1 за слот защиты торговли и за новый порт.', 'Most Prestige at the end of Age II. Trade Income may be taken as Prestige (3/2/1); Phase 4E: +1 per Trade Protection slot and per new Port.'], rules: [['Престиж за торговлю 3/2/1; бонус портов в фазе 4E.', 'Prestige for trade 3/2/1; a port bonus in Phase 4E.']] },
        'S4-07': { goal: ['Побеждает команда с наибольшим престижем в конце эпохи III.', 'The Team with the most Prestige at the end of Age III wins.'],
            rules: [['Команды 2×2; сторона карты 1618; старт со второй половины эпохи II; идеи 4×3.', 'Teams of 2; the 1618 board side; starts in the second half of Age II; ideas 4×3.'], ['Османы I и Османы II играют командой; мамлюкские события — события Османов II.', '›Ottomans I and II play as a Team; ›Mamluk Events are ›Ottomans II Events.']] },
        'S4-08': { goal: ['Больше всего престижа в конце последнего раунда. +3 за выигранную сухопутную битву с Османами-ботом, +2 за морскую, +5 за контроль Константинополя в начале фазы 3, +8 за полную победу над ботом. Бот побеждает сразу при полной победе над игроком, двух занятых столицах, владении Римом или всех городах на карте.', 'Most Prestige at the end of the final Round. +3 per Land Battle won against OttomanBot, +2 Naval, +5 for Controlling Constantinople at Phase 3, +8 for a Total Victory. The Bot wins instantly on a Total Victory, two PR Capitals, Roma, or all its Towns placed.'],
            rules: [['Бот может победить мгновенно; Бавария — курфюрст.', 'The bot can win instantly; Bavaria is an Elector.'], ['Усиленный Османы-бот: осаждает после победы, расширяется как DNPR, 12 власти бота за раунд.', 'Super-charged OttomanBot: Sieges after a win, expands like a DNPR, 12 Bot Power per Round.']] },
        'S4-09': { goal: ['Больше всего престижа в конце эпохи III.', 'Most Prestige at the end of Age III.'],
            rules: [['Соло против 2 ботов; Западная Европа и дальние континенты.', 'Solo against 2 bots; Western Europe and the distant continents.'], ['Обогнали бота — его заменяет Дания/Испания или Англия.', 'An Eclipsed Bot is replaced by DenmarkBot/SpainBot or EnglandBot.']] },
        'S4-10': { goal: ['Больше всего престижа в конце эпохи III; два пути ордена — духовный или светский — задают цели после эпохи II.', 'Most Prestige at the end of Age III; the Order’s two paths, Religious or Secularized, set the goals after Age II.'],
            rules: [['Соло; орден — теократия; два пути: духовный или светский.', 'Solo; the Order is a theocracy; two paths: spiritual or secular.'], ['Обогнали бота — его заменяет Швеция или Московия.', 'An Eclipsed Bot is replaced by SwedenBot or MuscovyBot.']] },
    },
    /** The goal and the special rules of a scenario in the current language. */
    scenarioBrief(id) {
        const m = id && Object.hasOwn(this.scenarioRules, id) ? this.scenarioRules[id] : null;
        const i = this._isRu() ? 0 : 1;
        if (!m) return { goal: i ? 'Most Prestige at the end of the final Round.' : 'Больше всего престижа в конце последнего раунда.', rules: [] };
        return { goal: m.goal[i] || m.goal[0], rules: m.rules.map(r => r[i] || r[0]) };
    },
    /** The variant groups of the booklets, as lobby headings. */
    variantGroups: {
        players: ['Состав игроков', 'Players'], length: ['Длительность', 'Length'], events: ['Другие события', 'Alternative Events'],
        map: ['Другая карта', 'Map Board'], fp1: ['Flavor Pack 1: Британия', 'Flavor Pack 1: Britannia'], fp2: ['Flavor Pack 2: СРИ', 'Flavor Pack 2: Holy Roman Empire'],
        bots: ['Боты', 'Bots'], speed: ['Темп партии', 'Pace'], favors: ['Имперские милости', 'Imperial Favors'],
    },
    /**
     * A printed variant in the player's words: a short title, the group, what
     * it changes on this table (read from the variant's own data, so it cannot
     * drift from what the server deals) — nothing more.
     */
    variantInfo(sc, v) {
        const ru = this._isRu(), i = ru ? 0 : 1;
        const name = id => this.realm(id);
        const list = ids => ids.map(name).join(', ');
        const facts = [];
        if (v.rules?.twoPlayers) facts.push(ru ? 'Партия на двоих' : 'A two-player game');
        if (v.seventh) facts.push(ru ? `Седьмой игрок — ${name(v.seventh)}` : `A seventh player: ${name(v.seventh)}`);
        const added = (v.add || []).filter(a => !(v.replace || []).some(r => r.in === a.realm) && a.realm !== v.seventh);
        const bots = added.filter(a => a.bot).map(a => a.realm), humans = added.filter(a => !a.bot).map(a => a.realm);
        if (humans.length) facts.push((ru ? 'Добавляется ' : 'Adds ') + list(humans));
        if (bots.length) facts.push((ru ? 'Добавляется бот: ' : 'Adds a Bot: ') + list(bots));
        if ((v.remove || []).length) facts.push((ru ? (v.remove.length > 1 ? 'Выбывают: ' : 'Выбывает ') : 'Without ') + list(v.remove));
        for (const r of v.replace || []) facts.push(ru ? `${name(r.in)} вместо ${name(r.out)}` : `${name(r.in)} instead of ${name(r.out)}`);
        if (v.rules?.teams?.length) facts.push((ru ? 'Командная игра: ' : 'Teams: ') + v.rules.teams.map(t => t.map(name).join(' + ')).join(', '));
        if (v.endAfterAge) facts.push(ru ? `Игра заканчивается после эпохи ${['', 'I', 'II', 'III', 'IV'][v.endAfterAge]} — короче` : `The game ends after Age ${['', 'I', 'II', 'III', 'IV'][v.endAfterAge]} — shorter`);
        if (v.extraAges) facts.push(ru ? `Ещё ${v.extraAges === 1 ? 'одна эпоха' : v.extraAges + ' эпохи'} — длиннее` : `${v.extraAges} more Age${v.extraAges > 1 ? 's' : ''} — longer`);
        if (v.rounds) facts.push(ru ? `${v.rounds} раундов` : `${v.rounds} Rounds`);
        if (v.startYear) facts.push(ru ? `Старт в ${v.startYear} году${v.startAge ? ', с эпохи ' + ['', 'I', 'II', 'III', 'IV'][v.startAge] : ''}` : `Starts in ${v.startYear}${v.startAge ? ', from Age ' + ['', 'I', 'II', 'III', 'IV'][v.startAge] : ''}`);
        const board = v.board?.board || v.rules?.board;
        if (board === 'hre-italy') facts.push(ru ? 'Только карта СРИ и Италии: дальние державы играют с края доски' : 'The HRE & Italy board only: distant Realms play off-map');
        else if (board === 'eastern-asia') facts.push(ru ? 'Карта Восточной Европы и Азии' : 'The Eastern Europe & Asia board');
        if ((v.closeRegions || []).length) facts.push((ru ? 'Закрыто: ' : 'Closed: ') + v.closeRegions.join(', '));
        if ((v.dnprs || []).length) facts.push((ru ? 'Динамические NPR: ' : 'DNPRs: ') + list(v.dnprs.map(d => d.realm || d)));
        if (v.rules?.noMissions) facts.push(ru ? 'Без миссий' : 'No Missions');
        if (v.rules?.extraPower) facts.push(ru ? `+${v.rules.extraPower} власти на старте` : `+${v.rules.extraPower} Power at the start`);
        if (v.rules?.eventActions) facts.push(ru ? 'Одно событие на игрока за раунд' : 'One Event per player each Round');
        if (v.rules?.imperialFavors) facts.push(ru ? 'Правила имперских милостей' : 'Imperial Favors rules');
        if (typeof EUI18n !== 'undefined') for (const code of v.rules?.optionalRules || []) {
            const key = 'orule.' + code + '.desc', description = EUI18n.t(key);
            if (description && description !== key) facts.push(description);
        }
        // The booklet's event swaps follow the seat list automatically; the player does not need to
        // read about them here, and every printed expansion is already part of the game.
        if (!facts.length) facts.push(v.group === 'bots' ? (ru ? 'Боты встают на место NPR по книге' : 'Bots replace NPRs as the booklet prints') : ru ? 'Меняет раскладку по книге сценариев' : 'Changes the table as the booklet prints');
        /** @type {Array<[RegExp, (m: RegExpExecArray) => string]>} */
        const titles = [
            [/^(\d)-Player Variant.*$/i, m => ru ? `На ${m[1]} игроков` : `${m[1]} players`],
            [/^(\d)-player variant: (.+)$/i, m => ru ? `На ${m[1]} игроков: ${m[2].replace(/›/g, '')}` : `${m[1]} players: ${m[2]}`],
            [/^(\d)-Player Variant: (.+)$/i, m => ru ? `На ${m[1]} игроков: ${m[2].replace(/›/g, '')}` : `${m[1]} players: ${m[2]}`],
            [/^Variant: (\d) players \((.+)\)$/i, m => ru ? `На ${m[1]} игроков: ${m[2].replace(/›/g, '')}` : `${m[1]} players: ${m[2]}`],
            [/^2-Player Variant with no Bots$/i, () => ru ? 'На двоих, без ботов' : 'Two players, no Bots'],
            [/^One Age Variant$/i, () => ru ? 'Одна эпоха' : 'One Age'], [/^Three Age Variant$/i, () => ru ? 'Три эпохи' : 'Three Ages'],
            [/^Shorter Variant: end after Age (\w+)$/i, m => ru ? `Короче: до конца эпохи ${m[1]}` : `Shorter: ends after Age ${m[1]}`],
            [/with Alternative Events$/i, () => ru ? 'Альтернативные события' : 'Alternative Events'],
            [/with New Events$/i, () => ru ? 'Новые события' : 'New Events'],
            [/with Defying Destiny Events$/i, () => ru ? 'События Defying Destiny' : 'Defying Destiny Events'],
            [/^Flavor Pack 1: ›English Events$/i, () => ru ? 'События Англии из Flavor Pack 1' : 'Flavor Pack 1: English Events'],
            [/^Flavor Pack 2: ›Austrian Events$/i, () => ru ? 'События Австрии из Flavor Pack 2' : 'Flavor Pack 2: Austrian Events'],
            [/^Flavor Pack 2: Holy Roman Empire$/i, () => ru ? 'События СРИ из Flavor Pack 2' : 'Flavor Pack 2: Holy Roman Empire'],
            [/^Flavor Pack Variant/i, () => ru ? 'События из Flavor Pack 2' : 'Flavor Pack 2 Events'],
            [/on HRE & Italy Map$/i, () => ru ? 'На карте СРИ и Италии' : 'On the HRE & Italy map'],
            [/with Asian Continent Map$/i, () => ru ? 'С картой Азии' : 'With the Asian Continent map'],
            [/^Variant with (\d) Bots?$/i, m => ru ? `С ботами: ${m[1]}` : `With ${m[1]} Bots`],
            [/^Variant with Bots$/i, () => ru ? 'С ботами' : 'With Bots'], [/^No Bots Variant$/i, () => ru ? 'Без ботов' : 'No Bots'],
            [/^More Bots$/i, () => ru ? 'Больше ботов' : 'More Bots'], [/^AustriaBot Variant$/i, () => ru ? 'Австрия — бот' : 'AustriaBot'],
            [/^Solo Variant with Two Bots$/i, () => ru ? 'Соло с двумя ботами' : 'Solo with two Bots'],
            [/^Solo Variant with Three Bots$/i, () => ru ? 'Соло с тремя ботами' : 'Solo with three Bots'],
            [/^1618-Start Variant$/i, () => ru ? 'Старт в 1618 году' : 'Start in 1618'],
            [/Team Variant \(6 Players\)$/i, () => ru ? 'Командная игра на шестерых' : 'Team game for six'],
            [/^Even Faster Variant$/i, () => ru ? 'Ещё быстрее' : 'Even faster'], [/^Imperial Favors Variant$/i, () => ru ? 'Имперские милости' : 'Imperial Favors'],
            [/^Hundred Years' War Variant \(Flavor Pack 1\)$/i, () => ru ? 'Столетняя война (Flavor Pack 1)' : 'Hundred Years’ War (Flavor Pack 1)'],
            [/^Hundred Years' War Variant$/i, () => ru ? 'Столетняя война' : 'Hundred Years’ War'],
            [/^Bold Ambition Variant w\/ 3 Bots \(Flavor Pack 1\)$/i, () => ru ? 'Дерзкие амбиции: 3 бота (Flavor Pack 1)' : 'Bold Ambition: 3 Bots (Flavor Pack 1)'],
            [/^Bold Ambition Variant w\/ 3 Bots$/i, () => ru ? 'Дерзкие амбиции: 3 бота' : 'Bold Ambition: 3 Bots'],
            [/^3-Player\/Solo Variant$/i, () => ru ? 'На троих или соло' : 'Three players or solo'],
        ];
        let title = v.title;
        for (const [re, fn] of titles) { const m = re.exec(v.title); if (m) { title = fn(m); break; } }
        title = title.replace(/›/g, '');
        if (ru) {
            title = title.replace(/ and /g, ' и ').replace(/\bOttomans I\b/g, 'Османы I');
            const named = (typeof EU_DATA !== 'undefined' && EU_DATA.realms?.realms || []).filter(r => r.name).sort((a, b) => b.name.length - a.name.length);
            for (const r of named) title = title.split(r.name).join(this.realm(r.id));
        }
        const group = (this.variantGroups[v.group] || [v.group, v.group])[i];
        return { title, group, facts, requires: '' };
    },
    scenarioShortTitle(id, fallback) {
        return this.scenario(id, fallback).replace(/\s*\([^)]*\)\s*$/, '').trim();
    },
    scenarioInfo(id) {
        const m = id && Object.hasOwn(this.scenarioMeta, id) ? this.scenarioMeta[id] : null;
        if (!m) return null;
        const i = this._isRu() ? 0 : 1;
        return {
            tags: m.tags,
            badge: m.badge[i] || m.badge[0],
            hook: m.hook[i] || m.hook[0],
            summary: m.summary[i] || m.summary[0],
            diff: m.diff[i] || m.diff[0],
        };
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
    // Keep resource validation on the authority, but do not repeat shortage messages in the UI.
    hideResourceShortage(reason) {
        const text = String(reason || '');
        return /недостаточ|не хватает|нужно|требуется|необходим|нельзя оплатить/i.test(text)
            && /власт|ресурс|дукат|денег|средств|монарх|\b(?:adm|dip|mil|mp)\b|резерв/i.test(text);
    },
    ideaSections(item) {
        const loc = this.idea(item);
        const lines = (Array.isArray(loc.text) ? loc.text : String(loc.text || '').split(/\n+/)).flatMap(line => String(line).split(/(?=\*\*(?:Требование|Мгновенный эффект):\*\*)|(?<=\.)\s+(?=Нельзя изучить)/));
        const effects = [], requirements = [], immediate = [];
        for (let line of lines.map(x => x.trim()).filter(Boolean)) {
            if (/^(Базовая идея\.|Basic Idea\.)$/i.test(line)) continue;
            if (/^\*\*(Требование|Requirement):\*\*/i.test(line) || /^Эпоха [IVX]+[.·]/.test(line) || /^Нельзя изучить/.test(line)) requirements.push(line);
            else if (/^\*\*(Мгновенный эффект|Immediate effect):\*\*/i.test(line)) immediate.push(line);
            else effects.push(line);
        }
        return { title:loc.title, basic:!!item.basic, requirements, effects, immediate };
    },
    ideaSectionsHtml(item) {
        const parts = this.ideaSections(item);
        return `<div class="idea-description">${parts.requirements.map(x => `<p class="idea-requirement">${this.rich(x)}</p>`).join('')}${parts.effects.map(x => `<p>${this.rich(x)}</p>`).join('')}${parts.immediate.map(x => `<p class="idea-immediate">${this.rich(x)}</p>`).join('')}</div>`;
    },
    mapLink(kind, id, label = this[kind](id)) {
        return `<button type="button" class="eu-maplink" data-map-kind="${this.esc(kind)}" data-map-id="${this.esc(id)}" data-map-label="${this.esc(label)}">${this.esc(label)}</button>`;
    },
    milestoneRewardHtml(prestige, reward) {
        const chips = [];
        if (prestige != null) chips.push(this.mpChip('prestige', '+' + prestige));
        // The card describes the reward; the journal records the actual payout.
        const ducats = reward?.kind === 'ducats' ? reward.amount : reward?.ducats;
        if (ducats != null) chips.push(this.mpChip('ducats', '+' + ducats));
        else if (reward?.power) chips.push(this.mpChip(reward.power, '+' + reward.amount));
        return chips.join(' ');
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
        const rawRew = (typeof m.reward === 'string' ? m.reward : m.reward?.text) || m.rew || '';
        if (!this._isRu()) return { title: m.title || m.id || '', req: rawReq, rew: rawRew };
        const content = this._content();
        const entry = content && content.missions && content.missions[m.id];
        return {
            title: this.title(m.title || m.id || ''),
            req: (entry && entry[0]) ? entry[0] : rawReq,
            rew: (entry && entry[1]) ? entry[1] : rawRew,
        };
    },
    eventCard(id) {
        if (!id || typeof EU_DATA === 'undefined' || !EU_DATA.events || !Array.isArray(EU_DATA.events.cards)) return null;
        if (!this._eventCardMap) {
            this._eventCardMap = new Map();
            for (const c of EU_DATA.events.cards) if (c && c.id) this._eventCardMap.set(c.id, c);
        }
        return this._eventCardMap.get(id) || null;
    },
    // The placement instructions create these realms; their colour is NOT a
    // reference to the scenario's existing realm of that colour (§16.5 is).
    eventPlacementText(id, text, choice = '_') {
        if (!text) return '';
        const realm = { '158B:A': 'Naples', '102-2:B': 'Portugal', '106-2:_': 'Persia',
            '271B:_': 'Moldavia', '24A-2:_': 'the Netherlands', '260B:_': 'Portugal',
            '262B:A': 'Denmark', '262B:B': 'Sweden', '464B:A': 'Qing', '464B:B': 'Qing',
            '427-2:B': 'the newly independent realm', '457B:_': 'the United States' }[id + ':' + choice];
        if (realm) return text.replace(/(?:pink|blue|green|orange) (\[DNPR tokens?\])/gi, '$1 of ' + realm)
            .replace(/an (\[DNPR token\])/, 'a $1');
        if (id === '23A-3') return text.replace(/(›(?:Mughals|Bukhara|Kazakh)), (?:pink|green|blue)/g, '$1');
        if (id === '323-2' || id === '464B') return text.replace(/ as (?:pink|orange) \[DNPR tokens\]/, ' with [DNPR tokens]');
        if (id === '181B') return text.replace('as a green NPR hex', 'with an NPR hex');
        return text;
    },
    resolveEventText(eventId, rawText, optKey) {
        if (!rawText) return '';
        const s = String(rawText);
        if (!this._isRu()) {
            const card = this.eventCard(eventId), opt = card?.options?.find(o => o.text === s);
            return this.eventPlacementText(eventId, s, card?.text === s ? '_' : opt?.key || opt?.choice || optKey);
        }
        const card = this.eventCard(eventId);
        if (card) {
            const norm = v => String(v || '').replace(/^[›>⚑\s]+/, '').replace(/\s+/g, ' ').trim();
            const target = norm(s);
            if (card.text && norm(card.text) === target) {
                const loc = this.eventText(card);
                if (loc && loc !== card.text) return loc;
            }
            if (Array.isArray(card.options)) {
                for (const opt of card.options) {
                    const key = opt.key || opt.choice || '';
                    if (optKey && key && key === optKey && opt.text && norm(opt.text) === target) {
                        const loc = this.eventOption(eventId, opt);
                        if (loc && loc.text && loc.text !== opt.text) return loc.text;
                    }
                    if (opt.text && norm(opt.text) === target) {
                        const loc = this.eventOption(eventId, opt);
                        if (loc && loc.text && loc.text !== opt.text) return loc.text;
                    }
                    if (opt.title && norm(opt.title.replace(/^\[корона\]\s*/i, '')) === target) {
                        const loc = this.eventOption(eventId, opt);
                        if (loc && loc.title) return loc.title;
                    }
                }
            }
            if (card.title && norm(card.title) === target) return this.title(card.title);
        }
        return this.translateRulesText(s);
    },
    eventText(card) {
        if (!card) return '';
        if (this._isRu() && card.id) {
            const content = this._content();
            const entry = content && content.events && content.events[card.id + ':_'];
            if (entry && entry[1]) return entry[1];
        }
        return this.eventPlacementText(card.id, card.text);
    },
    eventOption(cardId, opt) {
        if (!opt) return { title: '', text: '' };
        const rawTitle = String(opt.title || '');
        const cleanTitle = rawTitle.replace(/^\[корона\]\s*/i, '');
        const rawText = this.eventPlacementText(cardId, opt.text, opt.key || opt.choice);
        if (!this._isRu()) return { title: cleanTitle, text: rawText };
        const content = this._content();
        const ev = content && content.events;
        const choice = opt.choice || opt.key || '';
        const entry = ev && (ev[cardId + ':' + rawTitle] || ev[cardId + ':' + cleanTitle] || ev[cardId + ':' + choice]);
        return {
            title: (entry && entry[0]) || this.title(cleanTitle) || cleanTitle,
            text: (entry && entry[1]) || rawText,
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
            economic: 'Экономика', expansion: 'Экспансия', politics: 'Политика', warfare: 'Война',
            draw: 'Добор', action: 'Действия', peace: 'Мир', income: 'Доход', cleanup: 'Конец раунда',
            adm: 'Управление', dip: 'Дипломатия', mil: 'Военное дело',
        };
        if (Object.hasOwn(unitMap, s)) return unitMap[s];
        if (Object.hasOwn(unitMap, s.toLowerCase())) return unitMap[s.toLowerCase()];
        return s;
    },
    /** One printed name or script word of a decision label, or '' when unknown. */
    _knownName(value) {
        const s = String(value || '').trim();
        if (!s) return '';
        if (s === 'DISTANT') return 'заморские владения';
        if (s === 'SARDINIA & CORSICA') return this.area('CORSICA & SARDINIA');
        const words = { diverse: 'Религиозное разнообразие', revolutionary: 'Революционная', shia: 'Шиизм', sunni: 'Суннизм',
            regular: 'регулярный', regulars: 'регулярные отряды', colony: 'колония', town: 'город', vassal: 'вассал',
            blue: 'синий', green: 'зелёный', pink: 'розовый', red: 'красный', yellow: 'жёлтый', orange: 'оранжевый', purple: 'фиолетовый', white: 'белый', black: 'чёрный' };
        if (Object.hasOwn(words, s)) return words[s];
        // Printed AREAS are the names in capitals.
        if (s.length > 2 && s === s.toUpperCase()) { const area = this.area(s); if (area !== s) return area; }
        if (!this._realmNames) {
            this._realmNames = Object.create(null);
            const rows = typeof EU_DATA !== 'undefined' && EU_DATA.realms && EU_DATA.realms.realms || [];
            for (const r of rows) this._realmNames[String(r.name || '').replace(/\*$/, '').trim()] = r.id;
        }
        const id = this._realmNames[s];
        if (id) { const realm = this.realm(id); if (realm && realm !== id && realm !== s) return realm; }
        for (const look of [this.entity(s), this.title(s)]) if (look && look !== s) return look;
        // characterName() spells out ANY Latin word, so only printed people go there.
        if (!this._people) {
            const data = typeof EU_DATA !== 'undefined' ? EU_DATA : {};
            this._people = new Set([...(data.cards?.cards || []).map(c => c.character?.name), ...(data.events?.cards || []).map(c => c.ruler?.name),
                ...(data.realms?.realms || []).flatMap(r => [r.setup, r.setup1618, r.setupDd].map(x => x?.ruler?.name))].filter(Boolean));
        }
        return this._people.has(s) ? this.characterName(s) : '';
    },
    /** Server decision labels quote the printed names («Вернуть кубик · ARAGON»,
     *  «Wien · Austria»): put the translated names there. Unknown words stay. */
    localizeNames(text) {
        const s = String(text || '');
        if (!this._isRu() || !/[A-Za-z]/.test(s)) return s;
        const run = /\p{Lu}[\p{L}\p{M}’'.\/-]*(?:\s+(?:(?:&|of|the|and|de|la|el|del|al)\s+)*\p{Lu}[\p{L}\p{M}’'.\/-]*)*/gu;
        return s.replace(/\bport:([^·;,]+)/g, (_, name) => 'порт ' + this.city(name.trim())).split(/( · |; |, |: )/).map(part => {
            const whole = part.trim();
            if (!/[A-Za-z]/.test(whole)) return part;
            const known = this._knownName(whole);
            if (known) return part.replace(whole, () => known);
            return part.replace(run, phrase => {
                if (!/[A-Za-z]/.test(phrase)) return phrase;
                // Longest known name first, left to right.
                const words = phrase.split(' '), out = [];
                for (let i = 0; i < words.length;) {
                    let hit = '', used = 1;
                    for (let n = words.length - i; n > 0 && !hit; n--) {
                        const raw = words.slice(i, i + n).join(' ');
                        hit = this._knownName(raw);
                        if (!hit && /\.$/.test(raw)) { const bare = this._knownName(raw.slice(0, -1)); if (bare) hit = bare + '.'; }
                        used = n;
                    }
                    out.push(hit || words[i]); i += hit ? used : 1;
                }
                return out.join(' ');
            });
        }).join('');
    },
    /** Convert compact English rule tokens inside dynamic server decision labels into [Token] placeholders or Russian. */
    translateRulesText(text) {
        if (!text) return '';
        let s = String(text);
        if (!this._isRu()) return s;
        const opNames = {
            exhaust: 'Ослабить резерв', unrest: 'Добавить беспорядки', rebels: 'Появление мятежников',
            gain: 'Получить', pay: 'Заплатить', influence: 'Добавить влияние', removeinfluence: 'Снять влияние',
            stability: 'Изменить стабильность', prestige: 'Изменить престиж', ducats: 'Дукаты',
            claim: 'Добавить претензию', core: 'Сделать щитовой', vassal: 'Вассалитет',
            ruler: 'Смена правителя', advisor: 'Советник', general: 'Генерал',
            botnoapplicableeffects: 'Без применимых эффектов',
        };
        const trimmed = s.trim();
        if (Object.hasOwn(opNames, trimmed.toLowerCase())) return opNames[trimmed.toLowerCase()];
        if (/^[a-z]+(?:;\s*[a-z]+)+$/i.test(trimmed)) {
            return trimmed.split(/;\s*/).map(tok => opNames[tok.toLowerCase()] || tok).join('; ');
        }
        // A printed title must be looked up whole, before its words are touched.
        if (/[ \/]/.test(trimmed) && !this._tokenSpec(trimmed)) { const known = this._knownName(trimmed); if (known) return known; }
        // Skip replacements inside existing [Tokens].
        const parts = s.split(/(\[[^\]]+\])/);
        for (let i = 0; i < parts.length; i += 2) {
            let p = parts[i];
            p = p.replace(/›([A-Z][A-Za-z -]{2,28})(?=\s+(?:must|loses|lose|gains|gain|pays|pay|may|adds|add|removes|remove|gets|get|discards|discard|takes|take|chooses|choose|receives|receive)\b)/g,
                (_, name) => '›' + this.entity(name.trim()))
                .replace(/\bForge Alliance\b/gi, 'Заключить союз')
                .replace(/\bNPR\s*\/\s*Rebels\b/gi, 'Малые державы / мятежники')
                .replace(/\bWhite Peace\b/gi, 'Белый мир')
                .replace(/\bAdministrative Power\b/gi, '[Administrative Power]')
                .replace(/\bDiplomatic Power\b/gi, '[Diplomatic Power]')
                .replace(/\bMilitary Power\b/gi, '[Military Power]')
                .replace(/\bMonarch Power\b/gi, '[Monarch Power]')
                .replace(/\bRoyal Marriages?\b/gi, '[Royal Marriage]')
                .replace(/\bKeep current ruler\b/gi, 'Сохранить текущего правителя')
                .replace(/\bThey then gain\b/gi, 'Затем они получают')
                .replace(/\bYou then gain\b/gi, 'Затем вы получаете')
                .replace(/\bYou gain\b/gi, 'Вы получаете')
                .replace(/\bYou lose\b/gi, 'Вы теряете')
                .replace(/\bYou pay\b/gi, 'Вы платите')
                .replace(/\bmust Exhaust\b/gi, 'должна ослабить')
                .replace(/\bExhaust\b/g, 'ослабить')
                .replace(/\bloses\b/g, 'теряет')
                .replace(/\bgains\b/g, 'получает')
                .replace(/\bor add\b/g, 'или добавить')
                .replace(/\band\b/g, 'и')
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
            parts[i] = this.localizeNames(p);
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
            'influence': ['influenceToken', 'dip', 'Влияние', 'Influence'],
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
            'trade nodes': ['globe', 'dip', 'Торговые узлы', 'Trade Nodes'],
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
        if (String(raw).trim().toLowerCase() === 'covert action; reaction') return this.tokenHtml('Covert Action') + ' ' + this.tokenHtml('Reaction');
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
            influence: ['influenceToken', 'dip', 'Влияние', 'Influence', 'influence'],
            colonists: ['colonist', 'adm', 'Колонисты', 'Colonists', 'colonists'],
            manpower: ['reserve', 'mil', 'Рекрутский резерв', 'Manpower', 'manpower'],
            mp: ['star', 'gold', 'Власть монарха', 'Monarch Power', 'monarchPower'],
            botpower: ['star', 'gold', 'Сила бота', 'Bot Power', 'botPower'],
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
    /** The cost-chip pass over ALREADY-escaped text: «2 DIP» / «11 дукатов»
     *  become icon chips. Shared by costHtml and rich(). */
    _costChips(s) {
        const kindMap = {
            ADM: 'adm', DIP: 'dip', MIL: 'mil', D: 'dip', M: 'mil', A: 'adm', MP: 'mp',
            'УПР': 'adm', 'ДИП': 'dip', 'ВОЕН': 'mil',
        };
        const rx = /([+\-−]?\d+)\s*(?:(ADM|DIP|MIL|MP)\b|(УПР|ДИП|ВОЕН)(?=\s|$|[,.;:·/)+])|([ADM])(?=\s*\/|\b)|(дукатов|дуката|дукат|дук\.?|д\.|[Dd]ucats?)(?=\s|$|[,.;:·/)+]))|\b(ADM|DIP|MIL)\b|(дукатов|дук\.)(?=\s|$|[,.;:·/)+])/g;
        return String(s).replace(rx, (m, n, mpLong, mpRu, mpShort, duc, bareMp, bareDuc) => {
            if (mpLong) return this.mpChip(kindMap[mpLong], n);
            if (mpRu) return this.mpChip(kindMap[mpRu], n);
            if (mpShort) return this.mpChip(kindMap[mpShort], n);
            if (duc) return this.mpChip('ducats', n);
            if (bareMp) return this.mpChip(kindMap[bareMp], '');
            if (bareDuc) return this.mpChip('ducats', '');
            return m;
        });
    },
    /** Render a cost object ({ adm, dip, mil, ducats }) or compact cost string as inline icon chips. */
    costHtml(spec) {
        if (spec == null || spec === '') return '';
        if (typeof spec === 'object') {
            const parts = [];
            for (const k of ['adm', 'dip', 'mil', 'mp', 'ducats', 'prestige', 'stability', 'manpower', 'influence', 'colonists']) {
                if (spec[k]) parts.push(this.mpChip(k, spec[k]));
            }
            return parts.length ? `<span class="eu-cost">${parts.join('')}</span>` : '';
        }
        return `<span class="eu-cost">${this._costChips(this.esc(String(spec)))}</span>`;
    },
    /** Escape and render rules text with bold/italic/underline, [Token] SVG icons, and interactive glossary/map links. */
    rich(text, opts = {}) {
        const raw = (Array.isArray(text) ? text.join('\n') : String(text || '')).replace(/⚑\s*/g, '');
        let s = this.esc(raw);
        s = s.replace(/&lt;u&gt;([\s\S]*?)&lt;\/u&gt;/gi, '<u>$1</u>');
        s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
        s = s.replace(/\*([^*\n]+)\*/g, '<em>$1</em>');
        s = s.replace(/\[([^\]]+)\]/g, (_, tok) => this.tokenHtml(tok.replace(/&#39;/g, "'").replace(/&quot;/g, '"')));
        // Icon-first costs: bare «2 DIP» / «11 дукатов» in any rich text become
        // chips, so no hint spells the powers as plain letters.
        s = this._costChips(s);
        if (!opts || opts.annotate !== false) {
            const G = this._glossary();
            if (G && G.annotateHtml) {
                s = G.annotateHtml(s, {
                    lang: this._isRu() ? 'ru' : 'en',
                    excludeTerm: opts && opts.excludeTerm,
                    map: opts && opts.map,
                    terms: opts && opts.terms,
                    areaFirst: !!(opts && opts.areaFirst),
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
    mortalityLabel(m) {
        if (!m) return '';
        const low = String(m).trim().toLowerCase();
        const ru = this._isRu();
        const map = {
            'крест': ['Крест ✚', 'Cross ✚'], 'cross': ['Крест ✚', 'Cross ✚'],
            'квадрат': ['Квадрат ■', 'Square ■'], 'square': ['Квадрат ■', 'Square ■'],
            'круг': ['Круг ●', 'Circle ●'], 'circle': ['Круг ●', 'Circle ●'],
            'звезда': ['Звезда ★', 'Star ★'], 'star': ['Звезда ★', 'Star ★'],
            'треугольник': ['Треугольник ▲', 'Triangle ▲'], 'triangle': ['Треугольник ▲', 'Triangle ▲'],
            'ромб': ['Ромб ◆', 'Diamond ◆'], 'diamond': ['Ромб ◆', 'Diamond ◆'],
            'щит': ['Щит ⛨', 'Shield ⛨'], 'shield': ['Щит ⛨', 'Shield ⛨'],
            'череп': ['Череп', 'Skull'], 'skull': ['Череп', 'Skull'],
        };
        const hit = map[low];
        return hit ? hit[ru ? 0 : 1] : String(m);
    },
    /** A mortality shape, matching the event symbol and accessible via the codex. */
    mortalityIcon(m) {
        if (!m) return '';
        const low = String(m).trim().toLowerCase();
        const paths = {
            cross: 'M7 1H17V7H23V17H17V23H7V17H1V7H7Z',
            square: 'M2 2H22V22H2Z',
            circle: 'M12 1A11 11 0 1 0 12 23A11 11 0 1 0 12 1Z',
            star: 'M12 0L15.4 7.8L24 8.4L17.5 14L19.5 23L12 18.4L4.5 23L6.5 14L0 8.4L8.6 7.8Z',
            triangle: 'M12 1L24 22H0Z',
            diamond: 'M12 0L24 12L12 24L0 12Z',
            shield: 'M3 2H21V12C21 17 17 21 12 24C7 21 3 17 3 12Z',
        };
        const aliases = { 'крест': 'cross', 'квадрат': 'square', 'круг': 'circle', 'звезда': 'star', 'треугольник': 'triangle', 'ромб': 'diamond', 'щит': 'shield', 'череп': 'skull' };
        const shape = aliases[low] || low;
        const label = (this._isRu() ? 'Смертность: ' : 'Mortality: ') + this.mortalityLabel(m);
        // Outline-only skull and mortality mark share one symbol. Scale the skull
        // to the largest practical size within each silhouette.
        const skull = 'M12 2C6.5 2 3 5.7 3 10.5C3 13.3 4.6 15.2 6.5 16.2V21H17.5V16.2C19.4 15.2 21 13.3 21 10.5C21 5.7 17.5 2 12 2Z M7 9.5A2 2 0 1 0 11 9.5A2 2 0 1 0 7 9.5Z M13 9.5A2 2 0 1 0 17 9.5A2 2 0 1 0 13 9.5Z M10 18H14 M12 16.5V19.5';
        const skullTransforms = {
            square: 'translate(2.4 2.4) scale(.8)', circle: 'translate(2.7 2.7) scale(.775)',
            cross: 'translate(4.2 3.6) scale(.65 .7)', star: 'translate(5.1 5) scale(.575)',
            triangle: 'translate(5.4 8.6) scale(.55)', diamond: 'translate(5.1 5) scale(.575)',
            shield: 'translate(3.6 3) scale(.7 .75)', skull: '',
        };
        const icon = paths[shape] || shape === 'skull'
            ? `<svg class="mortality-shape mortality-shape-${shape}" viewBox="-1 -1 26 26" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.15" stroke-linecap="round" stroke-linejoin="round">${paths[shape] ? `<path class="mortality-symbol" d="${paths[shape]}"/>` : ''}<path class="mortality-skull"${skullTransforms[shape] ? ` transform="${skullTransforms[shape]}"` : ''} d="${skull}"/></svg>` : this.esc(m);
        return `<span class="mortality-icon eu-tok has-term" data-term="mortality" data-codex-title="${this.esc(label)}" tabindex="0" role="button" aria-label="${this.esc(label)}">${icon}</span>`;
    },
    /** Battle dice as icons: "2 Cavalry Dice" → ⚄⚄ with the cavalry symbol;
     *  a roll result ('infantry' | 'infantry-double' | 'cavalry' | 'artillery' | 'blank')
     *  → one die face. Text stays in the title for screen readers. */
    diceHtml(d) {
        if (!d) return '';
        const s = String(d).trim();
        const m = /^(\d+)\s*(.*)$/.exec(s);
        const n = m ? Math.max(1, Math.min(6, Number(m[1]))) : 1;
        const kind = m ? m[2].toLowerCase() : s.toLowerCase();
        const unit = /cavalry/.test(kind) ? 'cavalry' : /artillery/.test(kind) ? 'artillery' : /infantry/.test(kind) ? 'infantry' : /naval|ship/.test(kind) ? 'ship' : /choice|any/.test(kind) ? 'help' : /white/.test(kind) ? 'help' : 'infantry';
        const face = `<i class="eu-die-face ${unit}">${this.icon('dieFrame')}${this.icon(unit)}</i>`;
        return `<span class="eu-dice-icons" title="${this.esc(this.diceLabel(s))}" aria-label="${this.esc(this.diceLabel(s))}">${face.repeat(n)}</span>`;
    },
    /** One rolled die as an icon face. */
    dieFace(result) {
        const r = String(result || 'blank');
        const unit = r === 'infantry-double' ? 'infantry' : r;
        const ru = this._isRu();
        const names = { infantry: ru ? 'пехота' : 'infantry', 'infantry-double': ru ? 'пехота ×2' : 'infantry ×2', cavalry: ru ? 'кавалерия' : 'cavalry', artillery: ru ? 'артиллерия' : 'artillery', blank: ru ? 'пусто' : 'blank' };
        return `<i class="eu-die-face roll ${this.esc(r)}" title="${this.esc(names[r] || r)}">${this.icon('dieFrame')}${r === 'blank' ? '' : this.icon(unit)}${r === 'infantry-double' ? '<b>×2</b>' : ''}</i>`;
    },
    diceLabel(d) {
        if (!d) return '';
        const s = String(d).trim();
        if (!this._isRu()) return s;
        const m = /^(\d+)\s*(.*)$/i.exec(s);
        const n = m ? Number(m[1]) : 1, kind = (m ? m[2] : s).toLowerCase();
        const unit = /cavalry/.test(kind) ? 'кавалерии' : /artillery/.test(kind) ? 'артиллерии'
            : /infantry/.test(kind) ? 'пехоты' : /choice|any/.test(kind) ? 'на выбор'
            : /white/.test(kind) ? 'белых' : '';
        const word = n % 10 === 1 && n % 100 !== 11 ? 'кубик' : n % 10 >= 2 && n % 10 <= 4 && !(n % 100 >= 12 && n % 100 <= 14) ? 'кубика' : 'кубиков';
        return `${n} ${word}${unit ? ' ' + unit : ''}`;
    },
    characterName(name) {
        if (!name || !this._isRu()) return String(name || '');
        // Printed Rulers have their conventional Russian names (a few setups
        // carry their whole printed line after a semicolon).
        const rulers = this._ru()?.rulers || {}, printed = String(name).split(';')[0].trim();
        if (Object.hasOwn(rulers, printed)) return rulers[printed];
        const names = {
            'Louis XVI': 'Людовик XVI', 'Louis XV': 'Людовик XV',
            'Privy Council': 'Тайный совет', 'Novus Rex': 'Новый правитель',
            'Albrecht Wallenstein': 'Альбрехт Валленштейн', 'Erasmus Roterodamus': 'Эразм Роттердамский',
            'Alexander Menshikov': 'Александр Меншиков', 'Andrey Kurbsky': 'Андрей Курбский',
            'Girolamo Savonarola': 'Джироламо Савонарола', 'Cesare Borgia': 'Чезаре Борджиа',
            'Jakob Fugger': 'Якоб Фуггер', 'Andrea Doria': 'Андреа Дориа',
            'Gjergj Skanderbeg': 'Георгий Скандербег', 'Vlad Dracula': 'Влад Дракула',
            'Francisco': 'Франсиско', 'Johannes': 'Иоганнес', 'Stephen': 'Стивен', 'Immanuel': 'Иммануил',
            'Simon': 'Симон', 'Maximilien': 'Максимильен', 'Henrietta Maria': 'Генриетта Мария', 'Marie': 'Мария',
            'Rembrandt': 'Рембрандт', 'Robert': 'Роберт', 'John': 'Джон', 'Baruch': 'Барух', 'Nikolaus': 'Николаус',
            'Galileo': 'Галилео', 'Curtis': 'Кёртис', 'Giancarlo': 'Джанкарло', 'Christiaan': 'Христиан', 'David': 'Давид',
            'Francis': 'Фрэнсис', 'François': 'Франсуа', 'Tomáš': 'Томаш', 'Jules': 'Жюль', 'Pierre': 'Пьер',
            'Leopold Wilhelm': 'Леопольд Вильгельм', 'Caterina': 'Катерина', 'James': 'Джеймс', 'Ferdinand': 'Фердинанд',
            'Isaac': 'Исаак', 'Maria Magdalena': 'Мария Магдалена', 'Thomas': 'Томас', 'Afonso': 'Афонсу', 'Martin': 'Мартин',
            'Izzet': 'Иззет', 'René': 'Рене', 'Corfitz': 'Корфиц', 'Henri': 'Анри', 'Vespasiano': 'Веспасиано',
            'Maria': 'Мария', 'Louis': 'Людовик', 'Edvin': 'Эдвин', 'Patrick': 'Патрик', 'Hernán': 'Эрнан', 'Jacques': 'Жак',
            'Joana': 'Жуана', 'Tieleman': 'Тилеман', 'Margarete': 'Маргарета', 'Alessio': 'Алессио', 'Peter': 'Пётр',
            'Geoffrey': 'Джеффри', 'Niccolò': 'Никколо', 'Philippe': 'Филипп', 'Pyotr': 'Пётр', 'Michael': 'Михаил',
            'Juan José': 'Хуан Хосе', 'Olivier': 'Оливье', 'Victor': 'Виктор', 'Nils': 'Нильс', 'Jeanne Antoinette': 'Жанна Антуанетта',
            'Pieter': 'Питер', 'Elisabeth': 'Елизавета', 'Barbara': 'Барбара', 'Walter': 'Уолтер', 'Roberto': 'Роберто',
            'Caroline': 'Каролина', 'Raimondo': 'Раймондо', 'Vlad': 'Влад', 'Gerhard': 'Герхард', 'Alexander': 'Александр',
            'Christopher': 'Кристофер', 'Ingmar': 'Ингмар', 'Urbain': 'Юрбен', 'Svante': 'Сванте', 'Karl Augustus': 'Карл Август',
            'Alessandro': 'Алессандро', 'Albert': 'Альберт', 'Gareth': 'Гарет', 'Armand': 'Арман', 'Guidobaldo': 'Гвидобальдо',
            'Eugene': 'Евгений', 'Martinus': 'Мартинус', 'Steven': 'Стивен', 'Quentin': 'Квентин', 'Horatio': 'Горацио',
            'Hüsayn': 'Хусейн', 'Abdullah': 'Абдулла', 'Carlo Francesco': 'Карло Франческо', 'Jonathan': 'Джонатан',
            'Brodie': 'Броди', 'Jan Amor': 'Ян Амор', 'Gustav': 'Густав',
        };
        if (names[name]) return names[name];
        // Preserve canonical spellings in state; translate common dynasty and
        // given names, and transliterate other components as a fallback.
        const words = { Henry:'Генрих', Edward:'Эдуард', Lancaster:'Ланкастер', Joan:'Хуан', Ferran:'Фердинанд', Ludwig:'Людвиг', Albrecht:'Альбрехт', Charles:'Карл',
            Lorenzo:'Лоренцо', Girolamo:'Джироламо', Ahmad:'Ахмад', Muhammad:'Мухаммад', Francesco:'Франческо',
            Wilhelm:'Вильгельм', Rudolf:'Рудольф', Carlos:'Карл', Cosimo:'Козимо', Ferdinando:'Фердинандо',
            Maximilian:'Максимилиан', Leopold:'Леопольд', Isabella:'Изабелла', Frederick:'Фридрих',
            James:'Яков', Mary:'Мария', Anne:'Анна', Louis:'Людовик', Marie:'Мария', Philippe:'Филипп',
            Peter:'Пётр', Alexander:'Александр', Christina:'Кристина', Christian:'Кристиан',
            Habsburg:'Габсбург', Habsbourg:'Габсбург', Habsburgo:'Габсбург', Stuart:'Стюарт',
            Wittelsbach:'Виттельсбах', Medici:'Медичи', Sforza:'Сфорца', Oldenburg:'Ольденбург',
            Valois:'Валуа', Bourgogne:'Бургундский', Trastámara:'Трастамара', Borgia:'Борджиа',
            de:'де', von:'фон', di:'ди', z:'из', Council:'совет' };
        const letters = {a:'а',b:'б',c:'к',d:'д',e:'е',f:'ф',g:'г',h:'х',i:'и',j:'й',k:'к',l:'л',m:'м',n:'н',o:'о',p:'п',q:'к',r:'р',s:'с',t:'т',u:'у',v:'в',w:'в',x:'кс',y:'и',z:'з'};
        return String(name).replace(/[\p{Script=Latin}]+/gu, word => {
            if (/^[IVX]+$/.test(word)) return word;
            if (words[word]) return words[word];
            if (names[word]) return names[word];
            return word.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ł/g, 'l').replace(/Ł/g, 'L').replace(/ı/g, 'i').replace(/ß/g, 'ss').replace(/æ/gi, 'ae').replace(/œ/gi, 'oe').replace(/ø/gi, 'o').replace(/đ/gi, 'd').replace(/ð/gi, 'd').replace(/þ/gi, 'th')
                .replace(/sh|ch|sch|th|ph|[A-Za-z]/gi, c => {
                    const x = ({ sch:'ш', sh:'ш', ch:'ч', th:'т', ph:'ф' })[c.toLowerCase()] || letters[c.toLowerCase()] || c;
                    return c[0] === c[0].toUpperCase() ? x[0].toUpperCase() + x.slice(1) : x;
                });
        });
    },
    secondaryTerm(key) {
        return { mortality: 'mortality', unrest: 'secondaryUnrest', native: 'secondaryNative', lostAtSea: 'secondaryLostAtSea',
            pirates: 'secondaryPirates', cardinal: 'secondaryCardinal', attrition: 'secondaryAttrition',
            disloyal: 'secondaryDisloyal', dnpr: 'secondaryDnpr', religious: 'secondaryReligious',
            revolution: 'secondaryRevolution', powerStruggle: 'secondaryPowerStruggle' }[key];
    },
    secondaryExplanation(symbol, cardId = null) {
        const entry = this._glossary()?.get(this.secondaryTerm(symbol));
        if (!entry) return '';
        const lang = this._isRu() ? 0 : 1, card = this.eventCard(cardId);
        return `<div class="secondary-explanation"><strong>${this.icon(entry.icon)} ${(lang ? 'Subsequent effect' : 'Последующий эффект')}: ${this.esc(entry.title[lang])}</strong>${card ? ` · ${this.esc(this.title(card.title))}` : ''}<p>${this.esc(entry.summary[lang])}</p></div>`;
    },
    eventSecondaryHtml(effects, dnprMap = null) {
        if (!effects) return '';
        const G = this._glossary(), lang = this._isRu() ? 0 : 1;
        const keys = effects.keys || [], order = effects.order || [...keys, ...(effects.mortality ? ['mortality'] : [])];
        const missing = lang ? 'no dynamic realm assigned' : 'динамическая держава не назначена';
        const symbols = order.map(key => {
            if (key === 'mortality') return this.mortalityIcon(effects.mortality);
            const id = this.secondaryTerm(key), entry = G?.get(id);
            if (!entry) return '';
            const groups = key === 'dnpr' ? (effects.colours || []).map(c => [].concat(dnprMap?.[c] || [])) : [];
            const name = r => this.realm(r);
            const names = groups.map((ids, i) => {
                const c = effects.colours[i], colour = lang ? c : c === 'violet' ? 'фиолетовый' : this._knownName(c) || c;
                return `${colour} — ${ids.length ? ids.map(name).join(', ') : missing}`;
            });
            const colorText = names.length ? ': ' + names.join('; ') : '';
            const refused = (effects.refused || []).some(r => (typeof r === 'string' ? r : r.symbol) === key);
            const label = (entry.title[lang] || entry.title[0]) + colorText + (refused ? ' · не поддерживается' : '');
            // Only actual recipients go beside the symbol. Explain unmatched colours
            // in the tooltip, never as if an adjacent named realm were absent.
            const recipients = [...new Set(groups.flat())];
            const dots = recipients.map(r => `${this.shield(r, 'event-effect-shield')}<span>${this.esc(name(r))}</span>`).join('')
                || (groups.length ? `<span>${lang ? 'No matching dynamic realm' : 'Нет подходящей динамической державы'}</span>` : '');
            return `<span class="event-effect eu-tok has-term${refused ? ' is-unsupported' : ''}" data-term="${this.esc(id)}" data-codex-title="${this.esc(label)}" tabindex="0" role="button" aria-label="${this.esc(label)}">${this.icon(entry.icon)}${dots}${refused ? '<i aria-hidden="true">!</i>' : ''}</span>`;
        }).join('');
        const label = this._isRu() ? 'Последующие эффекты:' : 'Subsequent effects:';
        const disabled = effects.enabled === false ? `<span class="event-effects-disabled">${this._isRu() ? 'отключены сценарием' : 'disabled by scenario'}</span>` : '';
        return `<section class="event-secondary"><span class="eu-term event-secondary-label" data-term="secondaryEffects" tabindex="0" role="button">${label}</span><span class="event-effect-icons">${symbols || '—'}</span>${disabled}</section>`;
    },
    characterSummary(ch) {
        if (!ch || !ch.name) return '';
        const sk = ch.skill || ch.skills || ch.abilities;
        if (sk && (sk.adm != null || sk.dip != null || sk.mil != null)) {
            return `${sk.adm ?? 0}/${sk.dip ?? 0}/${sk.mil ?? 0}`;
        }
        if (ch.kind === 'advisor') {
            const tp = ch.type ? this.deckLabel(ch.type, true) : '';
            const lvl = ch.skill != null ? `+${ch.skill} ` : '';
            return `${lvl}${tp}${ch.upkeep != null ? ` · ${ch.upkeep}д.` : ''}`.trim();
        }
        return '';
    },
    /** Render a compact inspectable card for a Ruler, Leader/General, or Advisor. */
    characterCardHtml(ch, opts = {}) {
        const ru = this._isRu();
        const label = opts.label || (ch && ch.kind === 'advisor' ? (ru ? 'Советник' : 'Advisor')
            : ch && ch.kind === 'leader' ? (ru ? 'Лидер / полководец' : 'Leader / General')
            : (ru ? 'Правитель' : 'Ruler'));
        if (!ch || !ch.name) {
            return `<div class="char-stat-card empty ${this.esc(opts.cls || '')}"><small class="char-role">${this.esc(label)}</small><b>${this.esc(opts.emptyText || (ru ? 'Не назначен' : 'None'))}</b></div>`;
        }
        const sk = ch.skill && typeof ch.skill === 'object' ? ch.skill : (ch.skills || ch.abilities || null);
        const cmp = opts.compare && (opts.compare.skill && typeof opts.compare.skill === 'object' ? opts.compare.skill : (opts.compare.skills || opts.compare.abilities || null));
        const deltaHtml = k => {
            if (!cmp || sk[k] == null || cmp[k] == null) return '';
            const d = Number(sk[k]) - Number(cmp[k]);
            if (!d) return '';
            return `<i class="char-delta ${d > 0 ? 'pos' : 'neg'}">${d > 0 ? '+' + d : d}</i>`;
        };
        const statsHtml = sk
            ? `<div class="char-skills">${['adm', 'dip', 'mil'].map(k => `<span class="char-skill-item">${this.mpChip(k, sk[k] ?? 0)}${deltaHtml(k)}</span>`).join('')}</div>`
            : ch.kind === 'advisor'
                ? `<div class="char-skills">${ch.type ? this.mpChip(String(ch.type).toLowerCase(), ch.skill != null ? '+' + ch.skill : '') : ''}${ch.upkeep != null ? this.mpChip('ducats', '−' + ch.upkeep) : ''}</div>`
                : '';
        const meta = [];
        // Internal advisor codes (e.g. mil2) are not player-facing labels.
        const dice = ch.dice || ch.battleDice;
        if (dice) meta.push(`<span class="char-meta-pill">${this.diceHtml(dice)} ${this.esc(this.diceLabel(dice))}</span>`);
        if (ch.kind === 'leader' && ch.appoint != null) meta.push(`<span class="char-meta-pill">${ru ? 'Назначение:' : 'Appoint:'} ${this.mpChip('mil', ch.appoint)}</span>`);
        if (ch.mortality) meta.push(this.mortalityIcon(ch.mortality));
        const ill = Number(ch.illHealth || ch.health || 0);
        if (ill > 0) meta.push(`<span class="char-meta-pill warn">${this.icon('skull')} ${ru ? 'Нездоровье:' : 'Ill health:'} ${ill}</span>`);
        if (ch.years) meta.push(`<span class="char-meta-pill muted">${this.esc(ch.years)}</span>`);
        if (ch.kind === 'leader' && sk && !opts.compact) {
            meta.push(`<span class="char-meta-note">${ru ? 'Как правитель при смене династии: навыки выше' : 'If crowned as ruler: skills above'}</span>`);
        }
        return `<div class="char-stat-card ${this.esc(opts.cls || '')}">
            <div class="char-stat-head"><small class="char-role">${this.esc(label)}</small><b>${this.esc(this.characterName(ch.name))}</b></div>
            ${statsHtml}
            ${meta.length ? `<div class="char-meta">${meta.join('')}</div>` : ''}
        </div>`;
    },
    areaInfluence(view, area) {
        if (!view || !area) return [];
        const up = String(area).toUpperCase();
        const mySeat = view.you && view.you.seat;
        const myId = mySeat != null && view.mats && view.mats[mySeat] ? view.mats[mySeat].id : null;
        const out = [];
        for (const mat of Object.values(view.mats || {})) {
            if (!mat || !mat.id) continue;
            let total = 0;
            for (const inf of mat.influence || []) {
                if (inf && inf.area && String(inf.area).toUpperCase() === up && Number(inf.value) > 0) total += Number(inf.value);
            }
            if (total > 0) out.push({ realm: mat.id, value: total, mine: mat.id === myId });
        }
        return out.sort((a, b) => (b.mine ? 1 : 0) - (a.mine ? 1 : 0) || b.value - a.value || a.realm.localeCompare(b.realm));
    },
    overlordOf(view, realmId) {
        if (!realmId) return null;
        const ovs = view && view.nprOverlords;
        if (ovs && Object.hasOwn(ovs, realmId)) return ovs[realmId] || null;
        for (const mat of Object.values((view && view.mats) || {})) {
            if (!mat || !mat.id) continue;
            if ((mat.vassals || []).some(v => v && (v === realmId || v.realm === realmId))) return mat.id;
        }
        if (typeof EU_DATA !== 'undefined' && EU_DATA.realms && Array.isArray(EU_DATA.realms.realms)) {
            const yr = (view && view.opts && view.opts.startYear) || 1444;
            const rec = EU_DATA.realms.realms.find(r => r.id === realmId);
            if (rec && rec['overlordId' + yr]) return rec['overlordId' + yr];
        }
        return null;
    },
    alliesOf(view, realmId) {
        if (!view || !realmId) return [];
        const set = new Set();
        const mats = Object.values(view.mats || {}).filter(Boolean);
        const own = mats.find(m => m.id === realmId);
        if (own) for (const a of own.alliances || []) if (a) set.add(typeof a === 'object' ? a.realm : a);
        for (const m of mats) {
            if (!m.id || m.id === realmId) continue;
            if ((m.alliances || []).some(a => (a && typeof a === 'object' ? a.realm : a) === realmId)) set.add(m.id);
        }
        const raw = view.nprAllies;
        if (Array.isArray(raw)) {
            for (const entry of raw) {
                if (!entry) continue;
                if (entry.realm === realmId && entry.bot) set.add(entry.bot);
                else if (entry.bot === realmId && entry.realm) set.add(entry.realm);
            }
        } else if (raw && typeof raw === 'object' && raw[realmId]) {
            const v = raw[realmId];
            set.add(typeof v === 'object' ? v.realm || v.bot : v);
        }
        return [...set].filter(Boolean);
    },
    /** The coats for one town plate: the overlord's shield large over the
     *  town's own small one — never the same shield twice. A vassal Town's
     *  row owner IS its overlord, so the small shield needs the town's own
     *  Realm (`status.vassalRealm`, the book owner) to read correctly. */
    shieldPair(owner, status) {
        if (!owner) return { big: null, small: null };
        const overlord = status && status.overlord;
        const vassal = status && status.vassalRealm;
        const big = overlord || owner;
        let small = vassal && vassal !== big ? vassal : (overlord && owner !== big ? owner : null);
        if (small === big) small = null;
        return { big, small };
    },
    cityStatus(view, provinceName, owner, row) {
        if (!view || !provinceName) return {};
        const mySeat = view.you && view.you.seat;
        const myId = mySeat != null && view.mats && view.mats[mySeat] ? view.mats[mySeat].id : null;
        const pLow = String(provinceName).toLowerCase();
        let tw = null;
        let twOverlord = null;
        for (const m of Object.values(view.mats || {})) {
            if (!m) continue;
            const hit = (m.towns || []).find(t => t && t.name && String(t.name).toLowerCase() === pLow);
            if (hit) { tw = hit; break; }
            const vhit = (m.vassals || []).find(t => t && t.name && String(t.name).toLowerCase() === pLow);
            if (vhit) { tw = vhit; twOverlord = m.id; break; }
        }
        const nprU = owner && view.nprUnrest && view.nprUnrest[owner];
        const hasNprUnrest = Array.isArray(nprU) && nprU.some(t => String(t).toLowerCase() === pLow);
        const overlordFound = twOverlord || (owner ? this.overlordOf(view, owner) : null);
        // A vassal Town passed with its effective owner (the overlord itself)
        // would otherwise read as its own vassal.
        const overlord = overlordFound && overlordFound !== owner ? overlordFound : null;
        const allies = owner ? this.alliesOf(view, owner) : [];
        const war = !!(owner && myId && owner !== myId && (
            ((view.diplo && view.diplo.wars) || []).some(w => w && !w.ended && ((w.attacker === myId && w.defender === owner) || (w.defender === myId && w.attacker === owner)))
            || ((view.npr && view.npr.enemies) || []).some(e => e && e.id === owner)
        ));
        return {
            war,
            occupiedBy: (row && row.occupiedBy) || (tw && tw.occupiedBy) || null,
            unrest: !!((row && row.unrest) || (tw && tw.unrest) || hasNprUnrest),
            rebel: !!((row && row.rebel) || (tw && tw.rebel)),
            overlord,
            vassalRealm: tw && twOverlord ? (tw.realm || tw.id) : null,
            allies,
            ally: allies.includes(myId) ? myId : (allies[0] || null),
            allyMine: !!(myId && allies.includes(myId)),
        };
    },
    /** Age III identities (§3): on from the third Age, or from the start on a
     *  1618-side Scenario — realm() and shield() read the 1618 table. */
    setSide1618(on) { this._side1618 = !!on; },
    shield(id, cls = '') {
        if (!this._shieldCache) this._shieldCache = new Map();
        const raw = String(id || '');
        const rn = this._side1618 && this.RENAME_1618?.[raw];
        const key = rn ? rn.shield : raw;
        let inner = this._shieldCache.get(key);
        if (!inner) {
            inner = this._buildShieldInner(key);
            this._shieldCache.set(key, inner);
        }
        return `<svg class="realm-shield ${cls}" viewBox="0 0 40 46" aria-hidden="true">${inner}</svg>`;
    },
    _buildShieldInner(id) {
        const S = 'M3 3h34v21c0 10-9 15-17 19C12 39 3 34 3 24V3Z';
        const frame = `<path d="${S}" fill="none" stroke="#d5bd84" stroke-width="1.35"/><path d="M5.5 5.5h29v18.2c0 8.4-7.2 12.6-14.5 16.2C12.7 36.3 5.5 32.1 5.5 23.7V5.5Z" fill="none" stroke="#ffffff" stroke-opacity=".18" stroke-width=".9"/>`;
        // Pre-clipped field divisions matching S without clipPath ID collisions.
        const div = {
            plain: () => '',
            pale: c => `<path d="M20 3h17v21c0 10-9 15-17 19V3Z" fill="${c}"/>`,
            fess: c => `<path d="M3 20h34v4c0 10-9 15-17 19C12 39 3 34 3 24v-4Z" fill="${c}"/>`,
            band: c => `<path d="M3 15h34v10c-.1.4-.2.8-.3 1H3.3c-.1-.2-.2-.6-.3-1V15Z" fill="${c}"/>`,
            chief: c => `<path d="M3 3h34v11H3V3Z" fill="${c}"/>`,
            quarter: c => `<path d="M20 3h17v17H20V3ZM3 20h17v23C12 39 3 34 3 24v-4Z" fill="${c}"/>`,
            bend: c => `<path d="M3 3h11l22.5 23.2C34 32 29.8 36 25.5 39L3 15V3Z" fill="${c}"/>`,
            chevron: c => `<path d="M3 26 20 13l17 13c-.8 3.2-2.2 5.9-4 8L20 23.5 7 34c-1.8-2.1-3.2-4.8-4-8Z" fill="${c}"/>`,
            cross: c => `<path d="M16 3h8v14h13v8H24v16.1l-4 1.9-4-1.9V25H3v-8h13V3Z" fill="${c}"/>`,
            saltire: c => `<path d="M3 3h7l10 12 10-12h7v5.5L25.5 21 36 30.8c-1.5 2.5-3.4 4.6-5.5 6.3L20 26.8 9.5 37.1c-2.1-1.7-4-3.8-5.5-6.3L14.5 21 3 8.5V3Z" fill="${c}"/>`,
            paly: c => `<path d="M9.8 3h6.8v37.8c-2.6-1.4-4.9-3-6.8-5V3Zm13.6 0h6.8v32.8c-1.9 2-4.2 3.6-6.8 5V3Z" fill="${c}"/>`,
            barry: c => `<path d="M3 9h34v5H3V9Zm0 10h34v5H3v-5Zm2 10h30c-1.4 2-3.1 3.7-5 5H10c-1.9-1.3-3.6-3-5-5Z" fill="${c}"/>`,
            pile: c => `<path d="M5 3h30L20 39 5 3Z" fill="${c}"/>`,
            nordic: c => `<path d="M12.5 3h6.5v14h18v7H19v18.4c-2.3-1-4.5-2.2-6.5-3.7V24H3v-7h9.5V3Z" fill="${c}"/>`,
        };
        const ch = {
            none: '',
            lily: '<path d="M20 9c-4.5 4.6-3.6 8.4-.9 11.4-5.6-6.4-11.2-1.8-5.6 2.8l4.6.9L16.3 29h7.4l-1.8-4.9 4.6-.9c5.6-4.6 0-9.2-5.6-2.8 2.7-3 3.6-6.8-.9-11.4Z"/>',
            lions3: '<path d="m11 10 5 1.8 9-.9 3 1.9-2 2.9H14l-3-2.9Zm0 7.8 5 1.8 9-.9 3 1.9-2 2.9H14l-3-2.9Zm0 7.8 5 1.8 9-.9 3 1.9-2 2.9H14l-3-2.9Z"/>',
            lion: '<path d="M16 10c2.5-1.5 5.8-.5 6.5 2 2-.2 3.8 1.2 3.6 3.2-.2 1.8-1.6 3-3.1 3.4l2.2 4.6 3.3 1.3-1.4 2.4-4.2-1.5-2.4-4-2 4.4 2.6 3.5-2.6 1.4-3.3-4.3-2.7 3.8-2.4-1.6 3.2-4.8-1.4-3.6-2.8 1.5-.9-2.2 3.5-2.2c-.3-2.8 1.1-5.8 3.3-6.9Z"/>',
            eagle: '<path d="M20 8l2 2.5-1.5 1.5 1.5 1.8c3.6-2.2 7.5-3 10-1.8-1.2 2.2-3 4.2-5.4 5.5 1.8.8 3.2 2 3.8 3.5-2.8.4-5.2-.2-7.2-1.4l-.8 4.4 3.6 4.2-2.2 1.5-3.8-3.2-3.8 3.2-2.2-1.5 3.6-4.2-.8-4.4c-2 1.2-4.4 1.8-7.2 1.4.6-1.5 2-2.7 3.8-3.5-2.4-1.3-4.2-3.3-5.4-5.5 2.5-1.2 6.4-.4 10 1.8l1.5-1.8L18 10.5 20 8Z"/>',
            tower: '<path d="M11 30V13h4v3.5h3V10h4v6.5h3V13h4v17h-7v-7h-4v7h-7Z"/>',
            crescent: '<path d="M24.5 11.5a9.6 9.6 0 1 0 0 17.5 8.5 8.5 0 1 1 0-17.5Z"/><path d="m27.6 14.5 1.2 3.5h3.7l-3 2.2 1.1 3.5-3-2.2-3 2.2 1.1-3.5-3-2.2h3.7Z"/>',
            crown: '<path d="M9 28 7.5 15l6.8 5L20 11l5.7 9 6.8-5L31 28H9Zm1.5 2.5h19v2.6h-19v-2.6Z"/>',
            crowns3: '<path d="M10 19l-1-6 3 2.4L14.5 11l2.5 4.4L20 13l-1 6h-9Zm11 0-1-6 3 2.4L25.5 11l2.5 4.4L31 13l-1 6h-9Zm-5.5 12-1-6 3 2.4L20 23l2.5 4.4L25.5 25l-1 6h-9Z"/>',
            crossP: '<path d="M15 9h10l-2.8 8.5L30.5 15v10l-8.3-2.5L25 31H15l2.8-8.5L9.5 25V15l8.3 2.5L15 9Z"/>',
            keys: '<path d="M14 11a4.5 4.5 0 1 0 3.2 7.6L26 27.5l2.2-2.2-1.8-1.8 1.8-1.8-2.2-2.2-1.8 1.8-5-5A4.5 4.5 0 0 0 14 11Zm12 0a4.5 4.5 0 0 1 2.2 8.4l-9.4 9.4-2.2-2.2 9.4-9.4A4.5 4.5 0 0 1 26 11Z"/>',
            anchor: '<path d="M20 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6Zm-1.5 6v12.8c-3-.6-5.2-2.6-6-5.3l-2.8.8C10.9 28 15 31 20 31s9.1-3 10.3-7.7l-2.8-.8c-.8 2.7-3 4.7-6 5.3V15h4.5v-2.5h-12V15h4.5Z"/>',
            swords: '<path d="m11 10 16 16 2.5-1.5 1 2.2-3 1.8 1.8 2.8-2.2 1.2-1.8-2.8-2.6 1.6-1-2.2 2.2-1.3-15.2-15.2L11 10Zm18 0-16 16-2.5-1.5-1 2.2 3 1.8-1.8 2.8 2.2 1.2 1.8-2.8 2.6 1.6 1-2.2-2.2-1.3 15.2-15.2L29 10Z"/>',
            wheel: '<path d="M20 9.5A10.5 10.5 0 1 0 30.5 20 10.5 10.5 0 0 0 20 9.5Zm0 3.2a7.3 7.3 0 0 1 6.7 4.4l-5.2 1.6V13a6.5 6.5 0 0 0-3 0v5.7l-5.2-1.6a7.3 7.3 0 0 1 6.7-4.4Zm-6.7 10.2 5.2-1.6V27a7.3 7.3 0 0 1-5.2-4.1Zm8.2 4.1v-5.7l5.2 1.6a7.3 7.3 0 0 1-5.2 4.1Z"/>',
            rose: '<circle cx="20" cy="13" r="4"/><circle cx="26.5" cy="18" r="4"/><circle cx="24" cy="25.8" r="4"/><circle cx="16" cy="25.8" r="4"/><circle cx="13.5" cy="18" r="4"/><circle cx="20" cy="20" r="3" fill="#2a241b"/>',
            balls5: '<circle cx="20" cy="11.5" r="2.8"/><circle cx="13.5" cy="19.5" r="2.8"/><circle cx="20" cy="19.5" r="2.8"/><circle cx="26.5" cy="19.5" r="2.8"/><circle cx="20" cy="27.5" r="2.8"/>',
            sun: '<circle cx="20" cy="20" r="5.5"/><path d="M20 8v5m0 14v5M8 20h5m14 0h5m-3.5-8.5-3.5 3.5m-10 10-3.5 3.5m0-17 3.5 3.5m10 10 3.5 3.5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
            stag: '<path d="M20 12v17m-6-13 6 4 6-4m-8-4 2 4-4 1m16-5-2 4 4 1m-9 10-3 3m9 0-3-3" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
            axe: '<path d="M18.5 9h3v22h-3V9Zm3 2c4.8.2 7.5 3 7.5 6.8s-2.7 6.5-7.5 6.8V11Zm-3 3c-2.5.4-4 1.7-4 3.8s1.5 3.4 4 3.8V14Z"/>',
            bell: '<path d="M20 9a1.8 1.8 0 0 1 1.8 1.8v.6c4 .9 6.2 4.3 6.2 8.8v4.3l2.2 2.2v1.3H9.8v-1.3l2.2-2.2v-4.3c0-4.5 2.2-7.9 6.2-8.8v-.6A1.8 1.8 0 0 1 20 9Zm-2.5 20.5h5a2.5 2.5 0 0 1-5 0Z"/>',
            star8: '<path d="M20 8l2.5 7.5L30 13l-4.5 6.5L32 24l-7.8.5L26 32l-6-4.8L14 32l1.8-7.5L8 24l6.5-4.5L10 13l7.5 2.5L20 8Z"/>',
            diamond3: '<path d="M14 11l4 5-4 5-4-5 4-5Zm12 0 4 5-4 5-4-5 4-5Zm-6 10 4 5-4 5-4-5 4-5Z"/>',
            boar: '<path d="M10 21c1-5 5-8 10-8s9 3 10 8l-2 3-4-1-2 5h-4l-2-5-4 1-2-3Zm5-2.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Zm10 0a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Z"/>',
            swiss: '<path d="M16.5 10.5h7v6h6v7h-6v6h-7v-6h-6v-7h6v-6Z"/>',
        };
        const make = (bg, dv, dvCol, cg, cgCol) =>
            `<path d="${S}" fill="${bg}"/>${dv && dv !== 'plain' && div[dv] ? div[dv](dvCol) : ''}${cg && ch[cg] ? `<g fill="${cgCol}" color="${cgCol}">${ch[cg]}</g>` : ''}${frame}`;
        const gold = '#f0d484', silver = '#f5f0e2', red = '#9c2c27', blue = '#244e82', green = '#245e3b', black = '#282b30', purple = '#5d2f66', teal = '#1e5c63', brown = '#7a4522', orange = '#b05d22';
        const known = {
            france: make(blue, 'plain', '', 'lily', gold),
            england: make(red, 'plain', '', 'lions3', gold),
            'great-britain': make(blue, 'saltire', red, 'crossP', silver),
            austria: make('#a33a35', 'band', silver, 'none', ''),
            ottomans: make('#a62a24', 'plain', '', 'crescent', gold),
            castile: make('#8f2629', 'plain', '', 'tower', gold),
            aragon: make(gold, 'paly', red, 'none', ''),
            spain: make(red, 'quarter', gold, 'tower', silver),
            portugal: make(silver, 'plain', '', 'balls5', blue),
            poland: make('#a82e34', 'plain', '', 'eagle', silver),
            lithuania: make('#7d2332', 'plain', '', 'swords', silver),
            muscovy: make('#3c6342', 'plain', '', 'swords', gold),
            russia: make(gold, 'plain', '', 'eagle', black),
            denmark: make('#9e2525', 'nordic', silver, 'none', ''),
            sweden: make('#22528c', 'nordic', gold, 'crowns3', gold),
            norway: make('#9c2929', 'nordic', blue, 'axe', gold),
            venice: make('#2d6b7d', 'plain', '', 'lion', gold),
            bohemia: make('#9c3232', 'plain', '', 'lion', silver),
            hungary: make(red, 'barry', silver, 'crossP', gold),
            burgundy: make('#6e1f2f', 'saltire', gold, 'none', ''),
            mamluks: make('#a8872c', 'plain', '', 'crescent', silver),
            'papal-states': make(gold, 'pale', silver, 'keys', red),
            'the-papal-state': make(gold, 'pale', silver, 'keys', red),
            papal: make(gold, 'pale', silver, 'keys', red),
            scotland: make('#214f8a', 'saltire', silver, 'none', ''),
            brandenburg: make(silver, 'plain', '', 'eagle', red),
            prussia: make(silver, 'plain', '', 'eagle', black),
            netherlands: make('#b55c1d', 'plain', '', 'lion', gold),
            holland: make(gold, 'plain', '', 'lion', red),
            genoa: make(silver, 'cross', red, 'none', ''),
            milan: make(silver, 'quarter', gold, 'eagle', black),
            naples: make(blue, 'pale', gold, 'lily', gold),
            florence: make(silver, 'plain', '', 'lily', red),
            tuscany: make(gold, 'plain', '', 'balls5', red),
            savoy: make(red, 'cross', silver, 'none', ''),
            bavaria: make(silver, 'quarter', '#3070b0', 'diamond3', '#3070b0'),
            saxony: make(black, 'barry', gold, 'none', ''),
            switzerland: make(red, 'plain', '', 'swiss', silver),
            'teutonic-order': make(silver, 'cross', black, 'none', ''),
            'livonian-order': make(silver, 'plain', '', 'crossP', black),
            novgorod: make('#2f6e49', 'chief', silver, 'bell', gold),
            byzantium: make(purple, 'cross', gold, 'none', ''),
            granada: make('#9c2d38', 'chief', green, 'crescent', gold),
            morocco: make('#8f2424', 'plain', '', 'star8', green),
            tunis: make(red, 'plain', '', 'crescent', silver),
            timurids: make('#611e24', 'plain', '', 'balls5', gold),
            persia: make(green, 'plain', '', 'lion', gold),
            serbia: make(red, 'cross', silver, 'eagle', silver),
            wallachia: make(blue, 'fess', gold, 'eagle', black),
            moldavia: make(red, 'pale', blue, 'boar', gold),
            crimea: make('#2c6b66', 'plain', '', 'axe', gold),
            brittany: make(silver, 'plain', '', 'diamond3', black),
            provence: make(blue, 'barry', red, 'lily', gold),
            navarra: make(red, 'plain', '', 'wheel', gold),
            georgia: make(silver, 'cross', red, 'crossP', red),
            knights: make(red, 'plain', '', 'crossP', silver),
            'the-knights': make(red, 'plain', '', 'crossP', silver),
            albania: make('#8f1d22', 'plain', '', 'eagle', black),
            bosnia: make(blue, 'bend', silver, 'lily', gold),
            ming: make('#9c3b1e', 'plain', '', 'sun', gold),
            ethiopia: make(green, 'fess', red, 'lion', gold),
            'golden-horde': make(brown, 'plain', '', 'crescent', gold),
            'great-horde': make(brown, 'plain', '', 'crescent', gold),
            'aq-qoyunlu': make('#29587a', 'plain', '', 'boar', silver),
            'qara-qoyunlu': make(black, 'plain', '', 'boar', gold),
            // §3 1618 sides with no printed Realm spec of their own (the parts
            // exist: Spain's quarter, the crescent, the PLC pale).
            'spain-ii': make(gold, 'quarter', red, 'tower', silver),
            'ottomans-i': make('#2e6b3e', 'plain', '', 'crescent', gold),
            'ottomans-ii': make('#a62a24', 'plain', '', 'crescent', silver),
            'polish-lithuania': make('#a82e34', 'pale', silver, 'eagle', red),
        };
        if (Object.hasOwn(known, id)) return known[id];
        if (typeof id === 'string' && id.startsWith('dnpr-') && Object.hasOwn(known, id.slice(5))) return known[id.slice(5)];
        // Deterministic rule-of-tincture medieval coat of arms for every remaining NPR.
        const h1 = this._hash(id);
        const h2 = this._hash(id + ':heraldry');
        const enamels = ['#962b26', '#244d7d', '#245c3a', '#292d33', '#5c2f66', '#1e5b63', '#7d4420', '#70263e', '#2d3b75', '#8f541d', '#345c4c', '#6e3226'];
        const metals = ['#f0d684', '#f4efe1'];
        const divKeys = ['plain', 'pale', 'fess', 'band', 'chief', 'quarter', 'bend', 'chevron', 'cross', 'saltire', 'paly', 'barry', 'pile'];
        const cgKeys = ['eagle', 'lion', 'tower', 'crown', 'crossP', 'lily', 'crescent', 'keys', 'anchor', 'swords', 'wheel', 'rose', 'balls5', 'sun', 'stag', 'axe', 'bell', 'star8', 'diamond3', 'boar'];
        const invert = (h1 & 1) === 1;
        const e1 = enamels[(h1 >>> 1) % enamels.length];
        const e2 = enamels[((h1 >>> 1) + 1 + ((h1 >>> 5) % (enamels.length - 1))) % enamels.length];
        const m1 = metals[(h1 >>> 9) % metals.length];
        const m2 = metals[1 - ((h1 >>> 9) % metals.length)];
        const dv = divKeys[(h1 >>> 10) % divKeys.length];
        const cg = (dv === 'paly' || dv === 'barry' || dv === 'quarter') && (h2 & 3) === 0 ? 'none' : cgKeys[(h2 >>> 2) % cgKeys.length];
        const bg = invert ? m1 : e1;
        const dvCol = dv === 'plain' ? '' : (invert ? e1 : ((h2 >>> 7) & 1 ? m1 : e2));
        const cgCol = invert ? e2 : (dvCol === m1 ? m2 : m1);
        return make(bg, dv, dvCol, cg, cgCol);
    },
};
if (typeof module !== 'undefined') module.exports = EUPresentation;
