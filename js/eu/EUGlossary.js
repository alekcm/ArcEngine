// EUGlossary.js — interactive mechanic cheat-sheet, 0.5-second hover tooltip data,
// and linear-time text annotator for game terms and clickable map links.
// Contains no game state or rule execution; server remains authoritative.
/** @satisfies {Record<string, any>} */
const EUGlossary = {
    /** Map [Token] labels (lowercased) to glossary entry IDs. */
    tokenToTerm: {
        'administrative power': 'adm',
        'diplomatic power': 'dip',
        'military power': 'mil',
        'monarch power': 'monarchPower',
        'bot power': 'botPower',
        'ducat': 'ducats', 'ducats': 'ducats',
        'prestige': 'prestige', '1 prestige': 'prestige', '2 prestige': 'prestige', '3 prestige': 'prestige', '5 prestige': 'prestige',
        'stability': 'stability',
        'manpower': 'manpower',
        'unrest': 'unrest',
        'town': 'town', 'towns': 'town',
        'vassal': 'vassal', 'vassals': 'vassal', 'vassal token': 'vassal', 'vassal tokens': 'vassal',
        'influence': 'influence', 'cube': 'influence',
        'claim': 'claim', 'claims': 'claim', 'claim token': 'claim', 'claim tokens': 'claim',
        'core': 'core', 'core token': 'core', 'core tokens': 'core',
        'alliance': 'alliance', 'alliances': 'alliance', 'allies': 'alliance',
        'royal marriage': 'marriage', 'royal marriages': 'marriage', 'royal marriage token': 'marriage', 'royal marriage tokens': 'marriage',
        'disputed succession': 'disputedSuccession',
        'infantry': 'infantry', 'double infantry': 'infantry',
        'cavalry': 'cavalry',
        'artillery': 'artillery', 'artillery hit': 'artillery',
        '2 artillery dice': 'battleDice', '2 infantry dice, 1 cavalry die': 'battleDice', '3 battle dice of your choice': 'battleDice',
        'cardinal': 'cardinal', 'cardinals': 'cardinal',
        'colonist': 'colonist', 'colonists': 'colonist',
        'interest': 'loan', 'interest token': 'loan', 'interest tokens': 'loan',
        'trade node': 'tradeNode', 'trade nodes': 'tradeNode', 'trade power': 'tradePower',
        'merchant': 'merchant', 'merchants': 'merchant',
        'religion token': 'stateReligion',
        'imperial authority': 'imperialAuthority',
        'battleground': 'battleground',
        'fortresses': 'fortress',
        'blockade token': 'blockade',
        'dnpr token': 'npr', 'dnpr tokens': 'npr',
        'elector token': 'elector',
        'not hre': 'notHre', 'not hre token': 'notHre', 'not hre tokens': 'notHre',
        'revolutionary token': 'revolution', 'revolutionary tokens': 'revolution',
        'ill health': 'illHealth', 'ill health token': 'illHealth',
        'rebel town': 'rebels', 'rebel towns': 'rebels', 'rebel unit': 'rebels', 'rebel units': 'rebels',
        'battle action': 'battleAction',
        'covert action': 'covertAction',
        'reaction': 'reaction',
        'covert action; reaction': 'covertAction',
        'action': 'actionCard', 'action card': 'actionCard',
        'protestant/counter-reformed token': 'protestant',
        'skull': 'illHealth',
        'корона': 'event',
        'пиктограмма «куб со звездой»': 'influence',
        'пиктограмма «скрещённые молотки/топоры»': 'mil',
        'пиктограмма «три короны»': 'monarchPower',
        'ship': 'ships', 'ships': 'ships',
        'light ship': 'lightShip', 'light ships': 'lightShip',
        'heavy ship': 'heavyShip', 'heavy ships': 'heavyShip',
        'galley': 'galley', 'galleys': 'galley',
    },

    /** Aliases mapping action/UI identifiers to glossary entries. */
    aliases: {
        'act.stability': 'stability',
        'act.loans': 'loan',
        'act.influence': 'influence',
        'act.fabricate': 'claim',
        'act.core': 'core',
        'act.marriage': 'marriage',
        'act.alliance': 'alliance',
        'act.religion': 'stateReligion',
        'act.court': 'advisor',
        'act.ideas': 'idea',
        'act.diplo': 'diplomacy',
        'act.refreshMp': 'manpower',
        'ducat': 'ducats',
        'mp': 'monarchPower',
        'trade': 'act.trade',
        'peace': 'act.peace',
        'siege': 'act.siege',
        'convert': 'act.convert',
        'colonize': 'act.colonize',
    },

    /**
     * Mechanic reference entries. Text strings stay inside single quotes for
     * eu-guard compatibility; numbers match EURulesData.js and board rules.
     */
    entries: {
        basicIdea: {
            icon: 'book', tone: 'neutral', cat: ['Идея', 'Idea'],
            title: ['Базовая идея', 'Basic Idea'],
            summary: ['Одна из начальных идей на общем столе. В начале игры обычно доступна одна базовая идея каждого типа; остальные идеи не базовые.', 'One of the starting ideas on the shared display. Normally one basic idea of each type is available at the start.'],
            rules: [], related: ['idea', 'act.ideas'],
        },
        activity: {
            icon: 'book', tone: 'neutral', cat: ['Журнал', 'Journal'],
            title: ['Игровое действие', 'Game action'],
            summary: ['Запись сообщает о действии или изменении на столе. Подробности доступны в журнале.', 'This notice reports an action or a change on the table. Details are available in the journal.'],
            rules: [], related: ['event', 'act.catalog'],
        },
        // ── Resources & monarch power ────────────────────────────────────────
        adm: {
            icon: 'crown', tone: 'adm', cat: ['Ресурс', 'Resource'],
            title: ['Административная власть', 'Administrative Power'],
            summary: ['Очки управления государством. Отображаются зелёной короной в правом верхнем углу.', 'Points used to govern your realm, shown by the green crown in the top-right bar.'],
            rules: [
                ['Тратится на повышение стабильности, обращение областей, колонизацию, идеи и административные карты.', 'Spent on raising stability, converting areas, colonizing, ideas, and admin cards.'],
                ['Максимум — 10. Излишек сверх предела в фазе дохода сгорает.', 'Capped at 10; excess gained during Income is lost.'],
            ],
            related: ['monarchPower', 'stability', 'act.convert', 'act.colonize'],
        },
        dip: {
            icon: 'quill', tone: 'dip', cat: ['Ресурс', 'Resource'],
            title: ['Дипломатическая власть', 'Diplomatic Power'],
            summary: ['Очки дипломатии, торговли и влияния. Отображаются синим пером в правом верхнем углу.', 'Points for diplomacy, trade, and influence, shown by the blue quill in the top-right bar.'],
            rules: [
                ['Тратится на размещение влияния, торговлю, браки, союзы, фабрикацию претензий и дипломатические карты.', 'Spent on placing influence, trading, marriages, alliances, claims, and diplomatic cards.'],
                ['Максимум — 10. Излишек сверх предела в фазе дохода сгорает.', 'Capped at 10; excess gained during Income is lost.'],
            ],
            related: ['monarchPower', 'act.trade', 'influence', 'claim'],
        },
        mil: {
            icon: 'swords', tone: 'mil', cat: ['Ресурс', 'Resource'],
            title: ['Военная власть', 'Military Power'],
            summary: ['Очки ведения войны и командования. Отображаются красными мечами в правом верхнем углу.', 'Points for warfare and command, shown by the crossed swords in the top-right bar.'],
            rules: [
                ['Тратится на марш армий, поход флота, набор войск, осаду, объявление войны, восстановление резерва и назначение полководцев.', 'Spent on marching, sailing, recruiting, sieges, declaring war, refreshing manpower, and appointing leaders.'],
                ['Максимум — 10. Пополняется в фазе дохода по навыку правителя и советника.', 'Capped at 10. Refilled in Income based on your ruler and advisor skill.'],
            ],
            related: ['monarchPower', 'act.move', 'act.recruit', 'manpower'],
        },
        monarchPower: {
            icon: 'star', tone: 'gold', cat: ['Ресурс', 'Resource'],
            title: ['Власть монарха', 'Monarch Power'],
            summary: ['Любой из трёх видов очков правителя: управление, дипломатия или военное дело.', 'Any of the three monarch pools: Administrative, Diplomatic, or Military.'],
            rules: [
                ['Когда карта просит «власть монарха», вы сами выбираете, из какого типа её взять или заплатить.', 'When a card references Monarch Power, you choose which of the three types to gain or spend.'],
                ['Стабильность +3 даёт +2 дополнительных очка в доход; стабильность −3 отнимает 1.', 'At +3 stability you gain 2 bonus points in Income; at −3 you lose 1.'],
            ],
            related: ['adm', 'dip', 'mil', 'stability'],
        },
        ducats: {
            icon: 'coin', tone: 'ducat', cat: ['Ресурс', 'Resource'],
            title: ['Дукаты (казна)', 'Ducats (Treasury)'],
            summary: ['Основная валюта игры. Нужны для оплаты карт, найма и содержания войск, флота и советников.', 'The primary currency. Pays for keeping cards, recruiting, and upkeep of armies, navies, and advisors.'],
            rules: [
                ['Приходят из налогов городов и вассалов, торговли и премии за ранний пас.', 'Earned from town and vassal taxes, trade, and early-pass bonuses.'],
                ['Если в казне накапливается 50+ дукатов, в фазе дохода появляется коррупция (штраф властью монарха: 1 за 50–59, 2 за 60–69, и далее +1 за каждые 10).', 'Holding 50+ ducats triggers corruption in Income (1 monarch power at 50–59, 2 at 60–69, +1 per extra 10).'],
            ],
            related: ['tax', 'loan', 'act.trade', 'act.collect'],
        },
        prestige: {
            icon: 'laurel', tone: 'prestige', cat: ['Победа', 'Victory'],
            title: ['Престиж', 'Prestige'],
            summary: ['Очки победы кампании. Побеждает держава, набравшая больше всего престижа к концу партии.', 'Victory points. The realm with the most prestige at the end of the campaign wins.'],
            rules: [
                ['Добывается за миссии, события, мирные договоры, идеи и контроль Курии/СРИ.', 'Earned from missions, events, peace treaties, ideas, and Curia/HRE control.'],
                ['Теряется при белом мире (−1), сдаче (−2), банкротстве (−5) и смене религии.', 'Lost on white peace (−1), surrender (−2), bankruptcy (−5), and changing state religion.'],
            ],
            related: ['mission', 'act.peace', 'stability'],
        },
        hreItalyBoard: {
            icon: 'flag', tone: 'stab', cat: ['Карты', 'Maps'],
            title: ['Карта «СРИ и Италия»', 'HRE & Italy Map Board'],
            summary: ['Заменяет все остальные поля: на доске только Германия и Италия, дальние державы стоят за её краем.', 'Replaces every other board: only Germany and Italy are drawn, distant Realms stand beyond its edge.'],
            rules: [
                ['Семь заграничных держав (Англия, Франция, Дания, Швеция, Польша, османы, Испания) представлены Главным флагом (Main Flag) в безымянной области. Флаг — столичная область державы: её нельзя осаждать, а условие мира «занять столицу» к ней неприменимо.', 'Seven off-map Realms (England, France, Denmark, Sweden, Poland, the Ottomans and Spain) stand by a Main Flag in an unnamed Area. The Flag is their Capital Area: it cannot be besieged and an Occupy the Capital peace term cannot be enforced on it.'],
                ['С заграничной державой можно заключить союз (3 дипломатические силы) и королевский брак, но её нельзя подчинить или вассализировать. Заразные веры распространяются на неё (кроме османов) и ставятся жетоном на Главный флаг.', 'Alliances (3 Diplomatic Power) and Royal Marriages are allowed, but an off-map Realm cannot be Subjugated or Vassalized. Infectious faiths may spread to it (except the Ottomans) and are marked with a token on the Main Flag.'],
                ['Базовая военная мощь заграничной державы прибавляется к военной мощи в соседних с флагом областях; до двух морских зон флота считаются портами. Дальние континенты — боксы по краям доски и играют как обычно.', 'Base Manpower joins the Military Capacity in Areas adjacent to the Flag; up to two Fleet Strength sea zones count as Ports. The Distant Continents are boxes along the edges and play as usual.'],
            ],
            related: ['alliance', 'marriage', 'prestige'],
        },
        stability: {
            icon: 'balance', tone: 'stab', cat: ['Держава', 'Realm'],
            title: ['Стабильность', 'Stability'],
            cost: 'от 5 УПР + текущая',
            summary: ['Устойчивость вашей державы по шкале от −3 до +3. Влияет на доход, власть и риск мятежей.', 'Internal order of your realm from −3 to +3. Affects income, monarch power, and revolt risk.'],
            rules: [
                ['На +1 и выше даёт +2 дуката к доходу; на −1 и ниже отнимает 2 дуката.', 'At +1 or higher gives +2 ducat income; at −1 or lower subtracts 2 ducats.'],
                ['На +3 даёт +2 бонусной власти монарха; на −3 отнимает 1. Если эффект даёт стабильность сверх +3, вместо роста начисляется +2 УПР.', 'At +3 grants +2 bonus monarch power; at −3 subtracts 1. Gaining stability past +3 grants +2 ADM instead.'],
                ['Повышение — основное действие: стоит 5 УПР плюс текущее значение стабильности. На +3 недоступно.', 'Raising is a main action: it costs 5 ADM plus current stability. Unavailable at +3.'],
            ],
            related: ['adm', 'unrest', 'act.declareWar', 'loan'],
        },
        manpower: {
            icon: 'reserve', tone: 'mil', cat: ['Армия', 'Military'],
            title: ['Рекрутский резерв', 'Manpower'],
            summary: ['Доступные люди для найма регулярных сухопутных отрядов (пехоты, кавалерии и артиллерии).', 'Available recruits for raising regular land units (infantry, cavalry, and artillery).'],
            rules: [
                ['При найме регулярного отряда 1 единица переходит в «В строю», при потере — в «Уставшие».', 'Recruiting moves 1 manpower to Deployed; losses move it to Exhausted.'],
                ['Общий предел резерва растёт от ваших городов, вассалов и авторитета Императора (минимум 3).', 'Total capacity grows from your towns, vassals, and Imperial Authority (minimum 3).'],
                ['Восстановление резерва — малое действие (не тратит ход): 1 военная власть возвращает до 3 уставших отрядов.', 'Refreshing manpower is a minor action: 1 Military Power restores up to 3 exhausted units.'],
            ],
            related: ['act.recruit', 'army', 'mil', 'mercenary'],
        },
        tax: {
            icon: 'coin', tone: 'ducat', cat: ['Экономика', 'Economy'],
            title: ['Налог (базовый налог)', 'Tax Value'],
            summary: ['Ценность провинций и областей для казны и резерва.', 'Economic value of provinces and areas for income and manpower.'],
            rules: [
                ['Малый город даёт 1 дукат налога, крупный — 2 дуката. Полный расчёт дохода показывает фаза IV.', 'Small town gives 1 ducat of tax; large town gives 2. Full income is calculated in Phase IV.'],
                ['От суммы базового налога также зависят мирные требования и цена союза с малой державой.', 'Peace demands and forging alliances with minor realms also scale with base tax.'],
            ],
            related: ['town', 'ducats', 'vassal', 'act.collect'],
        },

        // ── Diplomacy & map tokens ───────────────────────────────────────────
        diplomacy: {
            icon: 'quill', tone: 'dip', cat: ['Дипломатия', 'Diplomacy'],
            title: ['Дипломатия', 'Diplomacy'],
            summary: ['Управление отношениями с игроками и малыми державами: влияние, браки, союзы, сделки и разрыв связей.', 'Manage relations with players and minor realms: influence, marriages, alliances, deals, and cutting ties.'],
            rules: [
                ['Браки, союзы и сделки с игроками требуют согласия второй стороны — плата списывается только после принятия.', 'Player-to-player deals require the partner\'s consent; costs are paid only once accepted.'],
                ['Во время войны между двумя державами разрешена только денежная помощь.', 'While at war, only monetary support can be traded with that realm.'],
            ],
            related: ['influence', 'marriage', 'alliance', 'act.forgeAlliance', 'act.deals', 'act.cutTies'],
        },
        marriage: {
            icon: 'ring', tone: 'prestige', cat: ['Дипломатия', 'Diplomacy'],
            title: ['Династический брак', 'Royal Marriage'],
            cost: '1 ДИП · ход',
            summary: ['Семейный союз с другой державой. Защищает от нападений и даёт бонусную карту.', 'A dynastic bond with another realm. Deters attacks and grants an action card.'],
            rules: [
                ['Предпосылки: обе державы в мире и одной веры, свободный жетон брака, 1 ДИП; вторая сторона даёт согласие.', 'Prerequisites: both realms at peace and of the same faith, a free marriage token, 1 DIP; the other side must consent.'],
                ['У державы 3 жетона брака. Брак стоит 1 ДИП и даёт карту выбранной колоды.', 'Each realm has 3 marriage tokens. Signing a marriage costs 1 DIP and grants a card.'],
                ['Нападение на державу, с которой заключён брак, дополнительно снижает стабильность на 1.', 'Declaring war on a married realm inflicts an extra 1 stability penalty.'],
                ['Уменьшает стоимость мирного разрыва союза.', 'Reduces cost of breaking a peaceful alliance.'],
            ],
            related: ['disputedSuccession', 'alliance', 'influence', 'act.declareWar'],
        },
        cbToken: {
            icon: 'swords', tone: 'mil', cat: ['Дипломатия', 'Diplomacy'], title: ['Жетон CB', 'CB token'],
            summary: ['Это отметка на чужой столице: у вашей державы есть временная причина объявить войну её владельцу без обычного штрафа −2 стабильности. Объявлять войну не обязательно.', 'This marker on another capital gives your realm a temporary reason to declare war on its owner without the usual −2 stability penalty. You do not have to declare war.'],
            rules: [['Например, вы позвали союзника на войну, а он отказался. Повод действует против отказавшего союзника. В начале фазы мира жетон убирают.', 'For example, if an ally refuses your call to arms, the cause is against that ally. Remove the token at the start of the peace phase.']],
            related: ['alliance', 'act.declareWar', 'stability'],
        },
        excommunication: {
            icon: 'crown', tone: 'unrest', cat: ['Религия', 'Religion'], title: ['Отлучение от церкви', 'Excommunication'],
            summary: ['Контролёр Курии от имени папы объявляет правителя отлучённым от церкви. Отметка относится к правителю: его держава не меняет веру. Пока жетон лежит на правителе, католические державы получают повод воевать с его державой.', 'The Papal Controller has a ruler excluded from the Church. The marker is on the ruler: the realm does not change religion. While the marker remains, Catholic realms have a cause to go to war against that realm.'],
            related: ['cardinal', 'stateReligion', 'act.declareWar'],
        },
        crusade: {
            icon: 'swords', tone: 'mil', cat: ['Религия', 'Religion'], title: ['Крестовый поход', 'Crusade'],
            summary: ['Контролёр Курии отмечает жетоном область, а не отдельного правителя. Пока идёт поход, католическая держава получает повод объявить войну мусульманской державе, владеющей провинцией в этой области.', 'The Papal Controller marks an area, not an individual ruler. While the crusade is active, a Catholic realm has a cause to declare war on a Muslim realm that owns a province in that area.'],
            related: ['cardinal', 'stateReligion', 'own'],
        },
        disputedSuccession: {
            icon: 'brokenRing', tone: 'unrest', cat: ['Дипломатия', 'Diplomacy'],
            title: ['Спорное наследование', 'Disputed Succession'],
            summary: ['В державе спорят, кому достанется трон. Ищите на её столице перевёрнутый жетон династического брака: это и есть жетон спорного наследства, а не отдельный жетон, который нужно получить.', 'The throne is contested. Look for a royal marriage token flipped over on the capital: its reverse is the disputed succession token, not a separate piece you need to collect.'],
            rules: [
                ['Спор может начаться из-за события или междуцарствия. Когда он начинается, в этой державе переворачивают все жетоны династического брака.', 'An event or an interregnum can trigger the dispute. When it begins, flip all royal marriage tokens in that realm.'],
                ['Пока видна спорная сторона, у всех игроков есть повод объявить войну этой державе, а не только у владельца жетона. Сам жетон войну не начинает.', 'While the disputed side is showing, every player has a cause to declare war on this realm, not just the token owner. The token does not start a war by itself.'],
                ['При заключении мира на условии «Решение спора о наследстве» победитель получает 3 престижа за каждый снятый чужой жетон брака, в том числе перевёрнутый. За снятые союзы эти очки не дают.', 'Under the Secure Desired Succession peace term, the victor gains 3 prestige per opposing marriage token removed, including flipped tokens. Removed alliance tokens do not score these points.'],
            ],
            related: ['marriage', 'act.peace', 'prestige'],
        },
        alliance: {
            icon: 'alliance', tone: 'dip', cat: ['Дипломатия', 'Diplomacy'],
            title: ['Союз', 'Alliance'],
            cost: '1 ДИП · ход',
            summary: ['Военный пакт с другой державой или малой державой. Позволяет звать союзников в войну.', 'A military pact with another realm or minor realm, letting you call them to arms.'],
            rules: [
                ['Лимит — 3 союза.', 'Limit: 3 alliances.'],
                ['Призыв в оборонительную войну стоит 1 влияние (в наступательную — 2). Союзная малая держава выставляет отряды на ½ своего налога (до 5).', 'Defensive call to arms costs 1 influence (offensive costs 2). An NPR ally sends units equal to ½ its tax (max 5).'],
                ['Отказ прийти на защиту союзника стоит 2 престижа, 5 влияния и накладывает перемирие.', 'Refusing a defensive call costs 2 prestige, 5 influence, and places a truce.'],
            ],
            related: ['act.forgeAlliance', 'marriage', 'influence', 'act.cutTies'],
        },
        'act.forgeAlliance': {
            icon: 'alliance', tone: 'dip', cat: ['Дипломатия', 'Diplomacy'],
            title: ['Союз с малой державой', 'Forge Alliance (NPR)'],
            cost: '1–3 ДИП · ход',
            summary: ['Присоединяет независимую малую державу к вашему лагерю — она будет воевать за вас и не достанется врагам.', 'Binds a minor realm (NPR) to your side so it fights for you instead of your rivals.'],
            rules: [
                ['Нужны: свободный жетон союза, мир с этой державой и минимум 2 жетона вашего влияния в её областях.', 'Requires a free alliance token, peace, and at least 2 of your influence in its areas.'],
                ['Цена — половина её базового налога в очках дипломатии (от 1 до 3).', 'Costs half its base tax in Diplomatic Power (1 to 3).'],
                ['Чтобы перехватить союз у соперника, у вас должно быть строго больше влияния, чем у него.', 'To steal an alliance from a rival, you must have strictly more influence than them.'],
            ],
            related: ['alliance', 'influence', 'npr', 'vassal'],
        },
        influence: {
            icon: 'cube', tone: 'dip', cat: ['Дипломатия', 'Diplomacy'],
            title: ['Влияние', 'Influence'],
            cost: '1 ДИП (далее 1 ДИП или 3 дук.)',
            summary: ['Политическое присутствие вашей державы в областях на карте. Ключ к союзам и вассалам.', 'Your political sway in map areas. Essential for alliances, vassals, and claims.'],
            rules: [
                ['За одно действие первый жетон стоит 1 ДИП, каждый следующий — 1 ДИП или 3 дуката.', 'In one action the first cube costs 1 DIP; each extra costs 1 DIP or 3 ducats.'],
                ['Обычным действием можно добавить не более 2 жетонов в одну область за ход. В области помещается до 5 жетонов всех держав вместе. В конце раунда влияние не сбрасывают до двух.', 'The normal action places at most 2 cubes per area per turn. Each area holds up to 5 cubes across all realms. Influence is not reduced to two at the end of a round.'],
                ['Размещается в соседних областях, прибрежных к вашим морям или по условиям карт.', 'Placed in adjacent areas, reachable coastlines, or via card effects.'],
            ],
            related: ['act.forgeAlliance', 'claim', 'act.cutTies', 'dip'],
        },
        mortality: {
            icon: 'skull', tone: 'muted', cat: ['Персонажи', 'Characters'],
            title: ['Символ смертности', 'Mortality symbol'],
            summary: ['Когда последующий эффект события совпадает с символом персонажа, персонаж получает нездоровье; второй жетон приводит к смерти.', 'When an Event mortality symbol matches a character, that character gains Ill Health; a second token causes death.'],
            rules: [['Сравниваются значки правителей, советников и полководцев. При междуцарствии все три навыка правителя равны 1.', 'The symbols of rulers, advisors and leaders are compared. During an interregnum all three ruler skills count as 1.']],
            related: ['secondaryEffects', 'ruler', 'leader', 'advisor', 'illHealth'],
        },
        milestone: {
            icon: 'flag', tone: 'gold', cat: ['Победа', 'Victory'],
            title: ['Веха', 'Milestone'],
            summary: ['Общая цель эпохи. Игра проверяет её в конце вашего хода или в фазе, указанной на карте, и начисляет награду автоматически.', 'A public Age objective. The game checks it at the end of your turn or in its specified phase and awards the reward automatically.'],
            rules: [['Первые три державы получают соответственно 5, 3 и 1 престиж; указанную награду получает каждый выполнивший веху.', 'The first three Realms earn 5, 3 and 1 Prestige; every scorer gains the printed reward.'], ['Вехи доступны в общем списке; некоторые события заменяют их случайными вехами.', 'Milestones are public; some Events replace them with random Milestones.']],
            related: ['prestige', 'mission'],
        },
        rebelDice: {
            icon: 'dice', tone: 'unrest', cat: ['Восстания', 'Rebellions'],
            title: ['Кубики мятежников', 'Rebel Dice'],
            summary: ['За каждый город или вассала с беспокойством в области бросается кубик мятежников; результаты разрешаются по порядку.', 'One Rebel Die is rolled per Town or Vassal with Unrest in the Area; results resolve in order.'],
            rules: [['Возможны восстание, потеря власти или дукатов, истощение резерва, снятие беспокойства либо отсутствие эффекта.', 'Results include Rebellion, losing Power or Ducats, exhausting Manpower, removing Unrest, or no effect.']],
            related: ['unrest', 'rebels', 'manpower'],
        },
        spyNetwork: {
            icon: 'dagger', tone: 'dip', cat: ['Карты', 'Cards'],
            title: ['Шпионская сеть', 'Spy Network'],
            summary: ['Карта действия из дипломатической колоды. Нажмите, чтобы открыть её полный текст в отдельном окне.', 'An action card from the diplomatic deck. Click to open its full text in a separate window.'],
            rules: [['Её действия могут поддерживать мятежников, сеять смуту или подрывать репутацию; карта сбрасывается после последнего использования.', 'Its actions can support rebels, sow discontent or undermine reputation; the card is discarded after its last use.']],
            related: ['covertAction', 'reaction', 'displayCard'],
        },
        nprManpowerToken: {
            icon: 'reserve', tone: 'mil', cat: ['Малые державы', 'Non-Player Realms'],
            title: ['Жетон +1 к военной мощи малой державы', '+1 NPR Manpower token'],
            summary: ['Жетон усиливает малую державу, которой принадлежит эта провинция.', 'The token strengthens the Non-Player Realm that owns this Province.'],
            rules: [
                ['Каждый жетон добавляет 1 к военной мощи этой малой державы в данной области и в соседних областях.', 'Each token adds 1 Military Capacity for its NPR owner in this Area and adjacent Areas.'],
                ['Также добавляет 1 к базовому налогу и силе малой державы, но не увеличивает стоимость осады провинции.', 'It also adds 1 to the NPR’s Base Tax and Strength, but does not increase the cost to siege the Province.'],
                ['Если игрок аннексирует провинцию или делает её вассалом, жетон убирается.', 'Remove the token when a player annexes or vassalizes the Province.'],
            ],
            related: ['npr', 'manpower', 'tax'],
        },
        claim: {
            icon: 'scroll', tone: 'claim', cat: ['Дипломатия', 'Diplomacy'],
            title: ['Претензия', 'Claim'],
            cost: '2 ДИП · ход',
            summary: ['Законный повод для войны (Casus Belli) и условие для покупки чужих провинций в области.', 'A lawful casus belli for war and a prerequisite for buying enemy provinces in that area.'],
            rules: [
                ['Позволяет объявить войну владельцу провинций в области без штрафа: война без претензии стоит 2 стабильности.', 'Lets you declare war on the owner of provinces in the area without penalty: a war without a claim costs 2 stability.'],
                ['Общий запас жетонов претензий и щитов ограничен 8 штуками.', 'Your combined pool of Claim and Core tokens is limited to 8.'],
                ['Преимущество при мире: за каждую претензию в области противника, которую вы снимаете при заключении мирного договора, вы получаете +2 престижа и убираете 2 беспорядка из этой области.', 'Peace advantage: for every claim you remove from the enemy\'s area when you sign the peace, you gain +2 prestige and remove 2 unrest from that area.'],
                ['Покупка чужой провинции в сделке возможна только в области, где у вас есть претензия или щит.', 'Buying another realm\'s province in a deal is only possible in an area where you hold a claim or a core.'],
            ],
            related: ['core', 'act.declareWar', 'act.deals', 'influence'],
        },
        core: {
            icon: 'seal', tone: 'core', cat: ['Держава', 'Realm'],
            title: ['Щитовая область (Core)', 'Core Area'],
            summary: ['Закреплённое историческое право на область, которой вы владеете полностью.', 'Permanent legal integration of an area you fully control.'],
            rules: [
                ['Доступна, когда все провинции области принадлежат вам. Отображается жетоном печати.', 'Available once you own every province in the area.'],
                ['Снимает часть рисков восстаний и считается как претензия при сделках и объявлении войны.', 'Protects the area and counts as a claim in deals and declarations of war.'],
                ['Продажа собственной щитовой провинции стоит престижа.', 'Selling a province in your own core area costs prestige.'],
            ],
            related: ['claim', 'unrest', 'act.deals'],
        },
        vassal: {
            icon: 'vassal', tone: 'vassal', cat: ['Дипломатия', 'Diplomacy'],
            title: ['Вассал', 'Vassal'],
            summary: ['Вассал — зависимая от другой державы провинция или малая держава. Держава, которой она подчиняется, называется сюзереном.', 'A vassal is a province or minor realm subject to another realm; that ruling realm is its overlord.'],
            rules: [
                ['Каждые 2 вассала приносят +1 дукат налога в раунд; людские ресурсы даёт каждая открытая ячейка вассального трека: в первой один жетон, в следующих по два.', 'Every 2 vassals add +1 ducat of tax per round; each uncovered Vassal Track slot adds 1 manpower: the first holds one token, the rest two each.'],
                ['В отличие от прямой аннексии, избавляет от штрафов чужой веры и беспорядков.', 'Unlike direct annexation, avoids unrest and faith penalties and counts toward many missions.'],
            ],
            related: ['tax', 'npr', 'act.peace', 'town'],
        },
        truce: {
            icon: 'shield', tone: 'muted', cat: ['Дипломатия', 'Diplomacy'],
            title: ['Перемирие', 'Truce'],
            summary: ['Временный запрет на объявление войны после мира или разрыва союза.', 'A temporary ban on declaring war after a peace treaty or broken alliance.'],
            rules: [
                ['Обычно длится до фазы мира следующего раунда.', 'Normally lasts until the Peace & Rebels phase of the next round.'],
                ['Защищает ослабленную державу от мгновенного повторного нападения.', 'Protects a weakened realm from an immediate follow-up attack.'],
            ],
            related: ['act.peace', 'act.declareWar', 'act.cutTies'],
        },
        npr: {
            icon: 'minor', tone: 'vassal', cat: ['Карта', 'Map'],
            title: ['Малая держава (НПД / ДМД)', 'Minor Realm (NPR / DNPR)'],
            summary: ['Неигровое государство на карте (например, Новгород, Бранденбург, Венеция в малых сценариях).', 'A non-player realm on the board such as Novgorod, Brandenburg, or Savoy.'],
            rules: [
                ['С ними можно заключать союзы через влияние, объявлять им войну и вассализировать.', 'You can forge alliances via influence, declare war on them, or vassalize them.'],
                ['ДМД (динамическая малая держава) — крупная или особая малая держава со своим жетоном статуса.', 'DNPR marks a dynamic minor realm with its own status token.'],
            ],
            related: ['act.forgeAlliance', 'vassal', 'influence'],
        },
        dnpr: {
            icon: 'minor', tone: 'vassal', cat: ['Державы', 'Realms'],
            title: ['DNPR (динамическая нейтральная держава)', 'DNPR (Dynamic Neutral Power)'],
            summary: ['Нейтральная держава, которую страница сценария печатает стартовой: Дания, Португалия и Мамлюки в S2-01.', 'A neutral realm the scenario page prints as a starting DNPR: Denmark, Portugal and Mamluks in S2-01.'],
            rules: [
                ['До активации это нейтральная малая держава: в её областях можно размещать влияние, с ней можно заключить союз или объявить ей войну.', 'Until activated it is a neutral minor realm: you can place influence in its areas, ally with it or declare war on it.'],
                ['События с символом DNPR активируют её по цвету — держава расширяется в соседнюю нейтральную провинцию. Отдельные карты создают DNPR из города или нейтральной державы напрямую.', 'Events with the DNPR symbol activate it by colour — the realm expands into an adjacent neutral province. Some cards create a DNPR from a town or a neutral realm directly.'],
                ['В лобби хост выбирает, какие стартовые DNPR сценария выходят на карту и в каких цветах; варианты сценария могут добавлять свои DNPR.', 'In the lobby the host chooses which of the scenario starting DNPRs enter play and in which colours; scenario variants can add DNPRs of their own.'],
            ],
            related: ['npr', 'act.forgeAlliance', 'vassal'],
        },
        'act.cutTies': {
            icon: 'close', tone: 'muted', cat: ['Малое действие', 'Minor action'],
            title: ['Разрыв связей', 'Cut Ties'],
            cost: 'Малое · ход не тратит',
            summary: ['Позволяет вернуть свои жетоны влияния и претензии в запас или расторгнуть союз.', 'Retrieve your influence cubes or claims back to supply, or cancel an alliance.'],
            rules: [
                ['Не тратит ваш основной ход. Браки и щитовые жетоны этим действием не снимаются.', 'Does not spend your turn. Marriages and cores cannot be removed this way.'],
                ['Расторжение мирного союза стоит влияние; воюющего — всё влияние и стабильность, плюс перемирие.', 'Breaking a peaceful alliance costs influence; breaking a warring one costs all influence, stability, and adds a truce.'],
            ],
            related: ['influence', 'alliance', 'truce'],
        },
        'act.deals': {
            icon: 'coin', tone: 'gold', cat: ['Дипломатия', 'Diplomacy'],
            title: ['Сделки с игроком', 'Player-to-Player Deals'],
            cost: '1 ДИП / 10 дук. · 1 УПР за провинции',
            summary: ['Передача денежной помощи или купля-продажа провинций по обоюдному согласию.', 'Send monetary support or buy/sell provinces by mutual consent.'],
            rules: [
                ['Денежная помощь: активный игрок платит 1 ДИП за каждые 10 дукатов (с округлением вверх).', 'Monetary support: active player pays 1 DIP per 10 ducats (rounded up).'],
                ['Продажа провинций: 3–15 дукатов за город, обе стороны платят по 1 УПР; покупателю нужна претензия или щит в области.', 'Province sale: 3–15 ducats each, both sides pay 1 ADM; buyer needs a claim or core in the area.'],
                ['Помощь и продажу провинций нельзя объединять в одну сделку. Столицы и оккупированные города не продаются.', 'Support and province sales cannot be combined. Capitals and occupied towns cannot be sold.'],
            ],
            related: ['diplomacy', 'claim', 'ducats', 'core'],
        },

        // ── War, army, navy & map actions ────────────────────────────────────
        'act.move': {
            icon: 'flag', tone: 'mil', cat: ['Основное действие', 'Main action'],
            title: ['Марш войска', 'March Army'],
            cost: '1 ВОЕН · ход',
            summary: ['Перемещает вашу сухопутную армию до 2 соседних областей за одну активацию.', 'Moves your land army up to 2 adjacent areas in one activation.'],
            rules: [
                ['Нажмите кнопку (или M), выберите своё войско, затем щёлкните по подсвеченной золотом области. Останавливается в первой враждебной, нейтральной или дальней области.', 'Click (or press M), select your army, then click a gold-highlighted area. Stops upon entering the first hostile, neutral, or distant area.'],
                ['Через горную границу за 1 ВОЕН проходит до 3 отрядов (+3 за каждую дополнительную ВОЕН).', 'Across a mountain border 1 MIL moves up to 3 units (+3 per extra MIL).'],
                ['Вход к вражеской армии запускает бой; в область с чужими городами без армии позволяет начать осаду.', 'Entering an enemy army starts a battle; entering unguarded enemy towns lets you besiege them.'],
            ],
            related: ['mil', 'army', 'act.siege', 'act.fight', 'act.retreat'],
        },
        'act.naval': {
            icon: 'ship', tone: 'dip', cat: ['Основное действие', 'Main action'],
            title: ['Поход флота', 'Naval Movement'],
            cost: '1 ВОЕН · ход',
            summary: ['Направляет корабли до 2 шагов: в морские зоны, порты или ячейки охраны торговли.', 'Sends ships up to 2 spaces: sea zones, ports, or trade protection slots.'],
            rules: [
                ['Нажмите кнопку (или N), выберите свой флот, затем подсвеченное море, порт или слот охраны торговли.', 'Click (or press N), pick your fleet, then pick a highlighted sea, port, or trade guard slot.'],
                ['Только лёгкий корабль может занять ячейку охраны торговли (+1 торговой мощи). Все тяжёлые корабли и галеры должны ходить одним флотом.', 'Only a Light Ship can occupy a trade protection slot (+1 Trade Power). All Heavy Ships and Galleys must stay in one fleet.'],
                ['Морской мост: каждый корабль в цепи позволяет переправить через морскую зону до 3 сухопутных отрядов.', 'Naval bridge: each ship in a chain carries up to 3 land units across its sea zone.'],
            ],
            related: ['ships', 'lightShip', 'heavyShip', 'galley', 'port', 'tradePower'],
        },
        'act.recruit': {
            icon: 'reserve', tone: 'mil', cat: ['Основное действие', 'Main action'],
            title: ['Набор войск и флота', 'Recruit Units'],
            cost: '1 ВОЕН + дук. · ход',
            summary: ['Найм сухопутных отрядов в своей области и постройка кораблей в своём порту за одно действие.', 'Raise land units in an owned area and build ships in an owned port in one action.'],
            rules: [
                ['Регулярные войска тратят дукаты и 1 резерв: пехота 2, кавалерия 5, артиллерия 6 дук.', 'Regular units spend ducats and 1 manpower: infantry 2, cavalry 5, artillery 6 ducats.'],
                ['Наёмники не тратят резерв (до 3 за ход), но дороже в найме и содержании.', 'Mercenaries skip manpower (up to 3 per turn) but cost more to hire and maintain.'],
                ['Корабли строятся в портах: галера 2, лёгкий 4, тяжёлый 10 дук. (до 1 за ход в малом порту, до 2 в крупном).', 'Ships are built in ports: galley 2, light 4, heavy 10 ducats (up to 1 per turn in a small port, 2 in a large port).'],
            ],
            related: ['manpower', 'infantry', 'cavalry', 'artillery', 'ships', 'mercenary', 'port'],
        },
        'act.siege': {
            icon: 'castle', tone: 'mil', cat: ['Война', 'Warfare'],
            title: ['Осада', 'Siege'],
            cost: 'от 1 ВОЕН · ход',
            summary: ['Захват (оккупация) вражеского города армией, стоящей в его области.', 'Capture (occupy) an enemy town using your army stationed in its area.'],
            rules: [
                ['Стоимость: 1 военная власть за действие и первый участвующий отряд, плюс 1 за каждый следующий участвующий отряд. В осаде участвует вся выбранная армия: плата рассчитывается за все её отряды.', 'Cost: 1 Military Power for the action and first participating unit, plus 1 for each additional participating unit. The entire selected army participates; you pay for all its units.'],
                ['Требуется ваше войско в области с чужим городом во время войны и без вражеской армии в ней.', 'Requires your army in an area with an enemy town during war and no enemy army present.'],
                ['Сила осады: пехота 1, кавалерия 0,5, артиллерия 2 (округляется вниз). Она должна быть не меньше суммы налогов осаждаемых городов.', 'Siege strength: infantry 1, cavalry 0.5, artillery 2 (rounded down). It must at least match the total tax of besieged towns.'],
                ['Занятые города приближают полную победу и позволяют требовать их в мирном договоре.', 'Occupied towns count toward total victory and can be demanded in peace treaties.'],
            ],
            related: ['occupation', 'artillery', 'fortress', 'act.peace'],
        },
        'act.fight': {
            icon: 'swords', tone: 'unrest', cat: ['Война', 'Warfare'],
            title: ['Бой', 'Battle'],
            summary: ['Проводит очередной раунд открытого сражения. Пока идёт ваш бой, другие действия заблокированы.', 'Resolves the next round of an open battle. Other actions wait until it finishes.'],
            rules: [
                ['На суше каждая сторона бросает 3 базовых кубика пехоты, в море — 3 кубика артиллерии, плюс кубики полководца и боевых карт.', 'On land each side rolls 3 base infantry dice; at sea, 3 artillery dice — plus leader and battle-card dice.'],
                ['Попадание засчитывается только за род войск, присутствующий в вашей армии. Потери и отступление выбирает владелец.', 'A die hit counts only for unit types present in your force. Each owner assigns losses and retreats.'],
                ['Победа в бою приносит +1 ВОЕН (не чаще раза за ход).', 'Winning a battle grants +1 MIL (once per turn).'],
            ],
            related: ['battleDice', 'act.retreat', 'leader', 'heavyShip', 'battleAction'],
        },
        'act.retreat': {
            icon: 'undo', tone: 'unrest', cat: ['Война', 'Warfare'],
            title: ['Отступление', 'Retreat'],
            summary: ['Выводит вашу армию из проигрываемого боя в безопасную соседнюю область.', 'Withdraws your army from a losing battle into a valid adjacent area.'],
            rules: [
                ['При отступлении теряется 1 отряд, но основная часть армии спасается от полного разгрома.', 'Costs 1 unit but saves the rest of your army from destruction.'],
                ['Если допустимого пути отхода нет, отступить нельзя.', 'Impossible if no valid retreat path exists.'],
            ],
            related: ['act.fight', 'act.move'],
        },
        'act.declareWar': {
            icon: 'swords', tone: 'unrest', cat: ['Основное действие', 'Main action'],
            title: ['Объявить войну', 'Declare War'],
            cost: '1 ВОЕН · ход',
            summary: ['Начинает войну с выбранной державой или малой державой.', 'Starts a war against a chosen player realm or minor realm.'],
            rules: [
                ['Стоит 1 военную власть. Без претензии (повода) вы теряете 2 стабильности.', 'Costs 1 Military Power. Without a claim (casus belli) you lose 2 stability.'],
                ['Нападение на державу с вашим браком отнимает ещё 1 стабильности.', 'Attacking a realm you are married to costs an extra 1 stability.'],
                ['Нельзя напасть во время действующего перемирия или союза.', 'Blocked while a truce or alliance is active.'],
            ],
            related: ['claim', 'stability', 'marriage', 'truce', 'act.peace'],
        },
        'act.peace': {
            icon: 'scroll', tone: 'gold', cat: ['Фаза мира', 'Peace phase'],
            title: ['Мирные переговоры', 'Peace Resolution'],
            summary: ['Завершение войн в фазе III: закрепление захваченных городов, вассализация, унижение или белый мир.', 'Ending wars in Phase III: keeping occupied towns, vassalization, humiliation, or white peace.'],
            rules: [
                ['Полная победа: все провинции врага оккупированы и у него нет сухопутных войск — условия навязываются без согласия.', 'Total Victory: all enemy provinces occupied and no deployed land units — terms are enforced.'],
                ['Частичная победа: перевес 2:1 по сухопутным войскам. Неопределённый белый мир отнимает 1 престижа у каждого игрока.', 'Partial Victory: 2:1 deployed land units. White peace costs 1 prestige each.'],
                ['После мира накладывается перемирие. Сдача стоит 2 престижа, но обязывает врага закрыть войну.', 'Peace imposes a truce. Surrendering costs 2 prestige and forces the war to end.'],
            ],
            related: ['occupation', 'truce', 'prestige', 'vassal'],
        },
        'act.explore': {
            icon: 'compass', tone: 'dip', cat: ['Экспансия', 'Expansion'],
            title: ['Исследование', 'Explore'],
            cost: '1 ДИП + 1 ВОЕН · ход',
            summary: ['Позволяет получить претензию на территорию дальнего континента по результату кубика исследования.', 'Grants a Claim on a Distant Continent Territory matching the Exploration Die.'],
            rules: [
                ['Бросьте кубик и выберите доступную соседнюю территорию с выпавшим числом. Можно до двух платных перебросов; при опасности нужна дополнительная дипломатическая власть и территория должна быть свободной.', 'Roll the die and choose an eligible adjacent Territory matching the number. Up to two paid rerolls are allowed; a hazard costs extra Diplomatic Power and requires a vacant Territory.'],
                ['При исследовании один лёгкий корабль может пройти одно пространство к дальнему континенту. Полученная претензия открывает возможность колонизации.', 'One Light Ship may move one space to a Distant Continent. The resulting Claim enables colonization.'],
            ],
            related: ['act.colonize', 'colonist', 'tradeNode'],
        },
        'act.colonize': {
            icon: 'town', tone: 'adm', cat: ['Экспансия', 'Expansion'],
            title: ['Колонизация', 'Colonize'],
            cost: '4 УПР или колониста · ход',
            summary: ['Заменяет вашу претензи на свободной дальней территории вашим малым городом.', 'Replaces your Claim on an empty Distant Territory with your Small Town.'],
            rules: [
                ['Территория должна быть связана со столицей через ваши города и корабли. Выберите её на карте и нажмите «Колонизовать».', 'The Territory must connect to your capital through your Towns and Ships. Select it on the map and choose Colonize.'],
                ['Обычно стоит 4 единицы: можно оплатить административной властью, колонистами или их сочетанием. Один колонист заменяет одну административную власть.', 'The usual cost is 4, paid with Administrative Power, Colonists, or any combination. Each Colonist replaces one Administrative Power.'],
            ],
            related: ['colonist', 'act.explore', 'adm', 'town'],
        },
        'act.convert': {
            icon: 'cross', tone: 'faith', cat: ['Религия', 'Religion'],
            title: ['Обратить область', 'Convert Area'],
            cost: '2 УПР + 3 дук. · ход',
            summary: ['Меняет религию вашей области на государственную веру державы (доступно со II эпохи).', 'Changes the faith of your area to match your state religion (from Age II).'],
            rules: [
                ['Области чужой веры (религиозные разногласия) могут порождать беспорядки в фазе мира.', 'Areas of a different faith risk unrest during the Peace & Rebels phase.'],
                ['Доступно через инспектор области или раздел «Религия» во вкладке «Держава».', 'Available from the area inspector or the Religion card in the Realm tab.'],
            ],
            related: ['stateReligion', 'unrest', 'protestant', 'counterReformed'],
        },

        // ── Round & turn actions ─────────────────────────────────────────────
        'act.draw': {
            icon: 'cards', tone: 'gold', cat: ['Фаза I · Добор', 'Phase I · Draw'],
            title: ['Взять карты действий', 'Draw Action Cards'],
            summary: ['В начале каждого раунда вы берёте 3 карты действий и решаете, какие оставить (по 2 дуката за карту).', 'At the start of each round you draw 3 action cards and choose which to keep (2 ducats each).'],
            rules: [
                ['Ненужные карты можно сбросить бесплатно.', 'Unwanted cards can be discarded for free.'],
                ['Пока есть неоплаченные карты, перейти к фазе действий нельзя.', 'You cannot advance to the Action phase while unpaid cards remain.'],
                ['На каждой карте также может быть советник или полководец — его можно нанять ко двору.', 'Cards may also carry an advisor or leader you can appoint to court.'],
            ],
            related: ['actionCard', 'advisor', 'leader', 'act.phase'],
        },
        'act.trade': {
            icon: 'coin', tone: 'ducat', cat: ['Основное действие', 'Main action'],
            title: ['Торговля', 'Trade'],
            cost: '1 ДИП · ход',
            summary: ['Открывает 3 торговые карты и позволяет получить доход от самого выгодного узла.', 'Draws 3 trade cards and lets you collect income from the most profitable node.'],
            rules: [
                ['Выберите узел на одной из 3 карт — все игроки с торговой мощью там получают доход по таблице.', 'Pick a node on one of the 3 cards; players with Trade Power there score by the row table.'],
                ['Если карты неудачные, можно отказаться и сразу забрать 2 дуката.', 'If the cards are poor, decline to immediately collect 2 ducats.'],
                ['Нажмите слой карты «Торговля» (клавиша 4), чтобы увидеть все узлы, купцов и ячейки охраны.', 'Switch to the Trade map layer (key 4) to inspect all nodes, merchants, and guard slots.'],
            ],
            related: ['tradeNode', 'tradePower', 'merchant', 'pirates', 'dip'],
        },
        'act.pass': {
            icon: 'check', tone: 'gold', cat: ['Фаза II · Действия', 'Phase II · Actions'],
            title: ['Пас', 'Pass'],
            summary: ['Завершает ваше участие в фазе действий текущего раунда. Первые пасующие получают премию в дукатах.', 'Ends your participation in this round\'s Action phase. Early passers earn bonus ducats.'],
            rules: [
                ['Перед пасом обязательно возьмите событие раунда во вкладке «События» (1 событие; в партии на двоих — 2).', 'You must take a round event in the Events tab before passing (1 event; 2 in a two-player game).'],
                ['Чем раньше вы спасуете, тем больше дукатов получите (до 5 дукатов первым при 3–6 державах; 3 дуката вдвоём).', 'Passing earlier pays more ducats (up to 5 for first with 3–6 realms; 3 in two-player games).'],
                ['После паса вы уже не сможете выполнять действия до следующего раунда.', 'Once passed, you take no more actions until next round.'],
            ],
            related: ['event', 'ducats', 'act.phase'],
        },
        'act.collect': {
            icon: 'coin', tone: 'ducat', cat: ['Фаза IV · Доход', 'Phase IV · Income'],
            title: ['Собрать доход', 'Collect Income'],
            summary: ['Пополняет казну и очки власти монарха с учётом налогов, вассалов, займов, стабильности и содержания.', 'Collects ducats and monarch power accounting for taxes, vassals, loans, stability, and upkeep.'],
            rules: [
                ['Выполняется один раз за раунд каждой державой; точную сумму рассчитывает сервер.', 'Taken once per round by each realm; exact totals are computed by the server.'],
                ['Из дохода вычитаются проценты по займам (1 дукат за жетон) и содержание армии, флота и советников.', 'Interest tokens (1 ducat each) and army/navy/advisor upkeep are deducted.'],
            ],
            related: ['tax', 'ducats', 'loan', 'monarchPower'],
        },
        'act.phase': {
            icon: 'arrow', tone: 'gold', cat: ['Раунд', 'Round'],
            title: ['Следующая фаза', 'Advance Phase'],
            summary: ['Переводит всю партию к следующему этапу раунда (Добор → Действия → Мир → Доход → Раунд).', 'Moves the whole table to the next phase (Draw → Action → Peace → Income → Cleanup).'],
            rules: [
                ['Кнопка доступна ведущему комнаты, когда все игроки завершили обязательные шаги текущей фазы.', 'Available to the host once all players finish required steps of the current phase.'],
                ['В фазе завершения раунда лишние карты сбрасываются до лимита 5.', 'In Cleanup, excess cards are discarded down to the hand limit of 5.'],
            ],
            related: ['act.draw', 'act.peace', 'act.collect'],
        },
        'act.catalog': {
            icon: 'list', tone: 'gold', cat: ['Памятка', 'Reference'],
            title: ['Все доступные действия', 'All Actions'],
            summary: ['Открывает сводный список всех основных и малых приказов с их ценой и быстрым запуском (клавиша A).', 'Opens a full list of main and minor actions with costs and quick buttons (key A).'],
            rules: [
                ['Помогает быстро проверить, какие действия доступны в ваш ход и что ещё не выполнено.', 'Helps you quickly see which orders are available and what remains this round.'],
            ],
            related: ['act.pass', 'event'],
        },
        'act.bot': {
            icon: 'play', tone: 'muted', cat: ['Боты', 'Bots'],
            title: ['Следующий ход', 'Next Turn'],
            summary: ['Просит сервер выполнить весь ход текущей державы-бота: шаги идут, пока ход не потребует решения человека.', 'Asks the server to run the whole turn of the active bot realm: steps continue until a human decision is needed.'],
            rules: [
                ['Все решения бота рассчитываются на сервере и записываются в хроники.', 'All bot decisions are computed on the server and logged.'],
            ],
            related: ['act.autobot', 'botPower'],
        },
        'act.autobot': {
            icon: 'play', tone: 'muted', cat: ['Боты', 'Bots'],
            title: ['Автоход ботов', 'Auto-Bot'],
            summary: ['Автоматически пропускает ходы ботов подряд, пока очередь не дойдёт до вас или важного события.', 'Automatically runs consecutive bot turns until it is your turn or a decision awaits you.'],
            rules: [
                ['Останавливается при вашем ходе, открытии боя, предложении мира/дипломатии или по кнопке «Стоп».', 'Stops on your turn, a battle, a diplomatic/peace offer, or when you click Stop.'],
            ],
            related: ['act.bot'],
        },

        // ── Economy, trade, units, HRE, religion, cards ──────────────────────
        loan: {
            icon: 'loan', tone: 'unrest', cat: ['Экономика', 'Economy'],
            title: ['Заём', 'Loan'],
            cost: '+5 дук. / возврат −6 дук.',
            summary: ['Экстренные деньги в казну. Взять и вернуть заём — малое действие (ход не тратит).', 'Emergency treasury cash. Taking and repaying a loan are minor actions.'],
            rules: [
                ['Каждый заём сразу даёт +5 дукатов и отнимает 1 дукат процентов в каждую фазу дохода.', 'Each loan gives +5 ducats immediately and costs 1 ducat of interest each Income phase.'],
                ['Возврат стоит 6 дукатов. Предел — 5 займов (новые добровольно взять нельзя).', 'Repaying costs 6 ducats. Limit is 5 loans (no further voluntary loans allowed).'],
                ['Если нечем оплатить долги и содержание, наступает банкротство: −3 стабильности, −5 престижа, снимаются 3 займа.', 'Failing to cover debts and upkeep triggers bankruptcy: −3 stability, −5 prestige, and 3 loans cleared.'],
            ],
            related: ['ducats', 'stability', 'act.collect'],
        },
        goldProvince: {
            icon: 'goldBar', tone: 'ducat', cat: ['Торговля', 'Trade'],
            title: ['Золотая провинция', 'Gold Province'],
            summary: ['Метка показывает месторождение золота в провинции или дальней территории.', 'This mark identifies a Gold Province or Distant Territory.'],
            rules: [
                ['Сам значок не начисляет дукаты автоматически: город приносит обычный налог. Золото учитывается в условиях некоторых событий, миссий и сценариев.', 'The symbol does not automatically give Ducats: the Town provides normal tax. Gold matters for some Events, Missions and Scenarios.'],
                ['Некоторые золотые провинции указаны на картах торговли золотом как ключевые. Для дохода выполняйте условия выбранной карты торговли и узла.', 'Some Gold Provinces are listed as Key Provinces on Gold Trade Cards. To collect income, meet the chosen Trade Card and node requirements.'],
                ['При торговле по карте золота, если ваш доход превышает половину базового налогового дохода, заплатите 1 [Administrative Power] или возьмите [Interest token].', 'When trading with a Gold card, if your Trade Income exceeds half your Base Tax Income, pay 1 [Administrative Power] or take an [Interest token].'],
            ],
            related: ['act.trade', 'tradeNode', 'tax', 'loan'],
        },
        expandedTrade: {
            icon: 'globe', tone: 'dip', cat: ['Торговля', 'Trade'],
            title: ['Жетон расширенной торговли', 'Expanded Trade token'],
            summary: ['Отмечает торговый узел, в котором торговля может принести больше дохода всем участвующим державам.', 'Marks a Trade Node where trade can pay higher income to all participating Realms.'],
            rules: [
                ['Положите жетон на выбранный узел. Он относится к узлу, а не к державе, и остаётся там для следующих действий торговли.', 'Place the token on the chosen node. It belongs to the node, not a Realm, and remains there for future Trade actions.'],
                ['Когда в этом узле торгуют, все получающие доход державы читают красный столбец карты торговли вместо зелёного. Правила купцов, связи и торговой мощи не меняются.', 'When trading in that node, all Realms collecting income use the red column of the Trade Card instead of the green one. Merchant, connection and Trade Power rules still apply.'],
                ['Например, если в вашей строке указано 5 / 8 дукатов, в обычном узле вы получите 5, а в расширенном — 8.', 'For example, if your income row shows 5 / 8 Ducats, you receive 5 in a regular node and 8 in an expanded one.'],
            ],
            related: ['tradeNode', 'tradePower', 'act.trade'],
        },
        developmentCard: {
            icon: 'book', tone: 'adm', cat: ['Карты', 'Cards'],
            title: ['Развитие', 'Development'],
            summary: ['Карта действия из административной колоды. Нажмите, чтобы открыть полный текст карты.', 'An administrative action card. Click to open its full text.'],
            rules: [['Для скидки «Роста торговли» карта должна быть выложена в игру, а не просто находиться в руке.', 'For the Commercial Growth discount, the card must be in play, not merely in your hand.']],
            related: ['displayCard', 'adm'],
        },
        tradeNode: {
            icon: 'globe', tone: 'dip', cat: ['Торговля', 'Trade'],
            title: ['Торговый узел', 'Trade Node'],
            summary: ['Центр морской или сухопутной торговли на карте. Приносит доход, когда его выбирают в действии «Торговля».', 'A maritime or inland trade hub. Pays income whenever chosen during a Trade action.'],
            rules: [
                ['В узле участвуют ваши купцы, ключевые города (+1, и ещё +1 за каждый знак «+») и лёгкие корабли охраны.', 'Your merchants, key towns (+1, plus each printed "+"), and guard Light Ships contribute here.'],
                ['Синие круги на слое «Торговля» — морские узлы, песочные — сухопутные.', 'Blue rings on the Trade layer are maritime; sand rings are inland.'],
            ],
            related: ['act.trade', 'tradePower', 'merchant', 'pirates'],
        },
        tradePower: {
            icon: 'tradePower', tone: 'ducat', cat: ['Торговля', 'Trade'],
            title: ['Торговая мощь', 'Trade Power'],
            summary: ['Ваша доля влияния в торговом узле — определяет строку выплаты при торговле.', 'Your share in a trade node — determines which income row you get when trading.'],
            rules: [
                ['Складывается из купцов (по 1), ключевых провинций узла и лёгких кораблей на слотах охраны (по 1).', 'Sum of merchants (1 each), key node provinces, and Light Ships on guard slots (1 each).'],
                ['Чем выше мощь по сравнению с соперниками, тем выше ваша строка и больше дукатов.', 'Higher power relative to rivals places you on a richer payout row.'],
            ],
            related: ['tradeNode', 'act.trade', 'merchant', 'lightShip'],
        },
        merchant: {
            icon: 'coin', tone: 'gold', cat: ['Торговля', 'Trade'],
            title: ['Купец', 'Merchant'],
            summary: ['Ваш представитель в торговом узле. Даёт +1 торговой мощи и право участвовать в дележе дохода.', 'Your envoy in a trade node, granting +1 Trade Power and access to its payouts.'],
            rules: [
                ['После участия в торговле купец отмечается как использованный и снова становится доступен в следующем раунде.', 'After participating in trade, a merchant is marked as used until the next round.'],
            ],
            related: ['tradeNode', 'tradePower', 'act.trade'],
        },
        pirates: {
            icon: 'anchor', tone: 'unrest', cat: ['Торговля', 'Trade'],
            title: ['Пираты', 'Pirates'],
            summary: ['Участвуют в морских торговых узлах как конкурент, отбирая прибыль у держав.', 'Compete inside maritime trade nodes, siphoning profits away from realms.'],
            rules: [
                ['Каждый пират в основном узле сдвигает державы на одну строку вниз по таблице дохода; ниже последней строки дохода нет.', 'Each Pirate in a primary node shifts Realms down one income-table row; below the last row there is no income.'],
                ['Вторичный узел с пиратом нельзя выбрать для торговли. Пираты показаны красным счётчиком в слое «Торговля».', 'A secondary node with a Pirate cannot be selected for Trade. Pirates appear as a red badge in the Trade layer.'],
            ],
            related: ['tradeNode', 'act.naval'],
        },
        unrest: {
            icon: 'flame', tone: 'unrest', cat: ['Опасность', 'Hazard'],
            title: ['Беспорядки', 'Unrest'],
            summary: ['Беспорядки — риск восстания в провинции. В фазе III за каждый город или вассала с беспорядками бросьте один кубик мятежников.', 'Unrest puts a province at risk of rebellion. In Phase III, roll one Rebel Die for each Town or Vassal with Unrest.'],
            rules: [
                ['По настольным правилам «Подавить беспорядки» — основное военное действие. Заплатите 1 военную власть за каждый свой город или вассала. Провинция не должна быть оккупирована, а в области не должно быть вражеских отрядов или мятежников.', 'In the board game, Suppress Unrest is a main Military Action. Pay 1 Military Power per Town or Vassal. The province must not be occupied and its Area must contain no enemy or Rebel Units.'],
                ['Как снять в игре: при стабильности +2 или выше на шаге H выберите одну свою подходящую провинцию — жетон снимется бесплатно. Не дожидаясь этой фазы, можно сыграть карту с таким эффектом, например «Урожайный год».', 'With Stability +2 or higher, step H lets you clear Unrest in one eligible province for free. A card such as Exceptional Year can clear Unrest before then.'],
                ['Бросайте отдельно для каждой области. Не считайте жетоны, накрытые оккупантами или мятежниками.', 'Roll separately for each Area. Do not count tokens covered by occupiers or Rebels.'],
                ['При восстании вы теряете отряд в этой области. Если отрядов не осталось, вы теряете контроль над одной провинцией с беспорядками.', 'A rebellion costs you one unit in that Area. If no units remain, you lose control of one province with Unrest.'],
                ['Другие грани: потерять 1 очко власти или 2 дуката, истощить 1 рекрута, снять беспорядки с одного жетона или ничего не делать.', 'Other faces: lose 1 Monarch Power or 2 Ducats, exhaust 1 Manpower, clear Unrest from one token, or do nothing.'],
            ],
            related: ['rebels', 'stability', 'act.convert', 'town'],
        },
        rebels: {
            icon: 'rebel', tone: 'unrest', cat: ['Опасность', 'Hazard'],
            title: ['Мятежники', 'Rebels'],
            summary: ['Враждебные повстанческие отряды или восставшие города на карте.', 'Hostile rebel units or revolted towns on the map.'],
            rules: [
                ['Повстанческие города нужно вернуть боем или осадой, как и занятые врагом.', 'Rebel towns must be retaken by battle or siege just like occupied ones.'],
            ],
            related: ['unrest', 'act.fight', 'act.siege'],
        },
        occupation: {
            icon: 'flag', tone: 'claim', cat: ['Война', 'Warfare'],
            title: ['Занимать (оккупация, контроль)', 'Occupy (Occupation, Control)'],
            summary: ['Временный контроль над чужим городом во время войны: ваша армия взяла его осадой, на нём лежит жетон оккупации. Город остаётся чужим владением, но контролируете его вы.', 'Temporary control over an enemy town during wartime: your army took it by siege and an Occupied token lies on it. The town is still owned by its lawful owner — but you control it.'],
            rules: [
                ['Книга правил: провинцию контролирует её законный владелец, если только она не занята врагом или повстанцами — тогда её контролирует занявший.', 'Rulebook: a Province is Controlled by its lawful Owner unless it is Occupied by Enemies or Rebels, in which case the Occupant Controls it.'],
                ['Оккупированный город нельзя продать, и он не засчитывается владельцу для контроля области и миссий.', 'Occupied towns cannot be sold and do not count toward the owner\'s area control or missions.'],
                ['Чтобы город стал вашим владением навсегда, закрепите его условиями мира. Иначе после мира он возвращается владельцу.', 'To own a town permanently, claim it in the peace treaty; otherwise it returns to its owner at peace.'],
                ['Отличие от «владеть»: занятый город — чужой, вы лишь держите его армией до мира; владение — ваш собственный город, навсегда.', 'Unlike “Own”: an occupied town belongs to someone else and you merely hold it with your army until peace; ownership is your own town, permanently.'],
                ['«Оккупируйте или владейте» в миссии или цели сценария: засчитывается и ваш собственный город, и чужой под вашим жетоном оккупации — любой из двух вариантов.', '“Occupy or Own” in a mission or Scenario goal: both your own town and a foreign one under your Occupied token count — either way qualifies.'],
            ],
            related: ['own', 'act.siege', 'act.peace', 'tax'],
        },
        own: {
            icon: 'town', tone: 'town', cat: ['Карта', 'Map'],
            title: ['Владеть (владение)', 'Own (Ownership)'],
            summary: ['Провинция — ваше владение, если на ней стоит ваш город и нет жетона вассала, вражеского/повстанческого города или жетона оккупации. Владение даёт налог и резерв, засчитывается в миссии и контроль области.', 'A Province is Owned by you when your Town stands on it and no Vassal token, Enemy or Rebel Town, or Occupied token lies there. Ownership pays tax and manpower and counts toward missions and area control.'],
            rules: [
                ['Книга правил: «владеть» — иметь там свой город без чужих жетонов; провинции без города принадлежат по напечатанному флагу или жетону ДНИД.', 'Rulebook: “Own” means your Town is there with no foreign tokens; Provinces without a Town are owned per their printed flag or DNPR token.'],
                ['Занятая врагом провинция по-прежнему ваше владение, но не под вашим контролем: налога с неё нет, в миссии и контроль области она не идёт.', 'A Province occupied by an enemy is still yours but not under your Control: no tax, and it does not count for missions or area control.'],
                ['Отличие от «занимать»: занятый город лишь контролируется вашей армией до мира; владение — постоянное, его дают расстановка, мир, покупка, колонизация.', 'Unlike “Occupy”: an occupied town is only controlled by your army until peace; ownership is permanent — by setup, peace treaty, purchase or colonization.'],
            ],
            related: ['occupation', 'town', 'tax', 'core'],
        },
        town: {
            icon: 'town', tone: 'town', cat: ['Карта', 'Map'],
            title: ['Город (малый / крупный)', 'Town (Small / Large)'],
            summary: ['Ваше владение в провинции. Главный источник налогов, резерва и основа державы.', 'Your holding in a province — the core source of tax, manpower, and realm strength.'],
            rules: [
                ['Малый город даёт 1 дукат налога (и +1 к резерву за каждые 2 малых города). Крупный — 2 дуката налога и +1 к резерву.', 'Small town pays 1 ducat tax (and +1 manpower per 2 small towns). Large town pays 2 ducats and +1 manpower.'],
                ['Столица выделена золотой рамкой и имеет особую ценность в мирном договоре.', 'Your capital is highlighted with a gold frame and carries special weight in peace terms.'],
            ],
            related: ['tax', 'vassal', 'core', 'port', 'fortress'],
        },
        fortress: {
            icon: 'tower', tone: 'town', cat: ['Война', 'Warfare'],
            title: ['Крепость', 'Fortress'],
            summary: ['Укреплённый город с высоким требованием к силе осады.', 'A fortified town requiring greater siege strength to capture.'],
            rules: [
                ['Артиллерия даёт силу осады 2 (вдвое больше пехоты), поэтому особенно полезна при осадах.', 'Artillery provides siege strength 2 (twice infantry), making it vital for sieges.'],
            ],
            related: ['act.siege', 'artillery', 'town'],
        },
        blockade: {
            icon: 'anchor', tone: 'dip', cat: ['Флот', 'Naval'],
            title: ['Блокада', 'Blockade'],
            summary: ['Морское перекрытие вражеских портов, ослабляющее прибрежные города во время войны.', 'Naval cutoff of enemy ports during wartime.'],
            rules: [
                ['Устанавливается кораблями в прилегающей морской зоне во время войны.', 'Imposed by ships in the adjacent sea zone during war.'],
            ],
            related: ['act.naval', 'ships', 'port', 'act.siege'],
        },
        army: {
            icon: 'swords', tone: 'mil', cat: ['Войска', 'Military'],
            title: ['Войска на карте', 'Deployed Forces'],
            summary: ['Общее число ваших отрядов и кораблей, находящихся на карте (сухопутные армии и флот).', 'Total count of your land units and ships currently deployed on the map.'],
            rules: [
                ['Развёрнутые отряды уже выставлены на карте или находятся в армии вне карты; отряды в доступном или истощённом резерве не развёрнуты.', 'Deployed units are on the map or in an off-map army, not in the available or exhausted reserve.'],
                ['Сухопутные регулярные отряды стоят 1 дукат содержания за раунд (наёмники — 2).', 'Regular land units cost 1 ducat upkeep per round (mercenaries cost 2).'],
                ['Корабли стоят 0,5 дуката содержания только в море (в порту — бесплатно).', 'Ships cost 0.5 ducats upkeep only while at sea (docked in port is free).'],
            ],
            related: ['manpower', 'infantry', 'cavalry', 'artillery', 'mercenary', 'ships', 'act.recruit'],
        },
        infantry: {
            icon: 'infantry', tone: 'mil', cat: ['Войска', 'Units'],
            title: ['Пехота', 'Infantry'],
            cost: '2 дук.',
            summary: ['Самый дешёвый и массовый род сухопутных войск, основа любой армии.', 'The cheapest backbone unit of every land army.'],
            rules: [
                ['Найм: 2 дуката и 1 резерв. Содержание: 1 дукат за раунд.', 'Cost: 2 ducats and 1 manpower. Upkeep: 1 ducat per round.'],
                ['Сила осады: 1. В базовом броске боя (3 пехотных кубика) попадает чаще других родов войск.', 'Siege strength: 1. Scores the most frequent hits on base infantry battle dice.'],
            ],
            related: ['cavalry', 'artillery', 'mercenary', 'manpower', 'act.recruit'],
        },
        cavalry: {
            icon: 'cavalry', tone: 'mil', cat: ['Войска', 'Units'],
            title: ['Кавалерия', 'Cavalry'],
            cost: '5 дук.',
            summary: ['Ударная конница, позволяющая реализовывать грани кавалерии на боевых кубиках.', 'Shock horsemen that convert cavalry faces on battle dice into hits.'],
            rules: [
                ['Найм: 5 дукатов и 1 резерв. Содержание: 1 дукат за раунд.', 'Cost: 5 ducats and 1 manpower. Upkeep: 1 ducat per round.'],
                ['Сила осады: 0,5. Кубик кавалерии не имеет пустой грани и несёт 3 символа кавалерии.', 'Siege strength: 0.5. The cavalry die has no blank face and carries 3 cavalry icons.'],
            ],
            related: ['infantry', 'artillery', 'mercenary', 'battleDice', 'act.recruit'],
        },
        artillery: {
            icon: 'artillery', tone: 'mil', cat: ['Войска', 'Units'],
            title: ['Артиллерия', 'Artillery'],
            cost: '6 дук.',
            summary: ['Главный осадный род войск и сильная поддержка в бою.', 'The premier siege unit and heavy battle support.'],
            rules: [
                ['Найм: 6 дукатов и 1 резерв. Содержание: 1 дукат за раунд.', 'Cost: 6 ducats and 1 manpower. Upkeep: 1 ducat per round.'],
                ['Сила осады: 2 (вдвое выше пехоты). Кубик артиллерии не имеет пустой грани и несёт 3 символа артиллерии.', 'Siege strength: 2 (double infantry). The artillery die has no blank face and carries 3 artillery icons.'],
            ],
            related: ['act.siege', 'fortress', 'mercenary', 'battleDice', 'act.recruit'],
        },
        mercenary: {
            icon: 'swords', tone: 'claim', cat: ['Войска', 'Units'],
            title: ['Наёмники', 'Mercenaries'],
            cost: '+2 дук. к найму · 2 дук. содерж.',
            summary: ['Отряды, нанимаемые только за золото — не расходуют рекрутский резерв, но обходятся дороже регулярных.', 'Units hired purely with gold — they spare your manpower, but cost more than regular troops.'],
            rules: [
                ['Найм на 2 дуката дороже регулярных: пехота 4 (вместо 2), кавалерия 7 (вместо 5), артиллерия 8 (вместо 6).', 'Hire costs 2 ducats more than regulars: infantry 4 (vs 2), cavalry 7 (vs 5), artillery 8 (vs 6).'],
                ['Содержание вдвое дороже: 2 дуката за раунд вместо 1. За один ход можно нанять до 3 наёмников.', 'Upkeep is doubled: 2 ducats per round instead of 1. Up to 3 mercenaries may be hired per turn.'],
            ],
            related: ['manpower', 'act.recruit', 'ducats', 'army'],
        },
        ships: {
            icon: 'ship', tone: 'dip', cat: ['Флот', 'Naval'],
            title: ['Корабли (флот)', 'Ships (Navy)'],
            summary: ['Морские силы трёх классов с разными ролями: галера (2), лёгкий (4) и тяжёлый (10 дук.).', 'Naval units in three distinct classes: galley (2), light (4), and heavy (10 ducats).'],
            rules: [
                ['Лёгкий (4 дук.) — единственный, кто охраняет торговые узлы (+1 мощь) и может плавать отдельными эскадрами в любых морях.', 'Light (4): the only class that guards trade nodes (+1 power) and can split into separate squadrons in any sea.'],
                ['Тяжёлый (10 дук.) — даёт +1 авто-попадание каждый раунд морского боя и выдерживает 2 удара.', 'Heavy (10): adds +1 automatic hit each naval battle round and absorbs 2 hits before sinking.'],
                ['Галера (2 дук.) — дешёвый боевой корабль для закрытых/прибрежных морей. Все тяжёлые и галеры держатся в одном флоте.', 'Galley (2): cheap warship for inland seas. All heavy ships and galleys must stay in one fleet.'],
                ['Содержание: 0,5 дуката за раунд только за корабли в море (в порту — бесплатно). Общий лимит — 15 кораблей.', 'Upkeep: 0.5 ducats per round only for ships at sea (free in port). Fleet cap is 15 ships total.'],
            ],
            related: ['lightShip', 'heavyShip', 'galley', 'port', 'act.naval', 'tradePower'],
        },
        lightShip: {
            icon: 'ship', tone: 'dip', cat: ['Флот', 'Naval'],
            title: ['Лёгкий корабль', 'Light Ship'],
            cost: '4 дук.',
            summary: ['Универсальный торговый корабль. Единственный класс, способный охранять торговые узлы.', 'Versatile trade vessel. The only ship class able to protect trade nodes.'],
            rules: [
                ['Постройка: 4 дуката в своём порту. Содержание: 0,5 дуката в море (в порту — бесплатно).', 'Build: 4 ducats in your port. Upkeep: 0.5 ducats at sea (free in port).'],
                ['Может занимать ячейку охраны морского торгового узла (+1 торговой мощи) и перемещаться по действию «Торговля».', 'Can occupy a maritime trade node\'s protection slot (+1 Trade Power) and relocate via the Trade action.'],
                ['В отличие от тяжёлых и галер, лёгкие корабли можно делить на отдельные эскадры и посылать в любые моря.', 'Unlike heavy ships and galleys, light ships can split across multiple squadrons in any sea zone.'],
                ['В морском бою выдерживает 1 попадание (тяжёлый — 2 и даёт авто-попадание). Переправляет до 3 отрядов по морскому мосту.', 'Takes 1 hit in naval battle (heavy takes 2 and adds an auto-hit). Carries up to 3 land units across a naval bridge.'],
            ],
            related: ['heavyShip', 'galley', 'ships', 'tradePower', 'act.naval'],
        },
        heavyShip: {
            icon: 'ship', tone: 'mil', cat: ['Флот', 'Naval'],
            title: ['Тяжёлый корабль', 'Heavy Ship'],
            cost: '10 дук.',
            summary: ['Мощный флагман морских сражений: бьёт без промаха и вдвое живучее обычного корабля.', 'Heavy flagship for naval combat: deals guaranteed hits and is twice as durable.'],
            rules: [
                ['Постройка: 10 дукатов в своём порту. Содержание: 0,5 дуката в море (в порту — бесплатно).', 'Build: 10 ducats in your port. Upkeep: 0.5 ducats at sea (free in port).'],
                ['В морском бою даёт +1 автоматическое попадание каждый раунд (поверх кубиков) и выдерживает 2 попадания вместо 1.', 'In naval battle adds +1 automatic hit every round (on top of dice) and absorbs 2 hits instead of 1.'],
                ['Не может охранять торговые узлы. Все тяжёлые корабли и галеры должны находиться в одном общем флоте.', 'Cannot protect trade nodes. All your heavy ships and galleys must remain in a single fleet.'],
                ['Отличие от лёгкого (4 дук.): дороже и не охраняет торговлю, но решает исход крупных морских битв.', 'Compared to light ships (4): pricier and cannot guard trade, but dominates pitched sea battles.'],
            ],
            related: ['lightShip', 'galley', 'ships', 'act.fight', 'act.naval'],
        },
        galley: {
            icon: 'ship', tone: 'gold', cat: ['Флот', 'Naval'],
            title: ['Галера', 'Galley'],
            cost: '2 дук.',
            summary: ['Самый дешёвый боевой корабль, предназначенный для закрытых и прибрежных морей.', 'The cheapest warship, built for inland and coastal seas.'],
            rules: [
                ['Постройка: 2 дуката в своём порту. Содержание: 0,5 дуката в море (в порту — бесплатно).', 'Build: 2 ducats in your port. Upkeep: 0.5 ducats at sea (free in port).'],
                ['Действует только в закрытых/прибрежных морях (Средиземное, Чёрное, Балтийское и др., отмеченные ★ или †).', 'Operates only in inland/coastal seas (marked ★ or †, such as Mediterranean, Black, Baltic).'],
                ['Выдерживает 1 попадание, не может охранять торговлю и держится в одном флоте с тяжёлыми кораблями.', 'Takes 1 hit, cannot guard trade slots, and must stay in the same fleet as heavy ships.'],
            ],
            related: ['lightShip', 'heavyShip', 'ships', 'port', 'act.naval'],
        },
        port: {
            icon: 'anchor', tone: 'dip', cat: ['Флот', 'Naval'],
            title: ['Порт', 'Port'],
            summary: ['Прибрежный город с выходом в море. Здесь строятся и бесплатно стоят ваши корабли.', 'A coastal town with sea access where your ships are built and docked for free.'],
            rules: [
                ['Постройка за ход: до 1 корабля в малом порту и до 2 в крупном.', 'Build limit per turn: up to 1 ship in a small port and 2 in a large port.'],
                ['Вместимость: до 2 кораблей в малом порту и до 6 в крупном. Стоянка в порту не требует содержания.', 'Capacity: up to 2 ships in a small port and 6 in a large port. Docked ships pay no upkeep.'],
            ],
            related: ['ships', 'act.recruit', 'act.naval', 'town', 'blockade'],
        },
        battleDice: {
            icon: 'dice', tone: 'mil', cat: ['Война', 'Warfare'],
            title: ['Боевые кубики', 'Battle Dice'],
            summary: ['Три вида шестигранных кубиков (пехоты, кавалерии, артиллерии), определяющих попадания в бою.', 'Three six-sided die types (infantry, cavalry, artillery) determining battle hits.'],
            rules: [
                ['На суше каждая сторона базово бросает 3 кубика пехоты; в морском бою — 3 кубика артиллерии.', 'On land each side rolls 3 base infantry dice; at sea, 3 artillery dice.'],
                ['Попадание засчитывается только если выпавший род войск есть в вашей армии (не более 1 попадания на отряд; в море попадают грани артиллерии).', 'A face hits only if that unit type is in your force (max 1 hit per unit; at sea only artillery faces hit).'],
                ['Полководцы и боевые карты добавляют дополнительные кубики. У кубиков кавалерии и артиллерии нет пустых граней.', 'Leaders and battle cards add extra dice. Cavalry and artillery dice have no blank faces.'],
            ],
            related: ['act.fight', 'infantry', 'cavalry', 'artillery', 'leader'],
        },
        hre: {
            icon: 'eagle', tone: 'gold', cat: ['СРИ', 'HRE'],
            title: ['Священная Римская империя (СРИ)', 'Holy Roman Empire (HRE)'],
            summary: ['Политический союз немецких и соседних земель в центре Европы во главе с Императором.', 'A confederation of Central European lands led by the Emperor.'],
            rules: [
                ['На слое карты «СРИ» (клавиша 3) видны границы империи, курфюрсты и текущий Император.', 'Press 3 (HRE map layer) to see the empire borders, electors, and current Emperor.'],
                ['Император защищает империю и получает доход, резерв, власть монарха и престиж от имперского авторитета.', 'The Emperor defends the empire and gains income, manpower, monarch power, and prestige from Imperial Authority.'],
            ],
            related: ['imperialAuthority', 'elector', 'notHre'],
        },
        emperor: {
            icon: 'eagle', tone: 'gold', cat: ['СРИ', 'HRE'], title: ['Император СРИ', 'Holy Roman Emperor'],
            summary: ['Выборный глава Священной Римской империи. Его держава защищает имперские земли и получает доход и резерв сверх собственных владений.', 'The elected head of the Holy Roman Empire. The Emperor defends imperial lands and gains extra income and manpower.'],
            rules: [
                ['Чтобы стать императором, исповедуйте официальную веру СРИ, если она установлена. Вступать в СРИ не обязательно.', 'Follow the official imperial faith, if any; membership in the Empire is not required.'],
                ['Наберите больше всех голосов областей курфюрстов. Столица в такой области даёт её голос; иначе обычно решает большинство влияния. Ничью разрешает действующий император.', 'Win the most elector areas. A capital there secures its vote; otherwise the greatest influence usually wins. The incumbent breaks ties.'],
                ['Обычно выборы проходят при смене правителя, если имперский авторитет не выше 4. Авторитет прибавляется к налогу и резерву императора; высокие значения также приносят власть монарха и престиж.', 'Normally a ruler change triggers an election at authority 4 or less. Authority adds to tax and manpower; higher levels also pay monarch power and prestige.'],
            ], related: ['elector', 'imperialAuthority', 'hre'],
        },
        imperialAuthority: {
            icon: 'eagle', tone: 'gold', cat: ['СРИ', 'HRE'],
            title: ['Имперский авторитет', 'Imperial Authority'],
            summary: ['Шкала силы власти Императора СРИ (от 0 до 6). Усиливает доход, резерв и бонусы Императора.', 'Strength of the HRE Emperor\'s rule (0 to 6). Boosts the Emperor\'s income, manpower, and bonuses.'],
            rules: [
                ['Текущее значение авторитета напрямую прибавляется к налоговому доходу и резерву Императора.', 'Current authority is added directly to the Emperor\'s tax income and manpower capacity.'],
                ['На уровне 2 даёт +1 ДИП, на 4 — +1 ДИП и +1 ВОЕН, на 6 — +2 ДИП, +1 ВОЕН и +1 престиж.', 'At level 2 grants +1 DIP; at 4 grants +1 DIP and +1 MIL; at 6 grants +2 DIP, +1 MIL, and +1 prestige.'],
                ['Падает, если земли СРИ захватывают чужаки или меняют веру во время Реформации.', 'Drops when outsiders hold HRE land or areas change faith during the Reformation.'],
            ],
            related: ['hre', 'elector', 'notHre', 'manpower'],
        },
        elector: {
            icon: 'elector', tone: 'gold', cat: ['СРИ', 'HRE'],
            title: ['Курфюрст', 'Elector'],
            summary: ['Князь-выборщик СРИ, голосующий за нового Императора после смерти прежнего.', 'An HRE prince-elector who votes for the next Emperor upon succession.'],
            rules: [
                ['Контроль областей курфюрстов и высокое влияние в них решают исход императорских выборов.', 'Controlling elector areas or holding the most influence there decides imperial elections.'],
            ],
            related: ['hre', 'influence', 'imperialAuthority'],
        },
        notHre: {
            icon: 'notHre', tone: 'muted', cat: ['СРИ', 'HRE'],
            title: ['Вне СРИ', 'Not HRE'],
            summary: ['Отмечает, что область внутри исторических границ вышла из состава Священной Римской империи.', 'Marks an area within the historical border that has left the HRE.'],
            rules: [
                ['Такая область перестаёт считаться имперской для целей СРИ и авторитета Императора.', 'The area no longer counts as imperial for HRE rules or Imperial Authority.'],
            ],
            related: ['hre', 'imperialAuthority'],
        },
        stateReligion: {
            icon: 'cross', tone: 'faith', cat: ['Религия', 'Religion'],
            title: ['Государственная религия', 'State Religion'],
            summary: ['Официальная вера вашей державы. Должна совпадать с верой областей, чтобы не было разногласий.', 'Your realm\'s official faith. Matching your areas\' faith avoids religious dissent.'],
            rules: [
                ['Слой «Религия» (клавиша 2) показывает веру каждой области на карте.', 'Press 2 (Religion layer) to view every area\'s faith on the map.'],
                ['Обычная смена веры стоит престижа и стабильности и может вызвать беспорядки; контрреформация оплачивается УПР без этих штрафов.', 'Normal conversion costs prestige and stability; Counter-Reformation costs ADM without those penalties.'],
            ],
            related: ['catholic', 'orthodox', 'muslim', 'protestant', 'counterReformed', 'act.convert'],
        },
        catholic: {
            icon: 'cross', tone: 'faith', cat: ['Религия', 'Religion'],
            title: ['Католичество', 'Catholicism'],
            summary: ['Вера Западной Европы I эпохи. Католические державы участвуют в Папской курии.', 'The faith of Western Europe in Age I. Catholic realms take part in the Papal Curia.'],
            rules: [
                ['Только католическая держава может получать кардиналов и контролировать Курию (картами «Человек церкви»).', 'Only a Catholic realm can gain Cardinals and control the Curia (through Man of the Church cards).'],
                ['Со II эпохи католическая держава может сменить веру на протестантизм, а после Тридентского собора — принять контрреформацию. Контрреформация считается католичеством.', 'From Age II a Catholic realm may turn Protestant, and after the Council of Trent adopt the Counter-Reformation, which still counts as Catholic.'],
                ['Браки — только с христианскими державами.', 'Marriages only with Christian realms.'],
                ['Область чужой веры с вашими провинциями — религиозные разногласия: в фазе мира беспорядок на 1 ваш город в каждой такой области и −1 влияние (или беспорядок у вассала).', 'An area of another faith where you hold provinces is in religious dissent: in the Peace phase, unrest on 1 of your towns in each such area and −1 influence (or unrest on a vassal).'],
            ],
            related: ['cardinal', 'counterReformed', 'protestant', 'act.convert'],
        },
        orthodox: {
            icon: 'cross', tone: 'faith', cat: ['Религия', 'Religion'],
            title: ['Православие', 'Orthodoxy'],
            summary: ['Вера Восточной Европы. Православная держава дешевле восстанавливает стабильность.', 'The faith of Eastern Europe. An Orthodox realm restores stability more cheaply.'],
            rules: [
                ['Подъём стабильности с −1 до 0 и с 0 до +1 стоит на 1 УПР меньше.', 'Raising stability from −1 to 0 and from 0 to +1 costs 1 ADM less.'],
                ['В Курии не участвует; сменить государственную веру обычным действием нельзя.', 'Takes no part in the Curia; cannot change state religion by the basic action.'],
                ['Браки — только с христианскими державами.', 'Marriages only with Christian realms.'],
                ['Область чужой веры с вашими провинциями — религиозные разногласия: в фазе мира беспорядок на 1 ваш город в каждой такой области и −1 влияние (или беспорядок у вассала).', 'An area of another faith where you hold provinces is in religious dissent: in the Peace phase, unrest on 1 of your towns in each such area and −1 influence (or unrest on a vassal).'],
            ],
            related: ['stability', 'stateReligion', 'act.convert'],
        },
        muslim: {
            icon: 'cross', tone: 'faith', cat: ['Религия', 'Religion'],
            title: ['Ислам', 'Islam'],
            summary: ['Вера Анатолии, Ближнего Востока и Северной Африки.', 'The faith of Anatolia, the Middle East and North Africa.'],
            rules: [
                ['В I–II эпохах контролёр Курии может объявить крестовый поход против области, где 2+ провинций принадлежат мусульманским державам.', 'In Ages I–II the Papal Controller may call a Crusade on an area where 2+ provinces belong to Muslim realms.'],
                ['Браки — только с мусульманскими державами. В Курии не участвует; сменить государственную веру обычным действием нельзя.', 'Marriages only with Muslim realms. Takes no part in the Curia; cannot change state religion by the basic action.'],
                ['Область чужой веры с вашими провинциями — религиозные разногласия: в фазе мира беспорядок на 1 ваш город в каждой такой области и −1 влияние (или беспорядок у вассала).', 'An area of another faith where you hold provinces is in religious dissent: in the Peace phase, unrest on 1 of your towns in each such area and −1 influence (or unrest on a vassal).'],
            ],
            related: ['cardinal', 'stateReligion', 'act.convert'],
        },
        diverse: {
            icon: 'cross', tone: 'faith', cat: ['Религия', 'Religion'],
            title: ['Смешанная вера', 'Diverse Faiths'],
            summary: ['Область, где не преобладает ни одна вера.', 'An area where no single faith dominates.'],
            rules: [
                ['Для любой державы такая область всегда в религиозных разногласиях: в фазе мира беспорядок на 1 ваш город там и −1 влияние (или беспорядок у вассала).', 'For every realm such an area is always in religious dissent: in the Peace phase, unrest on 1 of your towns there and −1 influence (or unrest on a vassal).'],
                ['Её нельзя обратить и нельзя принять как государственную веру. Малые державы в ней сохраняют веру по справочному листу.', 'It cannot be converted nor adopted as a state religion. Minor realms there keep the faith of their player aid.'],
            ],
            related: ['stateReligion', 'unrest', 'act.convert'],
        },
        protestant: {
            icon: 'cross', tone: 'faith', cat: ['Религия', 'Religion'],
            title: ['Протестантизм / Реформация', 'Protestantism / Reformation'],
            summary: ['Новое течение, распространяющееся по Европе со II эпохи и раскалывающее католический мир.', 'The new faith spreading across Europe from Age II, reshaping alliances and the HRE.'],
            rules: [
                ['Протестантские державы не участвуют в Курии, но открывают особые миссии и события.', 'Protestant realms leave the Curia but unlock distinct missions and events.'],
                ['Обращение области стоит на 1 УПР дешевле; карта «Развитие» тоже на 1 УПР дешевле.', 'Converting an area costs 1 ADM less; the Development card also costs 1 ADM less.'],
                ['Протестантская держава может вернуться в католичество обычным действием. Браки — только с христианскими державами.', 'A Protestant realm may return to Catholicism by the basic action. Marriages only with Christian realms.'],
                ['Область чужой веры с вашими провинциями — религиозные разногласия: в фазе мира беспорядок на 1 ваш город в каждой такой области и −1 влияние (или беспорядок у вассала).', 'An area of another faith where you hold provinces is in religious dissent: in the Peace phase, unrest on 1 of your towns in each such area and −1 influence (or unrest on a vassal).'],
            ],
            related: ['stateReligion', 'counterReformed', 'act.convert', 'hre'],
        },
        counterReformed: {
            icon: 'cross', tone: 'faith', cat: ['Религия', 'Religion'],
            title: ['Контрреформация', 'Counter-Reformed'],
            summary: ['Усиленная католическая позиция для борьбы с Реформацией.', 'A militant Catholic stance resisting the Reformation.'],
            rules: [
                ['Принимается за 3 УПР без потерь престижа, стабильности и браков. Во всём считается католичеством (Курия, крестовые походы, браки).', 'Adopted for 3 ADM without prestige, stability, or marriage losses. Counts as Catholic in every respect (Curia, Crusades, marriages).'],
                ['Заразная вера: распространяется на новые области по значку событий, сдерживая протестантизм.', 'An infectious faith: it spreads to new areas on the event symbol, holding back Protestantism.'],
            ],
            related: ['stateReligion', 'protestant', 'act.convert'],
        },
        cardinal: {
            icon: 'mitre', tone: 'faith', cat: ['Религия', 'Religion'],
            title: ['Кардинал и Курия', 'Cardinal & Papal Curia'],
            summary: ['Влияние в Папской курии для католических держав.', 'Influence in the Papal Curia for Catholic realms.'],
            rules: [
                ['Контролёр Курии получает +1 [Diplomatic Power] в фазе дохода, скидку −1 [Administrative Power] на повышение стабильности и −1 [Ducats] к содержанию каждого советника.', 'The Papal Controller gains +1 [Diplomatic Power] in Income, −1 [Administrative Power] to raise stability, and −1 [Ducats] upkeep per advisor.'],
                ['Сравните количество кардиналов каждой державы. У кого их больше, тот контролирует Курию. При равенстве выигрывает тот, чей кардинал стоит левее на треке.', 'The realm with the most cardinals controls the Curia. Ties go to the tied realm with the leftmost cardinal.'],
                ['Также контролёр Курии может объявлять отлучение от церкви и крестовые походы (в эпохах I–II).', 'The Papal Controller can also declare excommunications and crusades (in Ages I–II).'],
            ],
            related: ['stateReligion', 'dip', 'stability', 'advisor', 'prestige'],
        },
        colonist: {
            icon: 'colonist', tone: 'adm', cat: ['Экспансия', 'Expansion'],
            title: ['Колонист', 'Colonist'],
            summary: ['Колонист — это запасной ресурс, которым можно оплатить основание своего города в дальней земле. Сам по себе он никого не посылает на карту и ничего не строит.', 'A Colonist is a resource you can spend to found your Town in a Distant Territory. By itself it sends no one to the map and builds nothing.'],
            rules: [
                ['Сначала действием «Исследование» получите претензию — свой знак на свободной дальней территории. Затем территория должна быть связана со столицей цепочкой ваших городов и, через море, кораблей.', 'First use Explore to get a Claim, your marker on an empty Distant Territory. It must also connect to your capital through your Towns and Ships across the sea.'],
                ['В свой ход выберите эту территорию на карте и нажмите «Колонизовать». В открывшемся окне выберите, сколько колонистов потратить. После действия знак претензии исчезнет, а вместо него появится ваш малый город.', 'On your turn, select the Territory on the map and choose Colonize. In the window, choose how many Colonists to spend. The Claim is removed and your Small Town takes its place.'],
                ['Обычно цена — 4 единицы: каждый потраченный колонист заменяет 1 административную власть. Например, можно потратить 2 колониста и 2 административной власти, либо 4 колониста, либо 4 административной власти. Потраченные колонисты уходят из запаса.', 'The usual cost is 4: each Colonist spent replaces 1 Administrative Power. For example, pay 2 Colonists and 2 Administrative Power, or 4 of either. Spent Colonists leave your pool.'],
                ['Ещё колонисты помогают с дальними малыми державами: при заключении союза они считаются влиянием и не тратятся; при призыве такого союзника на войну тратятся вместо влияния.', 'Colonists also help with Distant Non-Player Realms: they count as Influence without being spent when forging an alliance, but are spent instead of Influence when calling that ally to war.'],
            ],
            related: ['act.explore', 'claim', 'act.colonize', 'adm', 'npr'],
        },
        revolution: {
            icon: 'torch', tone: 'unrest', cat: ['Эпоха IV', 'Age IV'],
            title: ['Революция', 'Revolution'],
            summary: ['Жетон революционных потрясений поздней эпохи — меняет политику и разжигает конфликты.', 'Late-game revolutionary upheaval token that reshapes politics and fuels conflict.'],
            rules: [
                ['Накладывается картами событий IV эпохи и запускает особые эффекты «борьбы за власть».', 'Placed by Age IV events and fuels Power Struggle effects.'],
            ],
            related: ['unrest', 'battleground', 'stability'],
        },
        illHealth: {
            icon: 'skull', tone: 'muted', cat: ['Персонажи и карта', 'Characters & Map'],
            title: ['Нездоровье / чума', 'Ill Health / Plague'],
            summary: ['Опасный маркер болезни: угрожает жизни персонажей или снижает налог заражённой области.', 'Illness marker threatening character survival or cutting tax in an affected area.'],
            rules: [
                ['На полководце 2 маркера нездоровья приводят к его гибели; на правителе ускоряют риск смерти.', '2 ill-health tokens kill a general; on a ruler they increase the chance of death.'],
                ['На области (чума) уменьшает её налоговый доход вдвое до конца раунда.', 'On a map area (plague) it halves that area\'s tax income until round end.'],
            ],
            related: ['mortality', 'ruler', 'disputedSuccession', 'leader'],
        },
        battleground: {
            icon: 'target', tone: 'unrest', cat: ['Эпоха', 'Age'],
            title: ['Поле борьбы', 'Battleground'],
            summary: ['Ключевой регион или цель карты «Борьба за власть» текущей эпохи.', 'The focal region or objective of an Age\'s Power Struggle card.'],
            rules: [
                ['Успехи в этом регионе приносят дополнительный престиж при подведении итогов эпохи.', 'Success here awards extra prestige when scoring the struggle.'],
            ],
            related: ['prestige', 'mission'],
        },
        actionCard: {
            icon: 'cards', tone: 'gold', cat: ['Карты', 'Cards'],
            title: ['Карта действий', 'Action Card'],
            summary: ['Специальный приказ из колоды УПР, ДИП или ВОЕН. Оплачивается значками в правом верхнем углу карты.', 'A special order from the ADM, DIP, or MIL deck, paid with the icons shown on its header.'],
            rules: [
                ['Лимит руки в конце раунда — 5 карт.', 'Hand limit at the end of a round is 5 cards.'],
                ['На карте может быть указан советник или полководец — его можно нанять ко двору как малое действие.', 'May also carry an advisor or leader who can be appointed as a minor action.'],
            ],
            related: ['act.draw', 'displayCard', 'covertAction', 'reaction', 'battleAction'],
        },
        displayCard: {
            icon: 'book', tone: 'gold', cat: ['Карты', 'Cards'],
            title: ['Постоянное действие (витрина)', 'Display Card'],
            summary: ['Карта, остающаяся активной и дающая повторяемый или длительный эффект.', 'A card kept face-up for a lasting or repeatable effect.'],
            rules: [
                ['Одновременно на витрине может быть до 2 карт; они доступны во вкладке «Миссии» до исчерпания зарядов.', 'Up to 2 display cards may be active at once; use them in the Missions tab until charges run out.'],
            ],
            related: ['actionCard'],
        },
        covertAction: {
            icon: 'dagger', tone: 'prestige', cat: ['Карты', 'Cards'],
            title: ['Тайное действие', 'Covert Action'],
            summary: ['Шпионаж, диверсия или подрывная операция против соперника.', 'Espionage, sabotage, or subversion aimed at a rival.'],
            rules: [
                ['Некоторые тайные действия играются прямо в ответ на ход другого игрока (реакция).', 'Some covert actions can be played as a reaction to another player\'s turn.'],
            ],
            related: ['actionCard', 'reaction'],
        },
        reaction: {
            icon: 'bolt', tone: 'gold', cat: ['Карты', 'Cards'],
            title: ['Реакция', 'Reaction'],
            summary: ['Мгновенный ответ в момент срабатывания указанного на карте условия — даже в чужой ход.', 'An instant response when its trigger occurs, even during another player\'s turn.'],
            rules: [
                ['Не тратит ваш обычный ход в фазе действий.', 'Does not consume your regular turn in the Action phase.'],
            ],
            related: ['actionCard', 'covertAction'],
        },
        battleAction: {
            icon: 'swords', tone: 'mil', cat: ['Карты', 'Cards'],
            title: ['Боевое действие', 'Battle Action'],
            summary: ['Карта, разыгрываемая прямо во время сражения или осады для усиления ваших войск.', 'A card played directly during a battle or siege to boost your forces.'],
            rules: [
                ['Даёт дополнительные кубики, перебросы или защиту от потерь.', 'Grants extra dice, rerolls, or casualty protection.'],
            ],
            related: ['act.fight', 'battleDice', 'actionCard'],
        },
        ruleProcedure: {
            icon: 'book', tone: 'neutral', cat: ['Журнал', 'Journal'],
            title: ['Процедура правил', 'Rule procedure'],
            summary: ['Формальный шаг правил: проверка, переброс или иное процедурное действие, которое нужно объявить игрокам.', 'A formal rules step: a check, re-roll, or other procedural action that must be announced to the players.'],
            rules: [], related: ['activity', 'act.phase'],
        },
        mission: {
            icon: 'check', tone: 'gold', cat: ['Победа', 'Victory'],
            title: ['Миссия', 'Mission'],
            summary: ['Личная цель вашей державы. Выполнение приносит престиж и особую награду.', 'A private objective for your realm. Completing it awards prestige and a reward.'],
            rules: [
                ['Ваши миссии скрыты от соперников, пока вы их не закроете.', 'Your missions stay hidden from rivals until scored.'],
                ['Обменять или добрать новую миссию можно в фазе добора.', 'You can swap or draw a new mission during the Draw phase.'],
            ],
            related: ['prestige', 'act.draw'],
        },
        event: {
            icon: 'book', tone: 'gold', cat: ['Фаза II · Действия', 'Phase II · Actions'],
            title: ['Событие эпохи', 'Age Event'],
            summary: ['Исторический поворот раунда. В фазе действий каждый игрок обязан взять хотя бы 1 событие до паса.', 'A historical twist of the round. Every player must take at least 1 event before passing.'],
            rules: [
                ['Выбор события занимает ваш ход и открывает один из вариантов ответа (A, B, …).', 'Taking an event uses your turn and resolves one of its options (A, B, …).'],
                ['Нажмите на подсвеченное название страны или области в тексте события, чтобы сразу увидеть её на карте.', 'Click any highlighted realm or area name inside an event to locate it on the map.'],
            ],
            related: ['act.pass'],
        },
        idea: {
            icon: 'book', tone: 'adm', cat: ['Держава', 'Realm'],
            title: ['Идея', 'Idea'],
            summary: ['Постоянное улучшение державы в ветках УПР, ДИП или ВОЕН. Изучается во вкладке «Держава».', 'A permanent realm upgrade in ADM, DIP, or MIL, researched in the Realm tab.'],
            rules: [
                ['Требует указанное количество власти монарха и тратит основной ход.', 'Costs the listed monarch power and takes your main action.'],
                ['Даёт долгосрочные бонусы на всю оставшуюся кампанию.', 'Grants lasting bonuses for the rest of the campaign.'],
            ],
            related: ['monarchPower', 'adm', 'dip', 'mil'],
        },
        secondaryEffects: {
            icon: 'book', tone: 'gold', cat: ['Событие', 'Event'],
            title: ['Последующие эффекты', 'Subsequent effects'],
            summary: ['Значки внизу события разрешаются слева направо после основного текста. У невыбранных событий основной текст не действует, но последующие эффекты разрешаются после выбора событий.', 'Bottom symbols resolve left to right after the main text. Unchosen Events skip their main text but their subsequent effects resolve after Event selection.'],
            rules: [['Эффекты выполняются автоматически; если требуется выбор, игра запрашивает решение.', 'Effects resolve automatically; the game prompts when a choice is needed.']],
            related: ['event', 'unrest', 'rebelDice', 'mortality'],
        },
        secondaryUnrest: {
            icon: 'rebel', tone: 'gold', cat: ['Последующий эффект', 'Subsequent effect'],
            title: ['Беспокойство и восстания', 'Unrest and Rebellion'],
            summary: ['За каждый город или вассала с беспокойством в области бросается кубик мятежников. Занятые и повстанческие города не учитываются. При выборе события действующая держава бросает не более одного кубика; игра запросит выбор. Для бота бросается не более пяти кубиков.', 'One Rebel Die is rolled per Town or Vassal with counted Unrest, area by area; occupied and rebel towns do not count. For a chosen event the active Realm rolls at most one die and chooses when needed. A bot rolls at most five dice.'],
            rules: [], related: ['unrest', 'rebelDice'],
        },
        secondaryNative: {
            icon: 'colonist', tone: 'gold', cat: ['Последующий эффект', 'Subsequent effect'],
            title: ['Восстание туземцев', 'Native Uprising'],
            summary: ['Державы теряют колониста и получают беспокойство в дальнем городе; действующая держава может избежать одного из этих эффектов.', 'Realms lose a Colonist and gain Unrest in a Distant Town; the active Realm can avoid one effect.'],
            rules: [], related: ['colonist', 'unrest'],
        },
        secondaryLostAtSea: {
            icon: 'ship', tone: 'gold', cat: ['Последующий эффект', 'Subsequent effect'],
            title: ['Потеря в море', 'Lost at Sea'],
            summary: ['Каждая другая держава теряет корабль, который не находится рядом с дружественным портом.', 'Each other Realm loses a Ship not adjacent to a friendly Port.'],
            rules: [], related: ['ships', 'port'],
        },
        secondaryPirates: {
            icon: 'anchor', tone: 'gold', cat: ['Последующий эффект', 'Subsequent effect'],
            title: ['Пираты', 'Pirates'],
            summary: ['Пират появляется в морском торговом узле; если требуется, игра запросит выбор узла.', 'A Pirate is placed in a Maritime Trade Node; the game prompts for a node when needed.'],
            rules: [], related: ['pirates', 'tradeNode'],
        },
        secondaryCardinal: {
            icon: 'mitre', tone: 'gold', cat: ['Последующий эффект', 'Subsequent effect'],
            title: ['Смерть кардинала', 'Cardinal dies'],
            summary: ['Один кардинал, кроме кардинала Рима, покидает Курию.', 'One Cardinal other than the Cardinal of Rome leaves the Curia.'],
            rules: [], related: ['cardinal'],
        },
        secondaryAttrition: {
            icon: 'swords', tone: 'gold', cat: ['Последующий эффект', 'Subsequent effect'],
            title: ['Истощение войск', 'Attrition'],
            summary: ['Каждая воюющая держава теряет один сухопутный отряд за каждые четыре развёрнутых. Держава, выбравшая событие, не несёт этих потерь.', 'Each Realm at War loses one Land Unit per four deployed. The Realm that chose the Event is exempt.'],
            rules: [], related: ['army', 'act.declareWar'],
        },
        secondaryDisloyal: {
            icon: 'vassal', tone: 'gold', cat: ['Последующий эффект', 'Subsequent effect'],
            title: ['Непокорные вассалы', 'Disloyal Vassals'],
            summary: ['Непокорные вассалы вызывают беспокойство и могут поднять восстание.', 'Disloyal Vassals cause Unrest and may rebel.'],
            rules: [], related: ['vassal', 'unrest', 'rebels'],
        },
        secondaryDnpr: {
            icon: 'minor', tone: 'gold', cat: ['Последующий эффект', 'Subsequent effect'],
            title: ['Расширение динамических держав', 'Dynamic Realm expansion'],
            summary: ['Динамические малые державы указанных цветов могут расшириться.', 'Dynamic Non-Player Realms of the indicated colours may expand.'],
            rules: [], related: ['npr'],
        },
        secondaryReligious: {
            icon: 'cross', tone: 'gold', cat: ['Последующий эффект', 'Subsequent effect'],
            title: ['Распространение религии', 'Religious spread'],
            summary: ['Рядом с группой протестантских или контрреформированных областей положите жетон той же веры. Православные и мусульманские области выбрать нельзя.', 'Place a matching faith token next to a cluster of Protestant or Counter-Reformed areas. Orthodox and Muslim areas cannot be chosen.'],
            rules: [], related: ['stateReligion'],
        },
        secondaryRevolution: {
            icon: 'torch', tone: 'gold', cat: ['Последующий эффект', 'Subsequent effect'],
            title: ['Распространение революции', 'Revolution spreads'],
            summary: ['Положите революционный жетон рядом с группой таких жетонов. Если на карте их ещё нет, положите по одному в две столичные области держав игроков.', 'Place a Revolutionary token next to a Revolutionary cluster. If none are on the board, place one in each of two player capital areas.'],
            rules: [], related: ['revolution'],
        },
        secondaryPowerStruggle: {
            icon: 'target', tone: 'gold', cat: ['Последующий эффект', 'Subsequent effect'],
            title: ['Борьба за власть', 'Power Struggle'],
            summary: ['Предстоящая борьба за власть становится активной, если сценарий допускает этот символ. Сам по себе символ очков не приносит.', 'The Upcoming Power Struggle becomes Active if the scenario permits this symbol. The symbol itself awards no points.'],
            rules: [], related: ['battleground', 'prestige'],
        },
        estatesGeneral: {
            icon: 'crown', tone: 'dip', cat: ['Держава', 'Realm'],
            title: ['Генеральные штаты', 'Estates-General'],
            summary: ['Особый «правитель» Нидерландов до Голландского восстания: страной правит собрание сословий, а не монарх.', 'The special “ruler” of the Netherlands before the Dutch Revolt: an assembly of the estates governs instead of a monarch.'],
            rules: [
                ['Пока правитель — Генеральные штаты, Нидерланды не объявляют войн (но могут откликаться на призыв союзников) и не заключают династических браков.', 'While the Estates-General rule, the Netherlands may not Declare War (they may still answer Allies’ calls to arms) nor enter Royal Marriages.'],
                ['Сменяется обычным правителем по событию «Голландцы объявляют независимость».', 'Replaced by an ordinary Ruler when the “Dutch Declare Independence” Event resolves.'],
            ],
            related: ['ruler', 'marriage', 'alliance'],
        },
        peaceKeep: {
            icon: 'scroll', tone: 'gold', cat: ['Фаза мира', 'Peace phase'],
            title: ['Сохранить положение (мирное условие)', 'Keep Current Board State (peace term)'],
            summary: ['Мирное условие при частичной или полной победе: занятые столицы возвращаются владельцам за выкуп 10 дукатов, остальные занятые провинции каждая сторона оставляет себе.', 'A peace term on Partial or Total Victory: occupied Capitals go back to their owners for a 10-ducat ransom; every other occupied Province stays with its occupier.'],
            rules: [
                ['Победитель вместо этого может обменять занятые провинции на равные по налогу, вернуть их за 3 дуката за налог или освободить нечужие ядра ради престижа.', 'The Victor may instead swap occupied Provinces for equal tax value, return them for 3 ducats per tax value, or Liberate non-core Provinces for Prestige.'],
                ['Доступно против игроков, ботов и ННИД; занимать столицу проигравшего не требуется.', 'Available against players, bots and NPRs; occupying the Loser’s Capital is not required.'],
            ],
            related: ['act.peace', 'occupation', 'peaceAnnex'],
        },
        peaceAnnex: {
            icon: 'scroll', tone: 'gold', cat: ['Фаза мира', 'Peace phase'],
            title: ['Полная аннексия (мирное условие)', 'Full Annexation (peace term)'],
            summary: ['Мирное условие только при полной победе над ботом или ННИД: все законные провинции проигравшего целиком входят в державу победителя.', 'A peace term on Total Victory against a Bot or NPR only: all of the Loser’s de jure Provinces are fully incorporated into the Victor’s Realm.'],
            rules: [
                ['Против державы игрока недоступна — максимум унижение или вассализация.', 'Not available against a player realm — Humiliation or Vassalization at most.'],
                ['С аннексированных провинций снимаются жетоны союзов, браков, войны и оккупации; если проигравший был активным союзником игрока, тот теряет 2 престижа.', 'Alliance, Royal Marriage, War and Occupied tokens leave the annexed Provinces; if the Loser was an Active Ally of a player, that player loses 2 Prestige.'],
                ['Сбросив претензию в области с аннексированными провинциями, можно снять там 2 беспорядка.', 'Discarding a Claim in an Area with annexed Provinces also removes 2 Unrest there.'],
            ],
            related: ['act.peace', 'vassal', 'peaceKeep'],
        },
        administrativeSkill: {
            icon: 'crown', tone: 'adm', cat: ['Двор', 'Court'],
            title: ['Суммарный административный навык', 'Administrative Skill Total'],
            summary: ['Для этой проверки сложите число управления у правителя и число навыка у административного советника.', 'For this check, add the ruler’s Administrative skill and the Administrative advisor’s skill.'],
            rules: [
                ['Пример: правитель 2 + советник 1 = 3. Требование карты «не менее 3» выполнено.', 'Example: ruler 2 + advisor 1 = 3, meeting the card’s requirement of at least 3.'],
                ['Если советника этого типа нет, считайте только число правителя (советник = 0). Посмотреть оба числа можно в окнах правителя и советников в верхней панели.', 'Without an Administrative advisor, count only the ruler’s number (advisor = 0). Find both numbers in the ruler and advisor windows in the top bar.'],
                ['Не путайте с текущим запасом административной власти: проверка ничего не тратит.', 'This is not the current Administrative Power balance; the check spends nothing.'],
            ],
            related: ['ruler', 'advisor', 'adm'],
        },
        advisor: {
            icon: 'crown', tone: 'gold', cat: ['Двор', 'Court'],
            title: ['Советник', 'Advisor'],
            summary: ['Специалист при дворе, дающий постоянный бонус за небольшое содержание каждый раунд.', 'A court specialist granting a permanent bonus for a small upkeep each round.'],
            rules: [
                ['Нанимается с карты действий в руке — малое действие (ход не тратит). Максимум 1 советник каждого типа (УПР/ДИП/ВОЕН).', 'Appointed from an action card in hand as a minor action. Max 1 advisor per type (ADM/DIP/MIL).'],
                ['Навык советника прибавляется к доходу власти монарха.', 'Advisor skill is added to monarch power income.'],
                ['Можно в любой момент снять во вкладке «Держава», чтобы сэкономить дукаты.', 'Can be dismissed anytime in the Realm tab to save ducats.'],
            ],
            related: ['actionCard', 'leader', 'ruler', 'mortality', 'ducats'],
        },
        ruler: {
            icon: 'crown', tone: 'gold', cat: ['Двор', 'Court'],
            title: ['Правитель (и междуцарствие)', 'Ruler (& Interregnum)'],
            summary: ['Глава вашей державы. Его три навыка (УПР / ДИП / ВОЕН) задают ваш доход власти монарха в фазе IV.', 'Head of your realm. Their three skills (ADM / DIP / MIL) set your monarch power income in Phase IV.'],
            rules: [
                ['В конце раунда проверяется символ смертности правителя. После смерти возможен спор за наследство и выборы Императора СРИ.', 'During Cleanup the ruler\'s mortality symbol is rolled. Death may trigger disputed succession or HRE elections.'],
                ['Во время междуцарствия (пока нет правителя) каждый навык равен 1.', 'During an Interregnum (no ruler), every skill counts as 1.'],
            ],
            related: ['monarchPower', 'mortality', 'illHealth', 'disputedSuccession', 'advisor'],
        },
        leader: {
            icon: 'swords', tone: 'mil', cat: ['Двор', 'Court'],
            title: ['Полководец (генерал / адмирал)', 'Leader (General / Admiral)'],
            summary: ['Командующий, добавляющий бонусные боевые кубики в сражениях (1 полководец на сторону).', 'Commander adding bonus battle dice in combat (1 leader per side).'],
            rules: [
                ['Назначается с карты действий в руке за указанную военную власть (малое действие). Генерал командует на суше, адмирал — в море.', 'Appointed from an action card in hand for its listed MIL (minor action). Generals lead on land; admirals lead at sea.'],
                ['Погибает при выпадении символа смертности или получении 2 маркеров нездоровья.', 'Dies if their mortality symbol is rolled or upon taking 2 ill-health tokens.'],
            ],
            related: ['act.fight', 'battleDice', 'mortality', 'advisor', 'actionCard'],
        },
        botPower: {
            icon: 'bot', tone: 'muted', cat: ['Боты', 'Bots'],
            title: ['Сила бота', 'Bot Power'],
            summary: ['Число у имени бота в списке держав — сколько действий бот ещё может оплатить в этом раунде. Каждое действие бота списывает очки; на действие без очков бот не способен.', "The number beside the bot's name in the roster — how many actions the bot can still pay for this round. Every bot action spends points; without points the action does not happen."],
            rules: [
                ['В фазе дохода запас растёт: каждые 5 дукатов дохода дают 1 очко (не больше 5 очков за раунд), каждый жетон процентов по займам списывает 1 очко. Неизрасходованные очки переходят в следующий раунд.', 'In Income the pool grows: every 5 ducats of income give 1 point (at most 5 per round), and each interest token costs 1 point. Unspent points carry over to the next round.'],
                ['Надбавки: бот, прошедший первым, получает +2 очка, вторым — +1; держава с 20+ малыми или 8+ большими городами получает ещё +1; сценарий может задать стартовую силу сам.', 'Bonuses: the first bot to Pass gains +2, the second +1; a realm with 20+ small or 8+ large towns gains another +1; a scenario may set the starting power itself.'],
                ['Сила 1–2 — бот почти бездействует; 5–6 — обычный темп; 9 и больше — бот успевает почти всё за раунд.', 'Power 1–2 means a barely active bot; 5–6 a normal pace; 9+ means the bot can do almost everything in a round.'],
            ],
            related: ['act.bot', 'act.autobot', 'monarchPower'],
        },
    },

    /** Glossary phrase stems/forms for auto-underlining in prose (lowercased). */
    termPhrases: {
        ru: [
            ['золотая провинция', 'goldProvince'], ['золотые провинции', 'goldProvince'], ['золотых провинций', 'goldProvince'], ['золотыми провинциями', 'goldProvince'], ['золотую провинцию', 'goldProvince'],
            ['жетон расширенной торговли', 'expandedTrade'], ['жетона расширенной торговли', 'expandedTrade'], ['расширенной торговли', 'expandedTrade'],
            ['суммарный административный навык', 'administrativeSkill'], ['административный навык', 'administrativeSkill'], ['административного навыка', 'administrativeSkill'],
            ['династический брак', 'marriage'], ['династического брака', 'marriage'], ['династическому браку', 'marriage'],
            ['династическим браком', 'marriage'], ['династическом браке', 'marriage'], ['династические браки', 'marriage'],
            ['династических браков', 'marriage'], ['династических брака', 'marriage'], ['династическими браками', 'marriage'],
            ['брак', 'marriage'], ['брака', 'marriage'], ['браку', 'marriage'], ['браком', 'marriage'], ['браке', 'marriage'],
            ['браки', 'marriage'], ['браков', 'marriage'], ['бракам', 'marriage'], ['браками', 'marriage'], ['браках', 'marriage'],
            ['жетон спорного наследства', 'disputedSuccession'], ['жетоном спорного наследства', 'disputedSuccession'], ['спорное наследство', 'disputedSuccession'], ['спорного наследства', 'disputedSuccession'],
            ['жетон cb', 'cbToken'], ['крестовый поход', 'crusade'], ['крестового похода', 'crusade'], ['жетон отлучения', 'excommunication'], ['принятие призыва', 'alliance'],
            ['спорное наследование', 'disputedSuccession'], ['спорного наследования', 'disputedSuccession'], ['спорном наследовании', 'disputedSuccession'],
            ['щитовая область', 'core'], ['щитовой области', 'core'], ['щитовую область', 'core'], ['щитовые области', 'core'], ['щитовых областей', 'core'],
            ['щитовой жетон', 'core'], ['щитовые жетоны', 'core'], ['щитовых жетонов', 'core'], ['щитовым жетоном', 'core'],
            ['щитовая', 'core'], ['щитовой', 'core'], ['щитовую', 'core'], ['щитовые', 'core'],
            ['государственная религия', 'stateReligion'], ['государственную религию', 'stateReligion'], ['государственной религии', 'stateReligion'],
            ['имперский авторитет', 'imperialAuthority'], ['имперского авторитета', 'imperialAuthority'], ['имперским авторитетом', 'imperialAuthority'],
            ['торговый узел', 'tradeNode'], ['торгового узла', 'tradeNode'], ['торговому узлу', 'tradeNode'], ['торговом узле', 'tradeNode'],
            ['торговые узлы', 'tradeNode'], ['торговых узлов', 'tradeNode'], ['торговых узлах', 'tradeNode'], ['торговых узла', 'tradeNode'],
            ['торговая мощь', 'tradePower'], ['торговой мощи', 'tradePower'], ['торговую мощь', 'tradePower'], ['торговой мощью', 'tradePower'],
            ['малая держава', 'npr'], ['малой державы', 'npr'], ['малой державе', 'npr'], ['малую державу', 'npr'], ['малой державой', 'npr'],
            ['малые державы', 'npr'], ['малых держав', 'npr'], ['малым державам', 'npr'], ['малыми державами', 'npr'],
            ['дмд', 'npr'], ['нпд', 'npr'],
            ['поле борьбы', 'battleground'], ['поля борьбы', 'battleground'], ['полю борьбы', 'battleground'], ['полем борьбы', 'battleground'],
            ['вне сри', 'notHre'],
            ['священная римская империя', 'hre'], ['священной римской империи', 'hre'], ['священную римскую империю', 'hre'], ['сри', 'hre'],
            ['административная власть', 'adm'], ['административной власти', 'adm'], ['административную власть', 'adm'],
            ['дипломатическая власть', 'dip'], ['дипломатической власти', 'dip'], ['дипломатическую власть', 'dip'],
            ['военная власть', 'mil'], ['военной власти', 'mil'], ['военную власть', 'mil'],
            ['власть монарха', 'monarchPower'], ['власти монарха', 'monarchPower'], ['властью монарха', 'monarchPower'],
            ['базовый налоговый доход', 'tax'], ['базового налога', 'tax'], ['базовый налог', 'tax'],
            ['белый мир', 'act.peace'], ['белого мира', 'act.peace'], ['белым миром', 'act.peace'],
            ['повод для войны', 'claim'], ['повода для войны', 'claim'],
            ['крупный город', 'town'], ['крупного города', 'town'], ['крупном городе', 'town'], ['крупные города', 'town'], ['крупных городов', 'town'], ['крупных города', 'town'],
            ['малый город', 'town'], ['малого города', 'town'], ['малом городе', 'town'], ['малые города', 'town'], ['малых городов', 'town'], ['малых города', 'town'],
            ['влияние', 'influence'], ['влияния', 'influence'], ['влиянию', 'influence'], ['влиянием', 'influence'], ['влиянии', 'influence'],
            ['претензия', 'claim'], ['претензии', 'claim'], ['претензию', 'claim'], ['претензий', 'claim'], ['претензией', 'claim'], ['претензиями', 'claim'], ['претензиях', 'claim'],
            ['стабильность', 'stability'], ['стабильности', 'stability'], ['стабильностью', 'stability'],
            ['престиж', 'prestige'], ['престижа', 'prestige'], ['престижу', 'prestige'], ['престижем', 'prestige'],
            ['беспорядки', 'unrest'], ['беспорядков', 'unrest'], ['беспорядкам', 'unrest'], ['беспорядками', 'unrest'], ['беспорядках', 'unrest'],
            ['мятежник', 'rebels'], ['мятежники', 'rebels'], ['мятежников', 'rebels'], ['мятежникам', 'rebels'], ['мятежниками', 'rebels'],
            ['повстанцы', 'rebels'], ['повстанцев', 'rebels'], ['повстанческих', 'rebels'], ['повстанческие', 'rebels'],
            ['развёрнут', 'army'], ['развёрнуты', 'army'], ['развёрнутых', 'army'], ['развернут', 'army'], ['развернуты', 'army'], ['развернутых', 'army'],
            ['сюзерен', 'vassal'], ['сюзерена', 'vassal'], ['сюзеренитет', 'vassal'], ['сюзеренитетом', 'vassal'],
            ['вассал', 'vassal'], ['вассала', 'vassal'], ['вассалу', 'vassal'], ['вассалом', 'vassal'],
            ['вассалы', 'vassal'], ['вассалов', 'vassal'], ['вассалам', 'vassal'], ['вассалами', 'vassal'],
            ['вассализируйте', 'vassal'], ['вассализировать', 'vassal'], ['вассализация', 'vassal'], ['вассализации', 'vassal'], ['вассалитет', 'vassal'],
            ['союз', 'alliance'], ['союза', 'alliance'], ['союзу', 'alliance'], ['союзом', 'alliance'], ['союзе', 'alliance'],
            ['союзы', 'alliance'], ['союзов', 'alliance'], ['союзам', 'alliance'], ['союзами', 'alliance'], ['союзах', 'alliance'],
            ['перемирие', 'truce'], ['перемирия', 'truce'], ['перемирию', 'truce'], ['перемирием', 'truce'], ['перемирии', 'truce'],
            ['курфюрст', 'elector'], ['курфюрста', 'elector'], ['курфюрсту', 'elector'], ['курфюрстом', 'elector'],
            ['курфюрсты', 'elector'], ['курфюрстов', 'elector'], ['курфюрстам', 'elector'], ['курфюрстами', 'elector'], ['курфюрстах', 'elector'],
            ['кардинал', 'cardinal'], ['кардинала', 'cardinal'], ['кардиналов', 'cardinal'], ['кардиналы', 'cardinal'],
            ['курия', 'cardinal'], ['курии', 'cardinal'], ['курию', 'cardinal'], ['курией', 'cardinal'],
            ['контрреформация', 'counterReformed'], ['контрреформации', 'counterReformed'], ['контрреформацию', 'counterReformed'], ['контрреформацией', 'counterReformed'],
            ['католичество', 'catholic'], ['католичества', 'catholic'], ['католичеству', 'catholic'], ['католическая', 'catholic'], ['католической', 'catholic'], ['католические', 'catholic'], ['католических', 'catholic'],
            ['православие', 'orthodox'], ['православия', 'orthodox'], ['православию', 'orthodox'], ['православная', 'orthodox'], ['православной', 'orthodox'], ['православные', 'orthodox'], ['православных', 'orthodox'],
            ['ислам', 'muslim'], ['ислама', 'muslim'], ['исламу', 'muslim'], ['мусульманская', 'muslim'], ['мусульманской', 'muslim'], ['мусульманские', 'muslim'], ['мусульманских', 'muslim'],
            ['смешанная вера', 'diverse'], ['смешанной веры', 'diverse'], ['смешанной верой', 'diverse'],
            ['протестантизм', 'protestant'], ['протестантизма', 'protestant'], ['протестантизму', 'protestant'], ['реформация', 'protestant'], ['реформации', 'protestant'],
            ['колонист', 'colonist'], ['колониста', 'colonist'], ['колонисты', 'colonist'], ['колонистов', 'colonist'],
            ['исследование', 'act.explore'], ['исследования', 'act.explore'], ['исследованию', 'act.explore'], ['исследованием', 'act.explore'], ['исследовать', 'act.explore'],
            ['набор', 'act.recruit'], ['набора', 'act.recruit'], ['набору', 'act.recruit'], ['набором', 'act.recruit'],
            ['колонизация', 'act.colonize'], ['колонизации', 'act.colonize'], ['колонизацию', 'act.colonize'],
            ['блокада', 'blockade'], ['блокады', 'blockade'], ['блокаду', 'blockade'], ['блокаде', 'blockade'], ['блокадой', 'blockade'],
            ['пират', 'pirates'], ['пирата', 'pirates'], ['пирату', 'pirates'], ['пиратом', 'pirates'], ['пираты', 'pirates'], ['пиратов', 'pirates'], ['пиратам', 'pirates'], ['пиратами', 'pirates'],
            ['купец', 'merchant'], ['купца', 'merchant'], ['купцу', 'merchant'], ['купцы', 'merchant'], ['купцов', 'merchant'], ['купцами', 'merchant'],
            ['заём', 'loan'], ['займа', 'loan'], ['займу', 'loan'], ['займом', 'loan'], ['займе', 'loan'],
            ['займы', 'loan'], ['займов', 'loan'], ['займам', 'loan'], ['займами', 'loan'],
            ['банкротство', 'loan'], ['банкротства', 'loan'], ['банкротстве', 'loan'],
            ['осада', 'act.siege'], ['осады', 'act.siege'], ['осаду', 'act.siege'], ['осаде', 'act.siege'], ['осадой', 'act.siege'],
            ['оккупация', 'occupation'], ['оккупации', 'occupation'], ['оккупацию', 'occupation'], ['оккупирован', 'occupation'], ['оккупированный', 'occupation'], ['оккупированные', 'occupation'], ['оккупированных', 'occupation'],
            ['оккупируйте', 'occupation'], ['окупируйте', 'occupation'], ['занимайте', 'occupation'], ['займите', 'occupation'], ['оккупировав', 'occupation'], ['заняв', 'occupation'],
            ['владейте', 'own'], ['владеющая', 'own'], ['владеющий', 'own'],
            ['занимать', 'occupation'], ['занимаете', 'occupation'], ['занимает', 'occupation'], ['занять', 'occupation'], ['заняты', 'occupation'], ['занят', 'occupation'], ['занятый', 'occupation'], ['занятые', 'occupation'], ['занятых', 'occupation'], ['оккупировать', 'occupation'], ['оккупируете', 'occupation'], ['оккупирует', 'occupation'],
            ['владеть', 'own'], ['владеете', 'own'], ['владеет', 'own'], ['владение', 'own'], ['владения', 'own'], ['владении', 'own'], ['владений', 'own'], ['владея', 'own'], ['владелец', 'own'], ['владельцу', 'own'], ['владельца', 'own'], ['владельцем', 'own'],
            ['крепость', 'fortress'], ['крепости', 'fortress'], ['крепостей', 'fortress'], ['крепостью', 'fortress'],
            ['артиллерия', 'artillery'], ['артиллерии', 'artillery'], ['артиллерию', 'artillery'], ['артиллерией', 'artillery'],
            ['кавалерия', 'cavalry'], ['кавалерии', 'cavalry'], ['кавалерию', 'cavalry'], ['кавалерией', 'cavalry'],
            ['пехота', 'infantry'], ['пехоты', 'infantry'], ['пехоту', 'infantry'], ['пехотой', 'infantry'],
            ['лёгкий корабль', 'lightShip'], ['лёгкого корабля', 'lightShip'], ['лёгкому кораблю', 'lightShip'], ['лёгким кораблём', 'lightShip'], ['лёгком корабле', 'lightShip'],
            ['лёгкие корабли', 'lightShip'], ['лёгких кораблей', 'lightShip'], ['лёгких корабля', 'lightShip'], ['лёгким кораблям', 'lightShip'], ['лёгкими кораблями', 'lightShip'], ['лёгких кораблях', 'lightShip'],
            ['легкий корабль', 'lightShip'], ['легкого корабля', 'lightShip'], ['легкие корабли', 'lightShip'], ['легких кораблей', 'lightShip'], ['легких корабля', 'lightShip'],
            ['тяжёлый корабль', 'heavyShip'], ['тяжёлого корабля', 'heavyShip'], ['тяжёлому кораблю', 'heavyShip'], ['тяжёлым кораблём', 'heavyShip'], ['тяжёлом корабле', 'heavyShip'],
            ['тяжёлые корабли', 'heavyShip'], ['тяжёлых кораблей', 'heavyShip'], ['тяжёлых корабля', 'heavyShip'], ['тяжёлым кораблям', 'heavyShip'], ['тяжёлыми кораблями', 'heavyShip'], ['тяжёлых кораблях', 'heavyShip'],
            ['тяжелый корабль', 'heavyShip'], ['тяжелого корабля', 'heavyShip'], ['тяжелые корабли', 'heavyShip'], ['тяжелых кораблей', 'heavyShip'], ['тяжелых корабля', 'heavyShip'],
            ['галера', 'galley'], ['галеры', 'galley'], ['галере', 'galley'], ['галеру', 'galley'], ['галерой', 'galley'], ['галер', 'galley'], ['галерам', 'galley'], ['галерами', 'galley'], ['галерах', 'galley'],
            ['корабль', 'ships'], ['корабля', 'ships'], ['кораблю', 'ships'], ['кораблём', 'ships'], ['корабле', 'ships'],
            ['корабли', 'ships'], ['кораблей', 'ships'], ['кораблям', 'ships'], ['кораблями', 'ships'], ['кораблях', 'ships'],
            ['флот', 'ships'], ['флота', 'ships'], ['флоту', 'ships'], ['флотом', 'ships'], ['флоте', 'ships'], ['флоты', 'ships'], ['флотов', 'ships'], ['флотами', 'ships'],
            ['ячейка охраны', 'tradePower'], ['ячейку охраны', 'tradePower'], ['ячейки охраны', 'tradePower'], ['ячейках охраны', 'tradePower'], ['ячейкам охраны', 'tradePower'], ['слот охраны', 'tradePower'], ['слоты охраны', 'tradePower'], ['слотах охраны', 'tradePower'],
            ['порт', 'port'], ['порта', 'port'], ['порту', 'port'], ['портом', 'port'], ['порте', 'port'], ['порты', 'port'], ['портов', 'port'], ['портам', 'port'], ['портами', 'port'], ['портах', 'port'],
            ['генерал', 'leader'], ['генерала', 'leader'], ['генералу', 'leader'], ['генералом', 'leader'], ['генерале', 'leader'], ['генералы', 'leader'], ['генералов', 'leader'], ['генералами', 'leader'],
            ['адмирал', 'leader'], ['адмирала', 'leader'], ['адмиралу', 'leader'], ['адмиралом', 'leader'], ['адмирале', 'leader'], ['адмиралы', 'leader'], ['адмиралов', 'leader'], ['адмиралами', 'leader'],
            ['правитель', 'ruler'], ['правителя', 'ruler'], ['правителю', 'ruler'], ['правителем', 'ruler'], ['правителе', 'ruler'], ['правители', 'ruler'], ['правителей', 'ruler'],
            ['междуцарствие', 'ruler'], ['междуцарствия', 'ruler'], ['междуцарствии', 'ruler'],
            ['смертность', 'mortality'], ['смертности', 'mortality'], ['нездоровье', 'illHealth'], ['нездоровья', 'illHealth'],
            ['император', 'emperor'], ['императора', 'emperor'], ['императору', 'emperor'], ['императором', 'emperor'], ['императоре', 'emperor'],
            ['союзник', 'alliance'], ['союзника', 'alliance'], ['союзнику', 'alliance'], ['союзником', 'alliance'], ['союзники', 'alliance'], ['союзников', 'alliance'], ['союзникам', 'alliance'], ['союзниками', 'alliance'],
            ['наёмный', 'mercenary'], ['наёмного', 'mercenary'], ['наёмному', 'mercenary'], ['наёмным', 'mercenary'], ['наёмная', 'mercenary'], ['наёмной', 'mercenary'], ['наёмную', 'mercenary'], ['наёмные', 'mercenary'], ['наёмных', 'mercenary'], ['наёмными', 'mercenary'],
            ['наёмники', 'mercenary'], ['наёмников', 'mercenary'], ['наёмникам', 'mercenary'], ['наёмниками', 'mercenary'],
            ['резерв', 'manpower'], ['резерва', 'manpower'], ['резерву', 'manpower'], ['резерве', 'manpower'],
            ['революция', 'revolution'], ['революции', 'revolution'], ['революцию', 'revolution'],
            ['советник', 'advisor'], ['советника', 'advisor'], ['советники', 'advisor'], ['советников', 'advisor'],
            ['полководец', 'leader'], ['полководца', 'leader'], ['полководцы', 'leader'], ['полководцев', 'leader'],
            ['дукат', 'ducats'], ['дуката', 'ducats'], ['дукатов', 'ducats'], ['дукаты', 'ducats'], ['дукатами', 'ducats'], ['дукатах', 'ducats'],
            ['налог', 'tax'], ['налога', 'tax'], ['налоги', 'tax'], ['налогов', 'tax'], ['налогом', 'tax'],
            ['уставший', 'manpower'], ['уставшие', 'manpower'], ['уставших', 'manpower'], ['уставшим', 'manpower'], ['уставшими', 'manpower'],
            ['истощите', 'manpower'], ['истощить', 'manpower'], ['истощённый', 'manpower'], ['истощённых', 'manpower'],
            ['витрина', 'displayCard'], ['витрины', 'displayCard'], ['витрину', 'displayCard'], ['витрине', 'displayCard'],
            ['колония', 'act.colonize'], ['колонии', 'act.colonize'], ['колонию', 'act.colonize'], ['колонией', 'act.colonize'], ['колоний', 'act.colonize'], ['колониям', 'act.colonize'], ['колониях', 'act.colonize'],
            ['полная аннексия', 'peaceAnnex'], ['полной аннексии', 'peaceAnnex'], ['полную аннексию', 'peaceAnnex'], ['полной аннексией', 'peaceAnnex'],
            ['сохранить положение', 'peaceKeep'], ['сохранение положения', 'peaceKeep'], ['сохранения положения', 'peaceKeep'], ['сохранением положения', 'peaceKeep'],
            ['генеральные штаты', 'estatesGeneral'], ['генеральных штатов', 'estatesGeneral'], ['генеральным штатам', 'estatesGeneral'], ['генеральными штатами', 'estatesGeneral'], ['генеральных штатах', 'estatesGeneral'],
            ['веха', 'milestone'], ['вехи', 'milestone'], ['вех', 'milestone'], ['веху', 'milestone'], ['вехой', 'milestone'], ['вехам', 'milestone'], ['вехами', 'milestone'], ['вехах', 'milestone'],
            ['тайное действие', 'covertAction'], ['тайного действия', 'covertAction'], ['тайному действию', 'covertAction'], ['тайным действием', 'covertAction'], ['тайные действия', 'covertAction'], ['тайных действий', 'covertAction'],
            ['заряды', 'displayCard'], ['зарядов', 'displayCard'], ['заряда', 'displayCard'], ['заряд', 'displayCard'],
            ['шпионская сеть', 'spyNetwork'], ['шпионской сети', 'spyNetwork'], ['шпионскую сеть', 'spyNetwork'],
            ['реакция', 'reaction'], ['реакции', 'reaction'], ['реакцию', 'reaction'], ['реакцией', 'reaction'],
            ['кубики мятежников', 'rebelDice'], ['кубиков мятежников', 'rebelDice'], ['кубика мятежников', 'rebelDice'], ['кубик мятежников', 'rebelDice'], ['кубиком мятежников', 'rebelDice'], ['кубы мятежников', 'rebelDice'],
            ['беспокойство', 'unrest'], ['беспокойства', 'unrest'], ['беспокойством', 'unrest'],
            ['последующие эффекты', 'secondaryEffects'], ['последующих эффектов', 'secondaryEffects'],
            ['вторичные эффекты', 'secondaryEffects'], ['вторичных эффектов', 'secondaryEffects'], ['вторичным эффектам', 'secondaryEffects'], ['вторичными эффектами', 'secondaryEffects'], ['вторичный эффект', 'secondaryEffects'], ['вторичного эффекта', 'secondaryEffects'],
            ['побочные эффекты', 'secondaryEffects'], ['побочных эффектов', 'secondaryEffects'], ['побочный эффект', 'secondaryEffects'], ['побочного эффекта', 'secondaryEffects'],
            ['изучить', 'idea'], ['изучите', 'idea'], ['изучение идеи', 'idea'], ['идея', 'idea'], ['идеи', 'idea'], ['идею', 'idea'], ['идей', 'idea'], ['идее', 'idea'], ['идеей', 'idea'], ['идеям', 'idea'], ['идеями', 'idea'], ['идеях', 'idea'],
            ['событие', 'event'], ['события', 'event'], ['событию', 'event'], ['событием', 'event'], ['событии', 'event'], ['событий', 'event'], ['событиям', 'event'], ['событиями', 'event'], ['событиях', 'event'],
            ['аннексия', 'act.peace'], ['аннексии', 'act.peace'], ['аннексировать', 'act.peace'], ['аннексируйте', 'act.peace'],
            ['унижение', 'act.peace'], ['унижения', 'act.peace'], ['отлучение', 'excommunication'], ['отлучения', 'excommunication'], ['отлучён', 'cardinal'],
            ['торговля', 'act.trade'], ['торговли', 'act.trade'], ['торговлю', 'act.trade'], ['торговле', 'act.trade'],
        ],
        en: [
            ['gold province', 'goldProvince'], ['gold provinces', 'goldProvince'],
            ['expanded trade token', 'expandedTrade'], ['expanded trade tokens', 'expandedTrade'],
            ['administrative skill total', 'administrativeSkill'], ['administrative skill', 'administrativeSkill'],
            ['royal marriage', 'marriage'], ['royal marriages', 'marriage'],
            ['disputed succession token', 'disputedSuccession'], ['disputed succession', 'disputedSuccession'],
            ['cb token', 'cbToken'], ['crusade', 'crusade'], ['call to arms', 'alliance'],
            ['state religion', 'stateReligion'],
            ['imperial authority', 'imperialAuthority'],
            ['trade node', 'tradeNode'], ['trade nodes', 'tradeNode'],
            ['trade power', 'tradePower'],
            ['monarch power', 'monarchPower'],
            ['administrative power', 'adm'], ['diplomatic power', 'dip'], ['military power', 'mil'],
            ['holy roman empire', 'hre'], ['hre', 'hre'], ['not hre', 'notHre'],
            ['counter-reformed', 'counterReformed'], ['counter-reformation', 'counterReformed'],
            ['catholic', 'catholic'], ['catholicism', 'catholic'], ['orthodox', 'orthodox'], ['orthodoxy', 'orthodox'], ['muslim', 'muslim'], ['islam', 'muslim'], ['diverse faiths', 'diverse'],
            ['base tax', 'tax'], ['tax', 'tax'],
            ['full annexation', 'peaceAnnex'], ['keep current board state', 'peaceKeep'], ['status quo', 'peaceKeep'],
            ['estates-general', 'estatesGeneral'], ['estates general', 'estatesGeneral'],
            ['milestone', 'milestone'], ['milestones', 'milestone'], ['rebel dice', 'rebelDice'], ['rebel die', 'rebelDice'], ['spy network', 'spyNetwork'], ['covert action', 'covertAction'], ['covert actions', 'covertAction'], ['reaction', 'reaction'],
            ['secondary effects', 'secondaryEffects'], ['secondary effect', 'secondaryEffects'], ['secondary event effects', 'secondaryEffects'],
            ['idea', 'idea'], ['ideas', 'idea'], ['event', 'event'], ['events', 'event'],
            ['white peace', 'act.peace'], ['casus belli', 'claim'],
            ['influence', 'influence'], ['claim', 'claim'], ['claims', 'claim'],
            ['core', 'core'], ['cores', 'core'],
            ['stability', 'stability'], ['prestige', 'prestige'],
            ['unrest', 'unrest'], ['rebel', 'rebels'], ['rebels', 'rebels'],
            ['vassal', 'vassal'], ['vassals', 'vassal'], ['vassalize', 'vassal'],
            ['alliance', 'alliance'], ['alliances', 'alliance'], ['marriage', 'marriage'],
            ['truce', 'truce'], ['truces', 'truce'],
            ['elector', 'elector'], ['electors', 'elector'],
            ['cardinal', 'cardinal'], ['cardinals', 'cardinal'], ['curia', 'cardinal'],
            ['protestant', 'protestant'], ['protestantism', 'protestant'], ['reformation', 'protestant'],
            ['colonist', 'colonist'], ['colonists', 'colonist'], ['colonize', 'act.colonize'],
            ['blockade', 'blockade'], ['pirate', 'pirates'], ['pirates', 'pirates'],
            ['merchant', 'merchant'], ['merchants', 'merchant'],
            ['loan', 'loan'], ['loans', 'loan'], ['interest', 'loan'], ['bankruptcy', 'loan'],
            ['siege', 'act.siege'], ['occupation', 'occupation'], ['occupy', 'occupation'], ['occupied', 'occupation'], ['occupies', 'occupation'],
            ['own', 'own'], ['owned', 'own'], ['owns', 'own'], ['ownership', 'own'], ['owner', 'own'],
            ['fortress', 'fortress'], ['fortresses', 'fortress'],
            ['artillery', 'artillery'], ['cavalry', 'cavalry'], ['infantry', 'infantry'],
            ['mercenary', 'mercenary'], ['mercenaries', 'mercenary'],
            ['manpower', 'manpower'], ['revolution', 'revolution'],
            ['advisor', 'advisor'], ['advisors', 'advisor'], ['leader', 'leader'],
            ['ducat', 'ducats'], ['ducats', 'ducats'],
            ['light ship', 'lightShip'], ['light ships', 'lightShip'],
            ['heavy ship', 'heavyShip'], ['heavy ships', 'heavyShip'],
            ['galley', 'galley'], ['galleys', 'galley'],
            ['ship', 'ships'], ['ships', 'ships'], ['fleet', 'ships'], ['fleets', 'ships'],
            ['trade protection', 'tradePower'],
            ['port', 'port'], ['ports', 'port'],
            ['general', 'leader'], ['generals', 'leader'], ['admiral', 'leader'], ['admirals', 'leader'],
            ['ruler', 'ruler'], ['rulers', 'ruler'], ['interregnum', 'ruler'],
            ['emperor', 'emperor'], ['ally', 'alliance'], ['allies', 'alliance'],
            ['mortality', 'mortality'], ['ill health', 'illHealth'],
            ['display card', 'displayCard'], ['colony', 'act.colonize'], ['colonies', 'act.colonize'],
            ['annex', 'act.peace'], ['excommunicate', 'cardinal'], ['excommunication', 'excommunication'], ['excommunicated', 'excommunication'],
            ['npr', 'npr'], ['dnpr', 'npr'], ['battleground', 'battleground'],
        ],
    },

    /** Hand-curated Russian aliases for frequent realms/regions in event cards. */
    ruMapAliases: [
        ['Мусковия', 'realm', 'muscovy'],
        ['Россия', 'realm', 'muscovy'],
        ['Османская империя', 'realm', 'ottomans'],
        ['Османы', 'realm', 'ottomans'],
        ['Папская область', 'realm', 'papal-states'],
        ['Папа', 'realm', 'papal-states'],
        ['Золотая Орда', 'realm', 'great-horde'],
        ['Великая Орда', 'realm', 'great-horde'],
        ['Крымское ханство', 'realm', 'crimea'],
        ['Ливонский орден', 'realm', 'livonian-order'],
        ['Тевтонский орден', 'realm', 'teutonic-order'],
        ['Речь Посполитая', 'realm', 'poland'],
        ['Великобритания', 'realm', 'england'],
        ['Испания', 'realm', 'spain'],
        ['Габсбурги', 'realm', 'austria'],
        ['Чехия', 'realm', 'bohemia'],
        ['Константинополь', 'city', 'Constantinople'],
        ['Стамбул', 'city', 'Constantinople'],
        ['Рим', 'city', 'Roma'],
        ['Вена', 'city', 'Wien'],
        ['Москва', 'city', 'Moskva'],
        ['Париж', 'city', 'Paris'],
        ['Лондон', 'city', 'London'],
        ['Венеция', 'realm', 'venice'],
        ['Генуя', 'realm', 'genoa'],
        ['Неаполь', 'realm', 'naples'],
        ['Милан', 'realm', 'milan'],
        ['Флоренция', 'realm', 'florence'],
        ['Савойя', 'realm', 'savoy'],
        ['Бургундия', 'realm', 'burgundy'],
        ['Бретань', 'realm', 'brittany'],
        ['Прованс', 'realm', 'provence'],
        ['Арагон', 'realm', 'aragon'],
        ['Кастилия', 'realm', 'castile'],
        ['Португалия', 'realm', 'portugal'],
        ['Гранада', 'realm', 'granada'],
        ['Наварра', 'realm', 'navarra'],
        ['Шотландия', 'realm', 'scotland'],
        ['Ирландия', 'area', 'IRELAND'],
        ['Уэльс', 'area', 'WALES & WESSEX'],
        ['Византия', 'realm', 'byzantium'],
        ['Сербия', 'realm', 'serbia'],
        ['Босния', 'realm', 'bosnia'],
        ['Валахия', 'realm', 'wallachia'],
        ['Молдавия', 'realm', 'moldavia'],
        ['Албания', 'realm', 'albania'],
        ['Венгрия', 'realm', 'hungary'],
        ['Польша', 'realm', 'poland'],
        ['Литва', 'realm', 'lithuania'],
        ['Богемия', 'realm', 'bohemia'],
        ['Австрия', 'realm', 'austria'],
        ['Бавария', 'realm', 'bavaria'],
        ['Саксония', 'realm', 'saxony'],
        ['Бранденбург', 'realm', 'brandenburg'],
        ['Пруссия', 'realm', 'brandenburg'],
        ['Швейцария', 'realm', 'switzerland'],
        ['Дания', 'realm', 'denmark'],
        ['Швеция', 'realm', 'sweden'],
        ['Норвегия', 'realm', 'norway'],
        ['Мамлюки', 'realm', 'mamluks'],
        ['Марокко', 'realm', 'morocco'],
        ['Тунис', 'realm', 'tunis'],
        ['Тлемсен', 'realm', 'tlemcen'],
        ['Персия', 'realm', 'persia'],
        ['Новгород', 'realm', 'novgorod'],
        ['Казань', 'realm', 'kazan'],
        ['Крым', 'realm', 'crimea'],
        ['Нидерланды', 'realm', 'netherlands'],
        ['Голландия', 'realm', 'holland'],
        ['Ла-Манш', 'sea', 'English Channel'],
        ['Средиземное море', 'sea', 'Western Mediterranean'],
        ['Чёрное море', 'sea', 'Black Sea'],
        ['Балтийское море', 'sea', 'Baltic Sea'],
        ['Северное море', 'sea', 'North Sea'],
        ['Адриатическое море', 'sea', 'Adriatic Sea'],
        ['Эгейское море', 'sea', 'Aegean Sea'],
    ],

    /** Very short or ambiguous words skipped from automatic map-entity linking. */
    _skipMapWords: new Set([
        'ко', 'по', 'ни', 'не', 'но', 'на', 'от', 'до', 'за', 'из', 'со', 'во', 'об',
        'мир', 'бар', 'тур', 'суд', 'бор', 'бой', 'ход', 'дом', 'год', 'час', 'род', 'дар', 'вес', 'век',
        'или', 'для', 'при', 'без', 'над', 'под', 'про', 'все', 'его', 'она', 'они', 'оно', 'вас', 'вам',
        'if', 'in', 'on', 'or', 'of', 'to', 'by', 'as', 'at', 'no', 'so', 'up', 'bar', 'may', 'can', 'man',
    ]),

    /** Glossary entry for a faith id as the boards print it (sunni/shia fold into Islam). */
    faithTerm(faith) {
        const key = String(faith || '').toLowerCase();
        return { catholic: 'catholic', 'counter-reformed': 'counterReformed', orthodox: 'orthodox', muslim: 'muslim', sunni: 'muslim', shia: 'muslim',
            protestant: 'protestant', diverse: 'diverse' }[key] || null;
    },
    resolveId(id) {
        if (!id) return null;
        if (Object.hasOwn(this.entries, id)) return id;
        const alias = this.aliases[id];
        return alias && Object.hasOwn(this.entries, alias) ? alias : null;
    },

    get(id) {
        const key = this.resolveId(id);
        return key ? this.entries[key] : null;
    },

    termForToken(raw) {
        const low = String(raw || '').trim().toLowerCase();
        return Object.hasOwn(this.tokenToTerm, low) ? this.tokenToTerm[low] : null;
    },

    termForAction(act) {
        const map = {
            draw: 'act.draw', collect: 'act.collect', move: 'act.move', marchFrom: 'act.move', marchTo: 'act.move',
            naval: 'act.naval', sailFrom: 'act.naval', sailTo: 'act.naval',
            build: 'act.recruit', recruit: 'act.recruit', quickInf: 'act.recruit',
            siege: 'act.siege', fight: 'act.fight', retreat: 'act.retreat',
            trade: 'act.trade', pass: 'act.pass', phase: 'act.phase',
            catalog: 'act.catalog', bot: 'act.bot', autobot: 'act.autobot',
            influence: 'act.influence', fabricate: 'act.fabricate', core: 'act.core',
            convert: 'act.convert', explore: 'act.explore', colonize: 'act.colonize',
            openDiplo: 'act.diplo', diplo: 'act.diplo', declareWar: 'act.declareWar',
            tradeLayer: 'tradeNode', openArea: 'town', openEvents: 'event',
        };
        return Object.hasOwn(map, act) ? map[act] : null;
    },

    /** Return parallel 6-case Russian declension [nom, gen, dat, acc, ins, pre] of one lowercased word. */
    _ruInflectWord(w) {
        if (!w || w.length < 3 || /^[0-9]+$/.test(w)) return [w, w, w, w, w, w];
        const dash = w.lastIndexOf('-');
        if (dash > 0 && dash < w.length - 1) {
            const head = w.slice(0, dash + 1), tail = w.slice(dash + 1);
            // Indeclinable foreign endings like Франш-Конте
            if (/[оеиуюэ]$/.test(tail) && !/(ая|яя|ый|ий|ой|ое|ее)$/.test(tail)) return [w, w, w, w, w, w];
            return this._ruInflectWord(tail).map(f => head + f);
        }
        // Adjectives first
        if (w.endsWith('ская') || w.endsWith('цкая') || w.endsWith('ная') || w.endsWith('ая')) {
            const s = w.slice(0, -2);
            return [w, s + 'ой', s + 'ой', s + 'ую', s + 'ой', s + 'ой'];
        }
        if (w.endsWith('яя')) {
            const s = w.slice(0, -2);
            return [w, s + 'ей', s + 'ей', s + 'юю', s + 'ей', s + 'ей'];
        }
        if (w.endsWith('ский') || w.endsWith('кий') || w.endsWith('гий') || w.endsWith('хий') || w.endsWith('ний') || w.endsWith('ий')) {
            const s = w.slice(0, -2);
            const isSoft = /[жчшщн]$/.test(s);
            return [w, s + (isSoft ? 'его' : 'ого'), s + (isSoft ? 'ему' : 'ому'), w, s + 'им', s + (isSoft ? 'ем' : 'ом')];
        }
        if (w.endsWith('ый') || w.endsWith('ой')) {
            const s = w.slice(0, -2);
            return [w, s + 'ого', s + 'ому', w, s + 'ым', s + 'ом'];
        }
        if (w.endsWith('ое') || w.endsWith('ее')) {
            const s = w.slice(0, -2), soft = w.endsWith('ее');
            return [w, s + (soft ? 'его' : 'ого'), s + (soft ? 'ему' : 'ому'), w, s + (soft ? 'им' : 'ым'), s + (soft ? 'ем' : 'ом')];
        }
        if (w.endsWith('ые') || w.endsWith('ие')) {
            const s = w.slice(0, -2), soft = w.endsWith('ие');
            return [w, s + (soft ? 'их' : 'ых'), s + (soft ? 'им' : 'ым'), w, s + (soft ? 'ими' : 'ыми'), s + (soft ? 'их' : 'ых')];
        }
        // Nouns
        if (w.endsWith('ия')) {
            const s = w.slice(0, -1);
            return [w, s + 'и', s + 'и', s + 'ю', s + 'ей', s + 'и'];
        }
        if (w.endsWith('я')) {
            const s = w.slice(0, -1);
            return [w, s + 'и', s + 'е', s + 'ю', s + 'ей', s + 'е'];
        }
        if (w.endsWith('а')) {
            const s = w.slice(0, -1);
            const velar = /[гкхжчшщ]$/.test(s);
            const sibilant = /[жчшщц]$/.test(s);
            return [w, s + (velar ? 'и' : 'ы'), s + 'е', s + 'у', s + (sibilant ? 'ей' : 'ой'), s + 'е'];
        }
        if (w === 'море') return ['море', 'моря', 'морю', 'море', 'морем', 'море'];
        if (w.endsWith('ь')) {
            const s = w.slice(0, -1);
            // Masculine soft-sign cities (Константинополь, Лиль, Севиль) vs feminine (Казань, Рязань, Тверь)
            const masc = /(поль|ль|нь|рь)$/.test(w) && /(поль|гель|сель|кель|бель|мель|тель)$/.test(w);
            return masc
                ? [w, s + 'я', s + 'ю', w, s + 'ем', s + 'е']
                : [w, s + 'и', s + 'и', w, s + 'ью', s + 'и'];
        }
        if (w.endsWith('ы')) {
            const s = w.slice(0, -1);
            return [w, s + 'ов', s + 'ам', s + 'ов', s + 'ами', s + 'ах'];
        }
        if (w.endsWith('и') && w.length >= 4 && !/(дели|токи|капри|бари|сиди|суси|осло|бали)$/.test(w)) {
            const s = w.slice(0, -1);
            return [w, s + 'ов', s + 'ам', s + 'ов', s + 'ами', s + 'ах'];
        }
        // Indeclinable foreign vowel endings (Марокко, Бордо, Конго, Перу, Баку, Дели)
        if (/[оеёиуюэ]$/.test(w)) return [w, w, w, w, w, w];
        // Masculine consonant stem
        if (/[бвгджзклмнпрстфхцчшщ]$/.test(w)) {
            const sibilant = /[жчшщц]$/.test(w);
            return [w, w + 'а', w + 'у', w, w + (sibilant ? 'ем' : 'ом'), w + 'е'];
        }
        return [w, w, w, w, w, w];
    },

    _ruInflectPhrase(phrase) {
        const clean = String(phrase || '').replace(/\*/g, '').trim();
        if (!clean) return [];
        const parts = clean.toLowerCase().split(/\s+/);
        if (parts.length > 4) return [parts.join(' ')];
        const cases = parts.map(p => (p === 'и' || p === 'де' || p === 'ла' || p === 'ле' || p === 'дю' || p === 'ван' || p === 'фон' || p === 'аль' || p === 'эль' || p === 'сан' || p === 'сент' || p === 'сен' || p === 'на' || p === 'в' || p === 'у' || p === 'с' || p === 'к' || p === 'о' || p === 'иль')
            ? [p, p, p, p, p, p] : this._ruInflectWord(p));
        const out = new Set();
        for (let c = 0; c < cases[0].length; c++) out.add(cases.map(arr => arr[c]).join(' '));
        // Also keep exact lowercase nominative
        out.add(parts.join(' '));
        return [...out];
    },

    _kindRank(kind) {
        return kind === 'realm' ? 5 : kind === 'area' ? 4 : kind === 'city' ? 3 : kind === 'tradeNode' ? 2 : 1;
    },

    _buildIndex(lang) {
        const isRu = lang !== 'en';
        /** @type {Map<string, string>} */
        const terms = new Map();
        let maxWords = 1;
        const addTerm = (phrase, id) => {
            const k = String(phrase).toLowerCase().trim();
            if (!k || !this.resolveId(id)) return;
            if (!terms.has(k)) terms.set(k, this.resolveId(id));
            const n = k.split(' ').length;
            if (n > maxWords) maxWords = n;
        };
        for (const [phrase, id] of (isRu ? this.termPhrases.ru : this.termPhrases.en)) addTerm(phrase, id);

        /** @type {Map<string, Array<{kind:string, id:string, label:string}>>} */
        const maps = new Map();
        const addMap = (name, kind, id, label) => {
            const raw = String(name || '').replace(/\*/g, '').trim();
            if (!raw || raw.length < 3) return;
            const forms = isRu ? this._ruInflectPhrase(raw) : [raw.toLowerCase()];
            for (const f of forms) {
                if (!f || f.length < 3 || this._skipMapWords.has(f)) continue;
                let list = maps.get(f);
                if (!list) { list = []; maps.set(f, list); }
                if (!list.some(x => x.kind === kind && x.id === id)) {
                    list.push({ kind, id, label: label || raw });
                    list.sort((a, b) => this._kindRank(b.kind) - this._kindRank(a.kind));
                }
                const n = f.split(' ').length;
                if (n > maxWords) maxWords = n;
            }
        };

        const ru = typeof EU_LOCALE_RU !== 'undefined' ? EU_LOCALE_RU
            : (typeof EUPresentation !== 'undefined' && EUPresentation._ru ? EUPresentation._ru() : null);
        if (isRu) {
            for (const [alias, kind, id] of this.ruMapAliases) {
                const label = typeof EUPresentation !== 'undefined'
                    ? (kind === 'realm' ? EUPresentation.realm(id) : kind === 'city' ? EUPresentation.city(id) : kind === 'area' ? EUPresentation.area(id) : kind === 'sea' ? EUPresentation.sea(id) : alias)
                    : (alias === 'Мусковия' ? 'Московия' : alias);
                addMap(alias, kind, id, label);
            }
            if (ru) {
                for (const [id, name] of Object.entries(ru.realms || {})) addMap(name, 'realm', id, name);
                for (const [id, name] of Object.entries(ru.areas || {})) addMap(name, 'area', id, name);
                for (const [id, name] of Object.entries(ru.cities || {})) addMap(name, 'city', id, name);
                for (const [id, name] of Object.entries(ru.tradeNodes || {})) addMap(name, 'tradeNode', id, name);
            }
            if (typeof EUPresentation !== 'undefined' && EUPresentation.realms) {
                for (const [id, row] of Object.entries(EUPresentation.realms)) if (row && row[0]) addMap(row[0], 'realm', id, row[0]);
            }
            if (typeof EUI18n !== 'undefined' && EUI18n.table && EUI18n.table.ru) {
                for (const [k, v] of Object.entries(EUI18n.table.ru)) {
                    if (k.startsWith('map.sea.') && typeof v === 'string') {
                        const slug = k.slice('map.sea.'.length);
                        const title = v.charAt(0).toUpperCase() + v.slice(1).toLowerCase();
                        addMap(title, 'sea', slug, title);
                    }
                }
            }
        } else {
            if (ru) {
                for (const id of Object.keys(ru.areas || {})) {
                    const pretty = id.replace(/\b\w+/g, s => s.length <= 2 ? s.toLowerCase() : s[0] + s.slice(1).toLowerCase());
                    addMap(id, 'area', id, pretty);
                }
                for (const id of Object.keys(ru.cities || {})) addMap(id, 'city', id, id);
                for (const id of Object.keys(ru.tradeNodes || {})) {
                    if (!id.includes('-')) addMap(id, 'tradeNode', id, id);
                }
            }
            if (typeof EU_DATA !== 'undefined' && EU_DATA.realms && EU_DATA.realms.realms) {
                for (const r of EU_DATA.realms.realms) addMap(r.name, 'realm', r.id, String(r.name).replace(/\*/g, ''));
            }
            if (typeof EUI18n !== 'undefined' && EUI18n.table && EUI18n.table.en) {
                for (const [k, v] of Object.entries(EUI18n.table.en)) {
                    if (k.startsWith('map.sea.') && typeof v === 'string') {
                        const slug = k.slice('map.sea.'.length);
                        const title = v.charAt(0).toUpperCase() + v.slice(1).toLowerCase();
                        addMap(title, 'sea', slug, title);
                    }
                }
            }
        }
        return { terms, maps, maxWords, hasRu: !!ru, hasData: typeof EU_DATA !== 'undefined' };
    },

    _index(lang) {
        const key = lang === 'en' ? 'en' : 'ru';
        const hasRu = typeof EU_LOCALE_RU !== 'undefined' || !!(typeof EUPresentation !== 'undefined' && EUPresentation._ru && EUPresentation._ru());
        const hasData = typeof EU_DATA !== 'undefined';
        if (!this._cache) this._cache = {};
        const cur = this._cache[key];
        if (cur && cur.hasRu === hasRu && cur.hasData === hasData) return cur;
        return (this._cache[key] = this._buildIndex(key));
    },

    _esc(v) {
        return String(v == null ? '' : v).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
    },

    _pickMapCandidate(list, prevWord, nextWord, phrase, opts = {}) {
        if (!list || !list.length) return null;
        if (list.length === 1) return list[0];
        const ctx = `${prevWord || ''} ${nextWord || ''}`.toLowerCase();
        const ph = String(phrase || '').toLowerCase();
        const prefer = kind => list.find(x => x.kind === kind);
        const chain = [];
        if (/(узел|узл|торгов|node)/.test(ctx)) chain.push('tradeNode');
        if (/(област|регион|area|region)/.test(ctx)) chain.push('area');
        if (/(город|провинци|порт|столиц|town|city|port|province)/.test(ctx)) chain.push('city');
        if (/(мор[еяю]|залив|пролив|океан|зон[аеуы]|sea|gulf|bay|ocean|channel|strait)/.test(ctx)) chain.push('sea');
        if (/(узел|узл|торгов|node)/.test(ph)) chain.push('tradeNode');
        if (/(област|регион|area|region)/.test(ph)) chain.push('area');
        if (/(город|провинци|порт|столиц|town|city|port|province)/.test(ph)) chain.push('city');
        if (/(мор[еяюм]|залив|пролив|океан|зон[аеуы]|ла-манш|sea|gulf|bay|ocean|channel|strait)/.test(ph)) chain.push('sea');
        // Mission and event prose speaks about places on the board: a bare
        // capitalized name that is also a Realm means the Area there.
        if (opts.areaFirst) chain.push('area', 'city');
        for (const kind of chain) {
            const hit = prefer(kind);
            if (hit) return hit;
        }
        return list[0];
    },
    /** Prose disambiguation for realm/area homonyms (RU + EN). The board marks
     *  Realms with «›», so a bare name follows the sentence grammar:
     *  «в/из/на Арагоне» is the Area; «Арагон получает…» and «с Арагоном» are
     *  the Realm; an imperative object («удержать Неаполь») is the Area. */
    _areaFirstMapCandidate(list, chunk, start, end) {
        if (!list || !list.length) return null;
        if (list.length === 1) return list[0];
        const prefer = kind => list.find(x => x.kind === kind);
        const before = chunk.slice(0, start);
        const after = chunk.slice(end);
        const nextWord = (after.match(/[а-яёa-zA-Z]+/) || [''])[0].toLowerCase();
        // Subject of the sentence: a bare name followed by a 3rd-person verb.
        if (/^(получает|получит|теряет|потеряет|может|платит|заплатит|кладёт|кладет|выкладывает|заключает|заключит|объявляет|объявит|изучает|изучит|владеет|вассализирует|обязан|обязана|обязано|должен|должна|должно|перейдёт|перейдет|переходит|отказывается|соглашается|выбирает|становится|остаётся|остается|возвращает|вернёт|вернет|убирает|уберёт|уберет|заменяет|заменит|терпит|gets|loses|may|can|pays|concludes|declares|owns|must)$/.test(nextWord)) {
            return prefer('realm') || null;
        }
        // Backwards scan over the clause for the governing preposition.
        const tokens = (before.toLowerCase().match(/[а-яёa-z]+/g) || []);
        const areaPrep = ['в', 'во', 'из', 'на', 'у', 'по', 'за', 'про', 'in', 'from', 'on', 'at', 'of', 'into'];
        const realmPrep = ['с', 'со', 'к', 'ко', 'with', 'toward', 'towards'];
        for (let i = tokens.length - 1; i >= 0; i--) {
            const w = tokens[i];
            if (w === 'и' || w === 'или' || w === 'либо' || w === 'or' || w === 'and') continue;
            if (areaPrep.includes(w)) return prefer('area') || null;
            if (realmPrep.includes(w)) return prefer('realm') || null;
            // Imperative addressed to the reader: its object is a target —
            // choosing/picking names a Realm, holding/taking names an Area.
            if (i === tokens.length - 1 && /^(выберите|выбрать|отметьте|укажите|отлучить|отлучите|поддержите|choose|pick|select|excommunicate)$/.test(w)) {
                return prefer('realm') || prefer('area') || null;
            }
            break;
        }
        return prefer('area') || null;
    },

    /** Annotate already-HTML-escaped text with interactive glossary terms and clickable map links. */
    annotateHtml(html, opts = {}) {
        if (!html) return '';
        const lang = opts.lang || (typeof EUI18n !== 'undefined' && EUI18n && EUI18n.lang === 'en' ? 'en' : 'ru');
        const idx = this._index(lang);
        const exclude = opts.excludeTerm ? this.resolveId(opts.excludeTerm) : null;
        const allowMap = opts.map !== false;
        const allowTerms = opts.terms !== false;
        // Preserve already-rendered token icons and HTML tags untouched.
        const segRx = /(<span class="eu-tok[\s\S]*?<\/span>|<span class="eu-(?:term|maplink)[\s\S]*?<\/span>|<[^>]+>)/g;
        const wordRx = /[а-яёА-ЯЁa-zA-Z0-9À-ÖØ-öø-ÿ]+(?:-[а-яёА-ЯЁa-zA-Z0-9À-ÖØ-öø-ÿ]+)*/g;
        const parts = String(html).split(segRx);
        for (let p = 0; p < parts.length; p++) {
            const chunk = parts[p];
            if (!chunk || chunk.startsWith('<')) continue;
            const words = [];
            let m;
            wordRx.lastIndex = 0;
            while ((m = wordRx.exec(chunk))) {
                words.push({ text: m[0], low: m[0].toLowerCase(), start: m.index, end: m.index + m[0].length });
            }
            if (!words.length) continue;
            let out = '', cursor = 0, i = 0;
            while (i < words.length) {
                let matched = false;
                const lim = Math.min(idx.maxWords, words.length - i);
                for (let len = lim; len >= 1; len--) {
                    // Require pure single-space separation between words of a multi-word match.
                    let contiguous = true;
                    for (let k = i; k < i + len - 1; k++) {
                        if (chunk.slice(words[k].end, words[k + 1].start) !== ' ') { contiguous = false; break; }
                    }
                    if (!contiguous) continue;
                    let phrase = words[i].low;
                    for (let k = i + 1; k < i + len; k++) phrase += ' ' + words[k].low;
                    const first = words[i].text[0];
                    const isCap = first !== first.toLowerCase() && first === first.toUpperCase();
                    const termId = allowTerms ? idx.terms.get(phrase) : null;
                    const mapList = allowMap && isCap ? idx.maps.get(phrase) : null;
                    // For explicit glossary acronyms/terms like СРИ/HRE/Курия/Реформация, prefer term over map.
                    const preferTerm = termId && (termId === 'hre' || termId === 'notHre' || termId === 'cardinal' || !mapList || (!isCap));
                    if (preferTerm && termId !== exclude) {
                        const start = words[i].start, end = words[i + len - 1].end;
                        out += chunk.slice(cursor, start)
                            + `<span class="eu-term" tabindex="0" data-term="${this._esc(termId)}">${chunk.slice(start, end)}</span>`;
                        cursor = end; i += len; matched = true; break;
                    }
                    if (mapList && mapList.length) {
                        const prev = i > 0 ? words[i - 1].low : '';
                        const next = i + len < words.length ? words[i + len].low : '';
                        // «›» before a name is the printed Realm marker (›Aragon):
                        // that name is the Realm, never the same-named Area.
                        // In prose (missions/events) the grammar decides.
                        const realmMarked = words[i].start > 0 && chunk[words[i].start - 1] === '›';
                        const hit = realmMarked ? (mapList.find(x => x.kind === 'realm') || this._pickMapCandidate(mapList, prev, next, phrase, opts))
                            : opts.areaFirst ? (this._areaFirstMapCandidate(mapList, chunk, words[i].start, words[i + len - 1].end) || this._pickMapCandidate(mapList, prev, next, phrase, opts))
                            : this._pickMapCandidate(mapList, prev, next, phrase, opts);
                        if (hit) {
                            const start = words[i].start, end = words[i + len - 1].end;
                            const alt = mapList.filter(x => x !== hit).map(x => `${x.kind}:${x.id}`).join('|');
                            out += chunk.slice(cursor, start)
                                + `<span class="eu-maplink" role="button" tabindex="0" data-map-kind="${this._esc(hit.kind)}" data-map-id="${this._esc(hit.id)}" data-map-label="${this._esc(hit.label)}"${alt ? ` data-map-alt="${this._esc(alt)}"` : ''}>${chunk.slice(start, end)}</span>`;
                            cursor = end; i += len; matched = true; break;
                        }
                    }
                }
                if (!matched) i++;
            }
            if (cursor > 0) parts[p] = out + chunk.slice(cursor);
        }
        return parts.join('');
    },
};
if (typeof window !== 'undefined') window.EUGlossary = EUGlossary;
if (typeof module !== 'undefined') module.exports = EUGlossary;
