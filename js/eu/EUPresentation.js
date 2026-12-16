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
    religion(faith) {
        const key = String(faith || '').toLowerCase();
        return Object.hasOwn(this.religions, key) ? this.religions[key] : this.religions.unknown;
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
    decks: { ADM: ['Управление', 'crown', '#4e745d'], DIP: ['Дипломатия', 'quill', '#4b7187'], MIL: ['Военное дело', 'swords', '#995c51'] },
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
    },
    icon(name, cls = '') {
        return `<svg class="eu-icon ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${this.paths[name] || this.paths.flag}</svg>`;
    },
    esc(value) { return String(value == null ? '' : value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]); },
    realm(id) {
        const r = this.realms[id];
        if (r) return r[0];
        const original = typeof EU_DATA !== 'undefined' && EU_DATA.realms.realms.find(item => item.id === id);
        return original ? String(original.name).replace(/\*/g, '') : id || 'Независимая';
    },
    color(id) {
        const r = this.realms[id];
        if (r) return r[1];
        let n = 0; for (const ch of id || '') n = ((n * 31) + ch.charCodeAt(0)) >>> 0;
        return ['#9a9e88', '#a5a68d', '#9eaa99', '#b1a08c', '#a4988e', '#97a1a0', '#aaa38d'][n % 7];
    },
    owner(row) { return row && (row.owner === 'npr' ? row.npr : row.owner) || null; },
    title(text) { return this.titles[text] || text; },
    city(name) { return this.cities[name] || name; },
    art(card) { return typeof EU_CARD_ART !== 'undefined' && EU_CARD_ART[card.title] || null; },
    plain(text) { return (Array.isArray(text) ? text.join('\n') : String(text || '')).replace(/\*\*|\\\*/g, '').replace(/\*/g, ''); },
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
