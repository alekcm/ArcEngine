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
            summary: ['Обычно в начале партии на общем поле есть по одной базовой идее каждого типа.', 'At the start, the shared display usually has one basic idea of each type.'],
            rules: [], related: ['idea', 'act.ideas'],
        },
        activity: {
            icon: 'book', tone: 'neutral', cat: ['Журнал', 'Journal'],
            title: ['Игровое действие', 'Game action'],
            summary: ['Здесь показан результат действия. Откройте журнал для подробностей.', 'This notice shows what changed. Open the journal for details.'],
            rules: [], related: ['event', 'act.catalog'],
        },
        // ── Resources & monarch power ────────────────────────────────────────
        adm: {
            icon: 'crown', tone: 'adm', cat: ['Ресурс', 'Resource'],
            title: ['Административная власть', 'Administrative Power'],
            summary: ['Тратьте административную власть на управление державой. Ищите зелёную корону справа вверху.', 'Use Administrative Power to govern your realm. Look for the green crown at the top right.'],
            rules: [
                ['Тратится на повышение стабильности, обращение областей, колонизацию, идеи и административные карты.', 'Spent on raising stability, converting areas, colonizing, ideas, and admin cards.'],
                ['Максимум — 10. Излишек сверх предела в фазе дохода сгорает.', 'Capped at 10; excess gained during Income is lost.'],
            ],
            related: ['monarchPower', 'stability', 'act.convert', 'act.colonize'],
        },
        dip: {
            icon: 'quill', tone: 'dip', cat: ['Ресурс', 'Resource'],
            title: ['Дипломатическая власть', 'Diplomatic Power'],
            summary: ['Тратьте дипломатическую власть на дипломатию, торговлю и влияние. Ищите синее перо справа вверху.', 'Use Diplomatic Power for diplomacy, trade, and influence. Look for the blue quill at the top right.'],
            rules: [
                ['Тратится на размещение влияния, торговлю, браки, союзы, фабрикацию претензий и дипломатические карты.', 'Spent on placing influence, trading, marriages, alliances, claims, and diplomatic cards.'],
                ['Максимум — 10. Излишек сверх предела в фазе дохода сгорает.', 'Capped at 10; excess gained during Income is lost.'],
            ],
            related: ['monarchPower', 'act.trade', 'influence', 'claim'],
        },
        mil: {
            icon: 'swords', tone: 'mil', cat: ['Ресурс', 'Resource'],
            title: ['Военная власть', 'Military Power'],
            summary: ['Тратьте военную власть на войну и командование. Ищите скрещённые мечи справа вверху.', 'Use Military Power for war and command. Look for the crossed swords at the top right.'],
            rules: [
                ['Тратится на марш армий, поход флота, набор войск, осаду, объявление войны, восстановление резерва и назначение полководцев.', 'Spent on marching, sailing, recruiting, sieges, declaring war, refreshing manpower, and appointing leaders.'],
                ['Максимум — 10. Пополняется в фазе дохода по навыку правителя и советника.', 'Capped at 10. Refilled in Income based on your ruler and advisor skill.'],
            ],
            related: ['monarchPower', 'act.move', 'act.recruit', 'manpower'],
        },
        monarchPower: {
            icon: 'star', tone: 'gold', cat: ['Ресурс', 'Resource'],
            title: ['Власть монарха', 'Monarch Power'],
            summary: ['У власти монарха три вида: административная, дипломатическая и военная.', 'Monarch Power has three types: Administrative, Diplomatic, and Military.'],
            rules: [
                ['Когда карта просит «власть монарха», вы сами выбираете, из какого типа её взять или заплатить.', 'When a card references Monarch Power, you choose which of the three types to gain or spend.'],
                ['Стабильность +3 даёт +2 дополнительных очка в доход; стабильность −3 отнимает 1.', 'At +3 stability you gain 2 bonus points in Income; at −3 you lose 1.'],
            ],
            related: ['adm', 'dip', 'mil', 'stability'],
        },
        ducats: {
            icon: 'coin', tone: 'ducat', cat: ['Ресурс', 'Resource'],
            title: ['Дукаты (казна)', 'Ducats (Treasury)'],
            summary: ['Дукатами вы оплачиваете карты, набор войск и содержание армии, флота и советников.', 'Use ducats to keep cards, recruit units, and pay for armies, fleets, and advisors.'],
            rules: [
                ['Приходят из налогов городов и вассалов, торговли и премии за ранний пас.', 'Earned from town and vassal taxes, trade, and early-pass bonuses.'],
                ['В фазе дохода коррупция начинается с 50 дукатов. При 50–59 дукатах потеряйте 1 очко власти монарха. При 60–69 потеряйте 2. За каждые следующие 10 дукатов теряйте ещё 1 очко.', 'In the Income Phase, corruption starts at 50 ducats. At 50–59 ducats, lose 1 Monarch Power. At 60–69, lose 2. Lose 1 more for each additional 10 ducats.'],
            ],
            related: ['tax', 'loan', 'act.trade', 'act.collect'],
        },
        prestige: {
            icon: 'laurel', tone: 'prestige', cat: ['Победа', 'Victory'],
            title: ['Престиж', 'Prestige'],
            summary: ['В конце партии побеждает держава с наибольшим престижем.', 'At the end of the game, the realm with the most prestige wins.'],
            rules: [
                ['Добывается за миссии, события, мирные договоры, идеи и контроль Курии/СРИ.', 'Earned from missions, events, peace treaties, ideas, and Curia/HRE control.'],
                ['Теряется при белом мире (−1), сдаче (−2), банкротстве (−5) и смене религии.', 'Lost on white peace (−1), surrender (−2), bankruptcy (−5), and changing state religion.'],
            ],
            related: ['mission', 'act.peace', 'stability'],
        },
        hreItalyBoard: {
            icon: 'flag', tone: 'stab', cat: ['Карты', 'Maps'],
            title: ['Карта «СРИ и Италия»', 'HRE & Italy Map Board'],
            summary: ['Используйте только это поле. На нём показаны Германия и Италия. Дальние державы находятся за краем поля.', 'Use only this board. It shows Germany and Italy. Distant realms are outside the board.'],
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
            cost: ['от 5 УПР + текущая', '5 ADM + current stability'],
            summary: ['Стабильность меняется от −3 до +3. Она влияет на доход, власть монарха и риск мятежа.', 'Stability ranges from −3 to +3. It affects income, Monarch Power, and the risk of revolt.'],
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
            summary: ['Используйте рекрутский резерв для набора регулярной пехоты, кавалерии и артиллерии.', 'Use manpower to recruit regular infantry, cavalry, and artillery.'],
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
            summary: ['Налоговая ценность провинций и областей влияет на доход и рекрутский резерв.', 'The tax value of provinces and areas affects income and manpower.'],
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
            summary: ['Через дипломатию вы размещаете влияние, заключаете браки, союзы и сделки с другими державами. Здесь же можно разорвать отношения.', 'Use diplomacy for influence, royal marriages, alliances, and deals with player realms and minor realms. You can also end relations here.'],
            rules: [
                ['Браки, союзы и сделки с игроками требуют согласия второй стороны — плата списывается только после принятия.', 'Player-to-player deals require the partner\'s consent; costs are paid only once accepted.'],
                ['Во время войны между двумя державами разрешена только денежная помощь.', 'While at war, only monetary support can be traded with that realm.'],
            ],
            related: ['influence', 'marriage', 'alliance', 'act.forgeAlliance', 'act.deals', 'act.cutTies'],
        },
        marriage: {
            icon: 'ring', tone: 'prestige', cat: ['Дипломатия', 'Diplomacy'],
            title: ['Династический брак', 'Royal Marriage'],
            cost: ['1 ДИП · ход', '1 DIP · main action'],
            summary: ['Династический брак с другой державой даёт карту действия. Он сдерживает нападение.', 'A royal marriage gives you an action card. It discourages attacks between the two realms.'],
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
            summary: ['Жетон на чужой столице временно даёт вам повод для войны с её владельцем. Вы можете объявить войну без обычной потери 2 стабильности. Объявлять войну не обязательно.', 'This token on another capital gives you a temporary cause for war against its owner. You can declare war without the usual loss of 2 stability. War is optional.'],
            rules: [['Например, вы позвали союзника на войну, а он отказался. Повод действует против отказавшего союзника. В начале фазы мира жетон убирают.', 'For example, if an ally refuses your call to arms, the cause is against that ally. Remove the token at the start of the peace phase.']],
            related: ['alliance', 'act.declareWar', 'stability'],
        },
        excommunication: {
            icon: 'crown', tone: 'unrest', cat: ['Религия', 'Religion'], title: ['Отлучение от церкви', 'Excommunication'],
            summary: ['Контролёр Курии отлучает правителя от церкви. Религия державы не меняется. Пока у правителя есть жетон, католические державы имеют повод для войны с его державой.', 'The Papal Controller excommunicates a ruler. The state religion does not change. While the ruler has the token, Catholic realms have a cause for war against that realm.'],
            related: ['cardinal', 'stateReligion', 'act.declareWar'],
        },
        crusade: {
            icon: 'swords', tone: 'mil', cat: ['Религия', 'Religion'], title: ['Крестовый поход', 'Crusade'],
            summary: ['Контролёр Курии отмечает область. Пока идёт крестовый поход, католическая держава получает повод для войны с мусульманским владельцем провинции в этой области.', 'The Papal Controller marks an area. During the crusade, Catholic realms have a cause for war against Muslim owners of provinces in that area.'],
            related: ['cardinal', 'stateReligion', 'own'],
        },
        disputedSuccession: {
            icon: 'brokenRing', tone: 'unrest', cat: ['Дипломатия', 'Diplomacy'],
            title: ['Спорное наследование', 'Disputed Succession'],
            summary: ['Перевёрнутый жетон династического брака в столице означает спор о наследовании. Отдельный жетон не нужен.', 'The reverse of the royal marriage token on the capital shows a disputed succession. You do not need another token.'],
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
            cost: ['1 ДИП · ход', '1 DIP · main action'],
            summary: ['Союз позволяет призвать другую державу на войну. Союзником может стать и малая держава.', 'An alliance lets you call another realm to war. A minor realm can also be an ally.'],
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
            cost: ['1–3 ДИП · ход', '1–3 DIP · main action'],
            summary: ['Заключите союз с малой державой, чтобы она воевала на вашей стороне.', 'Form an alliance with a minor realm so it can fight on your side.'],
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
            cost: ['1 ДИП (далее 1 ДИП или 3 дук.)', '1 DIP. Then 1 DIP or 3 ducats.'],
            summary: ['Используйте влияние в областях для союзов, вассализации и претензий.', 'Use influence in areas to form alliances, gain vassals, and place claims.'],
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
            summary: ['Если символ смертности события совпадает с символом персонажа, персонаж получает жетон болезни. Второй жетон означает смерть.', 'If the mortality symbol matches the character, the character gains an Ill Health token. A second token kills the character.'],
            rules: [['Сравниваются значки правителей, советников и полководцев. При междуцарствии все три навыка правителя равны 1.', 'The symbols of rulers, advisors and leaders are compared. During an interregnum all three ruler skills count as 1.']],
            related: ['secondaryEffects', 'ruler', 'leader', 'advisor', 'illHealth'],
        },
        milestone: {
            icon: 'flag', tone: 'gold', cat: ['Победа', 'Victory'],
            title: ['Веха', 'Milestone'],
            summary: ['Веха — общая цель эпохи. Игра проверяет её в конце вашего хода или в указанной фазе. При выполнении цели игра выдаёт награду.', 'A milestone is a public Age objective. The game checks it at the end of your turn or in the specified phase. The game gives the reward automatically.'],
            rules: [['Первые три державы получают соответственно 5, 3 и 1 престиж; указанную награду получает каждый выполнивший веху.', 'The first three Realms earn 5, 3 and 1 Prestige; every scorer gains the printed reward.'], ['Вехи доступны в общем списке; некоторые события заменяют их случайными вехами.', 'Milestones are public; some Events replace them with random Milestones.']],
            related: ['prestige', 'mission'],
        },
        rebelDice: {
            icon: 'dice', tone: 'unrest', cat: ['Восстания', 'Rebellions'],
            title: ['Кубики мятежников', 'Rebel Dice'],
            summary: ['За каждый город или вассала с беспорядками в области бросьте один кубик мятежников. Применяйте результаты по порядку.', 'Roll one Rebel Die for each town or vassal with unrest in the area. Apply the results in order.'],
            rules: [['Возможны восстание, потеря власти или дукатов, истощение резерва, снятие беспокойства либо отсутствие эффекта.', 'Results include Rebellion, losing Power or Ducats, exhausting Manpower, removing Unrest, or no effect.']],
            related: ['unrest', 'rebels', 'manpower'],
        },
        spyNetwork: {
            icon: 'dagger', tone: 'dip', cat: ['Карты', 'Cards'],
            title: ['Шпионская сеть', 'Spy Network'],
            summary: ['Это карта действия из дипломатической колоды. Выберите карту, чтобы прочитать её текст в отдельном окне.', 'This action card comes from the Diplomatic deck. Select the card to read its full text in a separate window.'],
            rules: [['Её действия могут поддерживать мятежников, сеять смуту или подрывать репутацию; карта сбрасывается после последнего использования.', 'Its actions can support rebels, sow discontent or undermine reputation; the card is discarded after its last use.']],
            related: ['covertAction', 'reaction', 'displayCard'],
        },
        nprManpowerToken: {
            icon: 'reserve', tone: 'mil', cat: ['Малые державы', 'Non-Player Realms'],
            title: ['Жетон +1 к военной мощи малой державы', '+1 NPR Manpower token'],
            summary: ['Жетон усиливает малую державу, которая владеет этой провинцией.', 'This token increases the strength of the non-player realm that owns the province.'],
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
            cost: ['2 ДИП · ход', '2 DIP · main action'],
            summary: ['Претензия даёт повод для войны. Она нужна для покупки вражеских провинций в этой области.', 'A claim gives you a cause for war. You need a claim to buy enemy provinces in that area.'],
            rules: [
                ['Позволяет объявить войну владельцу провинций в области без штрафа: война без претензии стоит 2 стабильности.', 'Lets you declare war on the owner of provinces in the area without penalty: a war without a claim costs 2 stability.'],
                ['Общий запас жетонов претензий и щитов ограничен 8 штуками.', 'Your combined pool of Claim and Core tokens is limited to 8.'],
                ['При заключении мира вы можете снять претензию в области противника. За каждую снятую претензию получите 2 престижа. Снимите 2 беспорядка в той же области.', 'When you make peace, you can remove a claim from an enemy area. For each claim you remove, gain 2 prestige. Remove 2 unrest from that area.'],
                ['Покупка чужой провинции в сделке возможна только в области, где у вас есть претензия или щит.', 'Buying another realm\'s province in a deal is only possible in an area where you hold a claim or a core.'],
            ],
            related: ['core', 'act.declareWar', 'act.deals', 'influence'],
        },
        core: {
            icon: 'seal', tone: 'core', cat: ['Держава', 'Realm'],
            title: ['Щитовая область (Core)', 'Core Area'],
            summary: ['Интеграция навсегда закрепляет за вами область, которую вы полностью контролируете.', 'Integration makes an area under your full control a permanent part of your realm.'],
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
            summary: ['Вассал — провинция или малая держава под властью другой державы. Эта держава называется сюзереном.', 'A vassal is a province or minor realm under another realm. The ruling realm is its overlord.'],
            rules: [
                ['Каждые два вассала приносят 1 дукат налога за раунд. Каждая открытая ячейка вассального трека даёт 1 единицу резерва. В первой ячейке один жетон. В каждой следующей ячейке два жетона.', 'Each pair of vassals gives 1 ducat of tax per round. Each uncovered Vassal Track slot adds 1 manpower. The first slot holds one token. Each other slot holds two.'],
                ['В отличие от прямой аннексии, избавляет от штрафов чужой веры и беспорядков.', 'Unlike direct annexation, avoids unrest and faith penalties and counts toward many missions.'],
            ],
            related: ['tax', 'npr', 'act.peace', 'town'],
        },
        truce: {
            icon: 'shield', tone: 'muted', cat: ['Дипломатия', 'Diplomacy'],
            title: ['Перемирие', 'Truce'],
            summary: ['После мира или разрыва союза действует перемирие. До его конца нельзя объявлять войну другой стороне.', 'A truce follows a peace treaty or a broken alliance. You cannot declare war on the other realm during the truce.'],
            rules: [
                ['Обычно длится до фазы мира следующего раунда.', 'Normally lasts until the Peace & Rebels phase of the next round.'],
                ['Защищает ослабленную державу от мгновенного повторного нападения.', 'Protects a weakened realm from an immediate follow-up attack.'],
            ],
            related: ['act.peace', 'act.declareWar', 'act.cutTies'],
        },
        npr: {
            icon: 'minor', tone: 'vassal', cat: ['Карта', 'Map'],
            title: ['Малая держава (НПД / ДМД)', 'Minor Realm (NPR / DNPR)'],
            summary: ['Такой державой не управляет игрок. Примеры: Новгород, Бранденбург и Савойя.', 'No player controls this realm. Examples include Novgorod, Brandenburg, and Savoy.'],
            rules: [
                ['С ними можно заключать союзы через влияние, объявлять им войну и вассализировать.', 'You can forge alliances via influence, declare war on them, or vassalize them.'],
                ['ДМД (динамическая малая держава) — крупная или особая малая держава со своим жетоном статуса.', 'DNPR marks a dynamic minor realm with its own status token.'],
            ],
            related: ['act.forgeAlliance', 'vassal', 'influence'],
        },
        dnpr: {
            icon: 'minor', tone: 'vassal', cat: ['Державы', 'Realms'],
            title: ['DNPR (динамическая нейтральная держава)', 'DNPR (Dynamic Neutral Power)'],
            summary: ['Сценарий указывает начальные динамические малые державы. В S2-01 это Дания, Португалия и Мамлюки.', 'The scenario lists the starting dynamic non-player realms. In S2-01 they are Denmark, Portugal, and the Mamluks.'],
            rules: [
                ['До активации это нейтральная малая держава: в её областях можно размещать влияние, с ней можно заключить союз или объявить ей войну.', 'Until activated it is a neutral minor realm: you can place influence in its areas, ally with it or declare war on it.'],
                ['События с символом DNPR активируют её по цвету — держава расширяется в соседнюю нейтральную провинцию. Отдельные карты создают DNPR из города или нейтральной державы напрямую.', 'Events with the DNPR symbol activate it by colour — the realm expands into an adjacent neutral province. Some cards create a DNPR from a town or a neutral realm directly.'],
                ['В лобби организатор выбирает начальные динамические малые державы из списка сценария. Он выбирает и их цвета. Вариант сценария может добавить другие державы этого типа.', 'In the lobby, the host selects the starting DNPRs from the scenario list. The host also selects their colours. Scenario variants can add other DNPRs.'],
            ],
            related: ['npr', 'act.forgeAlliance', 'vassal'],
        },
        'act.cutTies': {
            icon: 'close', tone: 'muted', cat: ['Малое действие', 'Minor action'],
            title: ['Разрыв связей', 'Cut Ties'],
            cost: ['Малое · ход не тратит', 'Minor action. Your turn continues.'],
            summary: ['Верните свои кубики влияния или жетоны претензий в запас. Вместо этого вы можете разорвать союз.', 'Return your influence cubes or claim tokens to the supply. You can end an alliance instead.'],
            rules: [
                ['Не тратит ваш основной ход. Браки и щитовые жетоны этим действием не снимаются.', 'Does not spend your turn. Marriages and cores cannot be removed this way.'],
                ['Расторжение мирного союза стоит влияние; воюющего — всё влияние и стабильность, плюс перемирие.', 'Breaking a peaceful alliance costs influence; breaking a warring one costs all influence, stability, and adds a truce.'],
            ],
            related: ['influence', 'alliance', 'truce'],
        },
        'act.deals': {
            icon: 'coin', tone: 'gold', cat: ['Дипломатия', 'Diplomacy'],
            title: ['Сделки с игроком', 'Player-to-Player Deals'],
            cost: ['1 ДИП / 10 дук. · 1 УПР за провинции', '1 DIP per 10 ducats. Province deal: 1 ADM.'],
            summary: ['Отправьте дукаты другой державе. Чтобы купить или продать провинцию, получите согласие другой стороны.', 'Send ducats to another realm. To buy or sell a province, get the other realm’s agreement.'],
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
            cost: ['1 ВОЕН · ход', '1 MIL · main action'],
            summary: ['За одну активацию армия может пройти до двух областей. Каждый переход ведёт в соседнюю область.', 'Move your army up to two areas per activation. Each move must lead to an adjacent area.'],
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
            cost: ['1 ВОЕН · ход', '1 MIL · main action'],
            summary: ['Переместите корабли не более чем на две позиции. Учитывайте морские зоны, порты и ячейки защиты торговли.', 'Move ships up to two spaces. A space can be a sea zone, a port, or a trade protection slot.'],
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
            cost: ['1 ВОЕН + дук. · ход', '1 MIL + ducats · main action'],
            summary: ['За одно действие вы можете набрать сухопутные отряды в своей области и построить корабли в своём порту.', 'In one action, you can recruit land units in your area and build ships in your port.'],
            rules: [
                ['Регулярные войска тратят дукаты и 1 резерв: пехота 2, кавалерия 5, артиллерия 6 дук.', 'Regular units spend ducats and 1 manpower: infantry 2, cavalry 5, artillery 6 ducats.'],
                ['Наёмники не тратят резерв (до 3 за ход), но дороже в найме и содержании.', 'Mercenaries skip manpower (up to 3 per turn) but cost more to hire and maintain.'],
                ['Стройте корабли в портах. Галера стоит 2 дуката, лёгкий корабль — 4, тяжёлый — 10. За ход малый порт строит до 1 корабля, крупный — до 2.', 'Build ships in ports. A galley costs 2 ducats, a light ship 4, and a heavy ship 10. A small port can build one ship per turn. A large port can build two.'],
            ],
            related: ['manpower', 'infantry', 'cavalry', 'artillery', 'ships', 'mercenary', 'port'],
        },
        'act.siege': {
            icon: 'castle', tone: 'mil', cat: ['Война', 'Warfare'],
            title: ['Осада', 'Siege'],
            cost: ['от 1 ВОЕН · ход', 'from 1 MIL · main action'],
            summary: ['Для осады вражеского города нужна ваша армия в его области. Успешная осада даёт оккупацию города.', 'To besiege an enemy town, you need an army in its area. A successful siege lets you occupy the town.'],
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
            summary: ['Разыграйте следующий раунд боя. Другие действия недоступны до конца боя.', 'Resolve the next battle round. Other actions must wait until the battle ends.'],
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
            summary: ['При отступлении выведите армию из проигрываемого боя в доступную соседнюю область.', 'To retreat from a losing battle, move your army to a permitted adjacent area.'],
            rules: [
                ['При отступлении теряется 1 отряд, но основная часть армии спасается от полного разгрома.', 'Costs 1 unit but saves the rest of your army from destruction.'],
                ['Если допустимого пути отхода нет, отступить нельзя.', 'Impossible if no valid retreat path exists.'],
            ],
            related: ['act.fight', 'act.move'],
        },
        'act.declareWar': {
            icon: 'swords', tone: 'unrest', cat: ['Основное действие', 'Main action'],
            title: ['Объявить войну', 'Declare War'],
            cost: ['1 ВОЕН · ход', '1 MIL · main action'],
            summary: ['Выберите державу для объявления войны. Можно выбрать державу игрока или малую державу.', 'Select the realm you want to declare war on. You can select a player realm or a minor realm.'],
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
            summary: ['В фазе III можно закончить войну. Возможные условия: сохранение занятых городов, вассализация, унижение или белый мир.', 'You can end wars in Phase III. Possible terms include keeping occupied towns, vassalization, humiliation, and white peace.'],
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
            cost: ['1 ДИП + 1 ВОЕН · ход', '1 DIP + 1 MIL · main action'],
            summary: ['Результат кубика исследования определяет, на какую дальнюю территорию вы можете получить претензию.', 'The Exploration Die determines which distant territory you can claim.'],
            rules: [
                ['Бросьте кубик и выберите доступную соседнюю территорию с выпавшим числом. Можно до двух платных перебросов; при опасности нужна дополнительная дипломатическая власть и территория должна быть свободной.', 'Roll the die and choose an eligible adjacent Territory matching the number. Up to two paid rerolls are allowed; a hazard costs extra Diplomatic Power and requires a vacant Territory.'],
                ['При исследовании один лёгкий корабль может пройти одно пространство к дальнему континенту. Полученная претензия открывает возможность колонизации.', 'One Light Ship may move one space to a Distant Continent. The resulting Claim enables colonization.'],
            ],
            related: ['act.colonize', 'colonist', 'tradeNode'],
        },
        'act.colonize': {
            icon: 'town', tone: 'adm', cat: ['Экспансия', 'Expansion'],
            title: ['Колонизация', 'Colonize'],
            cost: ['4 УПР или колониста · ход', '4 ADM or Colonists · main action'],
            summary: ['На пустой дальней территории замените свою претензию своим малым городом.', 'Replace your claim on an empty distant territory with your small town.'],
            rules: [
                ['Территория должна быть связана со столицей через ваши города и корабли. Выберите её на карте и нажмите «Колонизовать».', 'The Territory must connect to your capital through your Towns and Ships. Select it on the map and choose Colonize.'],
                ['Обычно стоит 4 единицы: можно оплатить административной властью, колонистами или их сочетанием. Один колонист заменяет одну административную власть.', 'The usual cost is 4, paid with Administrative Power, Colonists, or any combination. Each Colonist replaces one Administrative Power.'],
            ],
            related: ['colonist', 'act.explore', 'adm', 'town'],
        },
        'act.convert': {
            icon: 'cross', tone: 'faith', cat: ['Религия', 'Religion'],
            title: ['Обратить область', 'Convert Area'],
            cost: ['2 УПР + 3 дук. · ход', '2 ADM + 3 ducats · main action'],
            summary: ['Со второй эпохи можно обратить свою область в государственную религию.', 'From Age II, you can convert your area to your state religion.'],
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
            summary: ['В начале раунда возьмите три карты действий. Выберите карты, которые хотите оставить. Заплатите по 2 дуката за каждую оставленную карту.', 'At the start of the round, draw three action cards. Select the cards to keep. Pay 2 ducats for each card you keep.'],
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
            cost: ['1 ДИП · ход', '1 DIP · main action'],
            summary: ['Откройте три торговые карты. Выберите торговый узел для получения дохода.', 'Draw three trade cards. Select a trade node to collect income.'],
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
            summary: ['После паса вы больше не действуете в фазе действий этого раунда. Ранний пас даёт дополнительные дукаты.', 'After you pass, you take no more actions in this Action Phase. Passing early gives you extra ducats.'],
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
            summary: ['В фазе дохода вы получаете дукаты и власть монарха. Игра учитывает налоги, вассалов, займы, стабильность и содержание.', 'In the Income Phase, you collect ducats and Monarch Power. The game accounts for taxes, vassals, loans, stability, and upkeep.'],
            rules: [
                ['Выполняется один раз за раунд каждой державой; точную сумму рассчитывает сервер.', 'Taken once per round by each realm; exact totals are computed by the server.'],
                ['Из дохода вычитаются проценты по займам (1 дукат за жетон) и содержание армии, флота и советников.', 'Interest tokens (1 ducat each) and army/navy/advisor upkeep are deducted.'],
            ],
            related: ['tax', 'ducats', 'loan', 'monarchPower'],
        },
        'act.phase': {
            icon: 'arrow', tone: 'gold', cat: ['Раунд', 'Round'],
            title: ['Следующая фаза', 'Advance Phase'],
            summary: ['Перейдите к следующей фазе для всех игроков. Порядок фаз: добор, действия, мир, доход, завершение раунда.', 'Advance all players to the next phase. The order is Draw, Action, Peace, Income, then Cleanup.'],
            rules: [
                ['Кнопка доступна ведущему комнаты, когда все игроки завершили обязательные шаги текущей фазы.', 'Available to the host once all players finish required steps of the current phase.'],
                ['В фазе завершения раунда лишние карты сбрасываются до лимита 5.', 'In Cleanup, excess cards are discarded down to the hand limit of 5.'],
            ],
            related: ['act.draw', 'act.peace', 'act.collect'],
        },
        'act.catalog': {
            icon: 'list', tone: 'gold', cat: ['Памятка', 'Reference'],
            title: ['Все доступные действия', 'All Actions'],
            summary: ['Нажмите A для списка основных и малых действий. Список показывает цену и кнопку для каждого действия.', 'Press A to see the main and minor actions. The list shows their costs and action buttons.'],
            rules: [
                ['Помогает быстро проверить, какие действия доступны в ваш ход и что ещё не выполнено.', 'Helps you quickly see which orders are available and what remains this round.'],
            ],
            related: ['act.pass', 'event'],
        },
        'act.bot': {
            icon: 'play', tone: 'muted', cat: ['Боты', 'Bots'],
            title: ['Следующий ход', 'Next Turn'],
            summary: ['Запустите ход активного бота. Игра остановится, если потребуется решение игрока.', 'Start the active bot’s turn. The game stops if a player must make a decision.'],
            rules: [
                ['Все решения бота рассчитываются на сервере и записываются в хроники.', 'All bot decisions are computed on the server and logged.'],
            ],
            related: ['act.autobot', 'botPower'],
        },
        'act.autobot': {
            icon: 'play', tone: 'muted', cat: ['Боты', 'Bots'],
            title: ['Автоход ботов', 'Auto-Bot'],
            summary: ['Запустите ходы ботов подряд. Игра остановится перед вашим ходом или когда потребуется ваше решение.', 'Start consecutive bot turns. The game stops at your turn or when you must make a decision.'],
            rules: [
                ['Останавливается при вашем ходе, открытии боя, предложении мира/дипломатии или по кнопке «Стоп».', 'Stops on your turn, a battle, a diplomatic/peace offer, or when you click Stop.'],
            ],
            related: ['act.bot'],
        },

        // ── Economy, trade, units, HRE, religion, cards ──────────────────────
        loan: {
            icon: 'loan', tone: 'unrest', cat: ['Экономика', 'Economy'],
            title: ['Заём', 'Loan'],
            cost: ['+5 дук. / возврат −6 дук.', 'Receive 5 ducats. Repay 6 ducats.'],
            summary: ['Заём приносит дукаты. Получение и погашение займа — малые действия.', 'A loan gives you ducats. Taking a loan and repaying a loan are minor actions.'],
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
            summary: ['Знак отмечает месторождение золота в провинции или на дальней территории.', 'This symbol identifies a gold province or a gold distant territory.'],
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
            summary: ['В этом торговом узле все участники торговли могут получить больший доход.', 'All realms that trade in this node can receive more income.'],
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
            summary: ['Это карта административного действия. Выберите карту, чтобы прочитать её текст.', 'This is an Administrative action card. Select the card to read its full text.'],
            rules: [['Для скидки «Роста торговли» карта должна быть выложена в игру, а не просто находиться в руке.', 'For the Commercial Growth discount, the card must be in play, not merely in your hand.']],
            related: ['displayCard', 'adm'],
        },
        tradeNode: {
            icon: 'globe', tone: 'dip', cat: ['Торговля', 'Trade'],
            title: ['Торговый узел', 'Trade Node'],
            summary: ['Выберите морской или сухопутный торговый узел при действии торговли. Узел приносит доход.', 'Select a maritime or inland trade node during a Trade action. The node pays income.'],
            rules: [
                ['В узле участвуют ваши купцы, ключевые города (+1, и ещё +1 за каждый знак «+») и лёгкие корабли охраны.', 'Your merchants, key towns (+1, plus each printed "+"), and guard Light Ships contribute here.'],
                ['Синие круги на слое «Торговля» — морские узлы, песочные — сухопутные.', 'Blue rings on the Trade layer are maritime; sand rings are inland.'],
            ],
            related: ['act.trade', 'tradePower', 'merchant', 'pirates'],
        },
        tradePower: {
            icon: 'tradePower', tone: 'ducat', cat: ['Торговля', 'Trade'],
            title: ['Торговая мощь', 'Trade Power'],
            summary: ['Торговая сила в узле определяет строку дохода при торговле.', 'Your Trade Power in a node determines which income row you use.'],
            rules: [
                ['Складывается из купцов (по 1), ключевых провинций узла и лёгких кораблей на слотах охраны (по 1).', 'Sum of merchants (1 each), key node provinces, and Light Ships on guard slots (1 each).'],
                ['Чем выше мощь по сравнению с соперниками, тем выше ваша строка и больше дукатов.', 'Higher power relative to rivals places you on a richer payout row.'],
            ],
            related: ['tradeNode', 'act.trade', 'merchant', 'lightShip'],
        },
        merchant: {
            icon: 'coin', tone: 'gold', cat: ['Торговля', 'Trade'],
            title: ['Купец', 'Merchant'],
            summary: ['Купец даёт вам 1 торговую силу в узле. Вы можете получать доход от этого узла.', 'Your merchant adds 1 Trade Power in the node. You can collect income from that node.'],
            rules: [
                ['После участия в торговле купец отмечается как использованный и снова становится доступен в следующем раунде.', 'After participating in trade, a merchant is marked as used until the next round.'],
            ],
            related: ['tradeNode', 'tradePower', 'act.trade'],
        },
        pirates: {
            icon: 'anchor', tone: 'unrest', cat: ['Торговля', 'Trade'],
            title: ['Пираты', 'Pirates'],
            summary: ['Пираты в морском торговом узле уменьшают доход торгующих держав.', 'Pirates in a maritime trade node reduce income for the realms that trade there.'],
            rules: [
                ['Каждый пират в основном узле сдвигает державы на одну строку вниз по таблице дохода; ниже последней строки дохода нет.', 'Each Pirate in a primary node shifts Realms down one income-table row; below the last row there is no income.'],
                ['Вторичный узел с пиратом нельзя выбрать для торговли. Пираты показаны красным счётчиком в слое «Торговля».', 'A secondary node with a Pirate cannot be selected for Trade. Pirates appear as a red badge in the Trade layer.'],
            ],
            related: ['tradeNode', 'act.naval'],
        },
        unrest: {
            icon: 'flame', tone: 'unrest', cat: ['Опасность', 'Hazard'],
            title: ['Беспорядки', 'Unrest'],
            summary: ['В фазе III этот город добавляет один кубик мятежников.', 'In Phase III, add one Rebel Die for this town.'],
            rules: [
                ['Снять сейчас: справа нажмите «Подавить беспорядки». Цена — 1 военная власть за провинцию. Это завершает ход.', 'To clear now, choose Suppress Unrest on the right. Pay 1 Military Power per province. This ends your turn.'],
                ['Нельзя подавить при оккупации или если в области есть вражеские отряды либо мятежники.', 'Cannot suppress in occupied provinces or in areas with enemy or rebel units.'],
                ['Бесплатно: при стабильности +2 и выше на шаге H снимите один жетон.', 'Free: at Stability +2 or higher, clear one token in step H.'],
            ],
            related: ['rebelDice'],
        },
        rebels: {
            icon: 'rebel', tone: 'unrest', cat: ['Опасность', 'Hazard'],
            title: ['Мятежники', 'Rebels'],
            summary: ['Мятежники на карте — это враждебные отряды или восставшие города.', 'Rebels on the map are hostile units or towns in revolt.'],
            rules: [
                ['Повстанческие города нужно вернуть боем или осадой, как и занятые врагом.', 'Rebel towns must be retaken by battle or siege just like occupied ones.'],
            ],
            related: ['unrest', 'act.fight', 'act.siege'],
        },
        occupation: {
            icon: 'flag', tone: 'claim', cat: ['Война', 'Warfare'],
            title: ['Занимать (оккупация, контроль)', 'Occupy (Occupation, Control)'],
            summary: ['После успешной осады ваша армия временно контролирует вражеский город. Жетон оккупации показывает контроль. Владелец города не меняется.', 'After a successful siege, your army controls the enemy town temporarily. The Occupied token shows control. The town keeps its owner.'],
            rules: [
                ['Книга правил: провинцию контролирует её законный владелец, если только она не занята врагом или повстанцами — тогда её контролирует занявший.', 'Rulebook: a Province is Controlled by its lawful Owner unless it is Occupied by Enemies or Rebels, in which case the Occupant Controls it.'],
                ['Оккупированный город нельзя продать, и он не засчитывается владельцу для контроля области и миссий.', 'Occupied towns cannot be sold and do not count toward the owner\'s area control or missions.'],
                ['Чтобы город стал вашим владением навсегда, закрепите его условиями мира. Иначе после мира он возвращается владельцу.', 'To own a town permanently, claim it in the peace treaty; otherwise it returns to its owner at peace.'],
                ['Отличие от «владеть»: занятый город — чужой, вы лишь держите его армией до мира; владение — ваш собственный город, навсегда.', 'Unlike “Own”: an occupied town belongs to someone else and you merely hold it with your army until peace; ownership is your own town, permanently.'],
                ['Условие «Оккупируйте или владейте» выполняет ваш город. Его также выполняет чужой город с вашим жетоном оккупации. Это относится к миссиям и целям сценария.', 'Your own town meets an “Occupy or Own” condition. A foreign town with your Occupied token also meets it. This applies to missions and scenario goals.'],
            ],
            related: ['own', 'act.siege', 'act.peace', 'tax'],
        },
        own: {
            icon: 'town', tone: 'town', cat: ['Карта', 'Map'],
            title: ['Владеть (владение)', 'Own (Ownership)'],
            summary: ['Ваша провинция должна содержать ваш город. Жетон вассала, вражеский или восставший город и жетон оккупации исключают владение. Владение даёт налоги и резерв. Оно учитывается для миссий и контроля области.', 'Your town must be in the province. A vassal token, enemy town, rebel town, or Occupied token prevents ownership. Ownership gives you tax and manpower. It counts for missions and area control.'],
            rules: [
                ['Книга правил: «владеть» — иметь там свой город без чужих жетонов; провинции без города принадлежат по напечатанному флагу или жетону ДНИД.', 'Rulebook: “Own” means your Town is there with no foreign tokens; Provinces without a Town are owned per their printed flag or DNPR token.'],
                ['При вражеской оккупации провинция остаётся вашей, но вы её не контролируете. Она не даёт налог. Она не учитывается для миссий и контроля области.', 'You still own a province under enemy occupation, but you do not control it. It pays no tax. It does not count for missions or area control.'],
                ['Отличие от «занимать»: занятый город лишь контролируется вашей армией до мира; владение — постоянное, его дают расстановка, мир, покупка, колонизация.', 'Unlike “Occupy”: an occupied town is only controlled by your army until peace; ownership is permanent — by setup, peace treaty, purchase or colonization.'],
            ],
            related: ['occupation', 'town', 'tax', 'core'],
        },
        town: {
            icon: 'town', tone: 'town', cat: ['Карта', 'Map'],
            title: ['Город (малый / крупный)', 'Town (Small / Large)'],
            summary: ['Город — ваше владение в провинции. Он даёт налог и рекрутский резерв и усиливает державу.', 'A town is your holding in a province. It gives you tax and manpower and increases your realm’s strength.'],
            rules: [
                ['Малый город даёт 1 дукат налога (и +1 к резерву за каждые 2 малых города). Крупный — 2 дуката налога и +1 к резерву.', 'Small town pays 1 ducat tax (and +1 manpower per 2 small towns). Large town pays 2 ducats and +1 manpower.'],
                ['Столица выделена золотой рамкой и имеет особую ценность в мирном договоре.', 'Your capital is highlighted with a gold frame and carries special weight in peace terms.'],
            ],
            related: ['tax', 'vassal', 'core', 'port', 'fortress'],
        },
        fortress: {
            icon: 'tower', tone: 'town', cat: ['Война', 'Warfare'],
            title: ['Крепость', 'Fortress'],
            summary: ['Для захвата укреплённого города нужна большая сила осады.', 'You need more siege strength to capture a fortified town.'],
            rules: [
                ['Артиллерия даёт силу осады 2 (вдвое больше пехоты), поэтому особенно полезна при осадах.', 'Artillery provides siege strength 2 (twice infantry), making it vital for sieges.'],
            ],
            related: ['act.siege', 'artillery', 'town'],
        },
        blockade: {
            icon: 'anchor', tone: 'dip', cat: ['Флот', 'Naval'],
            title: ['Блокада', 'Blockade'],
            summary: ['Во время войны флот может блокировать вражеские порты.', 'During war, a fleet can blockade enemy ports.'],
            rules: [
                ['Устанавливается кораблями в прилегающей морской зоне во время войны.', 'Imposed by ships in the adjacent sea zone during war.'],
            ],
            related: ['act.naval', 'ships', 'port', 'act.siege'],
        },
        army: {
            icon: 'swords', tone: 'mil', cat: ['Войска', 'Military'],
            title: ['Войска на карте', 'Deployed Forces'],
            summary: ['Здесь показано число ваших сухопутных отрядов и кораблей на карте.', 'This number includes all your land units and ships on the map.'],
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
            cost: ['2 дук.', '2 ducats'],
            summary: ['Пехота — самый дешёвый сухопутный отряд.', 'Infantry is the least expensive land unit.'],
            rules: [
                ['Найм: 2 дуката и 1 резерв. Содержание: 1 дукат за раунд.', 'Cost: 2 ducats and 1 manpower. Upkeep: 1 ducat per round.'],
                ['Сила осады: 1. В базовом броске боя (3 пехотных кубика) попадает чаще других родов войск.', 'Siege strength: 1. Scores the most frequent hits on base infantry battle dice.'],
            ],
            related: ['cavalry', 'artillery', 'mercenary', 'manpower', 'act.recruit'],
        },
        cavalry: {
            icon: 'cavalry', tone: 'mil', cat: ['Войска', 'Units'],
            title: ['Кавалерия', 'Cavalry'],
            cost: ['5 дук.', '5 ducats'],
            summary: ['Кавалерия наносит попадания при выпадении символов кавалерии на боевых кубиках.', 'Cavalry scores hits from cavalry symbols on the battle dice.'],
            rules: [
                ['Найм: 5 дукатов и 1 резерв. Содержание: 1 дукат за раунд.', 'Cost: 5 ducats and 1 manpower. Upkeep: 1 ducat per round.'],
                ['Сила осады: 0,5. Кубик кавалерии не имеет пустой грани и несёт 3 символа кавалерии.', 'Siege strength: 0.5. The cavalry die has no blank face and carries 3 cavalry icons.'],
            ],
            related: ['infantry', 'artillery', 'mercenary', 'battleDice', 'act.recruit'],
        },
        artillery: {
            icon: 'artillery', tone: 'mil', cat: ['Войска', 'Units'],
            title: ['Артиллерия', 'Artillery'],
            cost: ['6 дук.', '6 ducats'],
            summary: ['Артиллерия усиливает осаду и поддерживает армию в бою.', 'Artillery increases siege strength and supports the army in battle.'],
            rules: [
                ['Найм: 6 дукатов и 1 резерв. Содержание: 1 дукат за раунд.', 'Cost: 6 ducats and 1 manpower. Upkeep: 1 ducat per round.'],
                ['Сила осады: 2 (вдвое выше пехоты). Кубик артиллерии не имеет пустой грани и несёт 3 символа артиллерии.', 'Siege strength: 2 (double infantry). The artillery die has no blank face and carries 3 artillery icons.'],
            ],
            related: ['act.siege', 'fortress', 'mercenary', 'battleDice', 'act.recruit'],
        },
        mercenary: {
            icon: 'swords', tone: 'claim', cat: ['Войска', 'Units'],
            title: ['Наёмники', 'Mercenaries'],
            cost: ['+2 дук. к найму · 2 дук. содерж.', '+2 ducats to recruit. Upkeep: 2 ducats.'],
            summary: ['Для найма наёмников нужны только дукаты. Они не расходуют рекрутский резерв, но стоят дороже регулярных отрядов.', 'Use only ducats to recruit mercenaries. They cost more than regular units but use no manpower.'],
            rules: [
                ['Найм на 2 дуката дороже регулярных: пехота 4 (вместо 2), кавалерия 7 (вместо 5), артиллерия 8 (вместо 6).', 'Hire costs 2 ducats more than regulars: infantry 4 (vs 2), cavalry 7 (vs 5), artillery 8 (vs 6).'],
                ['Содержание вдвое дороже: 2 дуката за раунд вместо 1. За один ход можно нанять до 3 наёмников.', 'Upkeep is doubled: 2 ducats per round instead of 1. Up to 3 mercenaries may be hired per turn.'],
            ],
            related: ['manpower', 'act.recruit', 'ducats', 'army'],
        },
        ships: {
            icon: 'ship', tone: 'dip', cat: ['Флот', 'Naval'],
            title: ['Корабли (флот)', 'Ships (Navy)'],
            summary: ['Галера стоит 2 дуката, лёгкий корабль — 4, тяжёлый — 10.', 'A galley costs 2 ducats. A light ship costs 4. A heavy ship costs 10.'],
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
            cost: ['4 дук.', '4 ducats'],
            summary: ['Только лёгкий корабль может защищать торговый узел.', 'Only a light ship can protect a trade node.'],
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
            cost: ['10 дук.', '10 ducats'],
            summary: ['Тяжёлый корабль наносит гарантированные попадания в морском бою. Он выдерживает вдвое больше урона.', 'A heavy ship scores guaranteed hits in naval battles. It can take twice as much damage.'],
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
            cost: ['2 дук.', '2 ducats'],
            summary: ['Галера — самый дешёвый боевой корабль. Она подходит для внутренних морей и прибрежных вод.', 'A galley is the least expensive warship. Use it in inland and coastal seas.'],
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
            summary: ['Порт — прибрежный город с выходом в море. Здесь вы строите корабли. Стоянка бесплатна.', 'A port is a coastal town with sea access. You can build ships there. Ships can stay there at no cost.'],
            rules: [
                ['Постройка за ход: до 1 корабля в малом порту и до 2 в крупном.', 'Build limit per turn: up to 1 ship in a small port and 2 in a large port.'],
                ['Вместимость: до 2 кораблей в малом порту и до 6 в крупном. Стоянка в порту не требует содержания.', 'Capacity: up to 2 ships in a small port and 6 in a large port. Docked ships pay no upkeep.'],
            ],
            related: ['ships', 'act.recruit', 'act.naval', 'town', 'blockade'],
        },
        battleDice: {
            icon: 'dice', tone: 'mil', cat: ['Война', 'Warfare'],
            title: ['Боевые кубики', 'Battle Dice'],
            summary: ['Попадания в бою определяют шестигранные кубики трёх типов: пехоты, кавалерии и артиллерии.', 'Three types of six-sided dice determine battle hits: infantry, cavalry, and artillery.'],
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
            summary: ['Император возглавляет это объединение земель Центральной Европы.', 'The Emperor leads this group of Central European lands.'],
            rules: [
                ['На слое карты «СРИ» (клавиша 3) видны границы империи, курфюрсты и текущий Император.', 'Press 3 (HRE map layer) to see the empire borders, electors, and current Emperor.'],
                ['Император защищает империю и получает доход, резерв, власть монарха и престиж от имперского авторитета.', 'The Emperor defends the empire and gains income, manpower, monarch power, and prestige from Imperial Authority.'],
            ],
            related: ['imperialAuthority', 'elector', 'notHre'],
        },
        emperor: {
            icon: 'eagle', tone: 'gold', cat: ['СРИ', 'HRE'], title: ['Император СРИ', 'Holy Roman Emperor'],
            summary: ['Курфюрсты избирают императора СРИ. Император защищает имперские земли и получает дополнительный доход и рекрутский резерв.', 'The electors choose the Holy Roman Emperor. The Emperor defends imperial lands and gains extra income and manpower.'],
            rules: [
                ['Чтобы стать императором, исповедуйте официальную веру СРИ, если она установлена. Вступать в СРИ не обязательно.', 'Follow the official imperial faith, if any; membership in the Empire is not required.'],
                ['Наберите больше всех голосов областей курфюрстов. Столица в такой области даёт её голос; иначе обычно решает большинство влияния. Ничью разрешает действующий император.', 'Win the most elector areas. A capital there secures its vote; otherwise the greatest influence usually wins. The incumbent breaks ties.'],
                ['Обычно выборы проходят при смене правителя, если имперский авторитет не выше 4. Авторитет прибавляется к налогу и резерву императора; высокие значения также приносят власть монарха и престиж.', 'Normally a ruler change triggers an election at authority 4 or less. Authority adds to tax and manpower; higher levels also pay monarch power and prestige.'],
            ], related: ['elector', 'imperialAuthority', 'hre'],
        },
        imperialAuthority: {
            icon: 'eagle', tone: 'gold', cat: ['СРИ', 'HRE'],
            title: ['Имперский авторитет', 'Imperial Authority'],
            summary: ['Авторитет императора меняется от 0 до 6. Более высокий авторитет увеличивает доход, рекрутский резерв и бонусы императора.', 'Imperial Authority ranges from 0 to 6. Higher authority increases the Emperor’s income, manpower, and bonuses.'],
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
            summary: ['При смене императора курфюрст голосует за его преемника.', 'At succession, an elector votes for the next Emperor.'],
            rules: [
                ['Контроль областей курфюрстов и высокое влияние в них решают исход императорских выборов.', 'Controlling elector areas or holding the most influence there decides imperial elections.'],
            ],
            related: ['hre', 'influence', 'imperialAuthority'],
        },
        notHre: {
            icon: 'notHre', tone: 'muted', cat: ['СРИ', 'HRE'],
            title: ['Вне СРИ', 'Not HRE'],
            summary: ['Область с этим жетоном вышла из СРИ. Она находится внутри исторической границы империи.', 'This area has left the Holy Roman Empire. It is inside the historical border.'],
            rules: [
                ['Такая область перестаёт считаться имперской для целей СРИ и авторитета Императора.', 'The area no longer counts as imperial for HRE rules or Imperial Authority.'],
            ],
            related: ['hre', 'imperialAuthority'],
        },
        stateReligion: {
            icon: 'cross', tone: 'faith', cat: ['Религия', 'Religion'],
            title: ['Государственная религия', 'State Religion'],
            summary: ['Это официальная религия вашей державы. Совпадение веры области с государственной религией предотвращает религиозные разногласия.', 'This is your realm’s official religion. A matching area faith prevents religious dissent.'],
            rules: [
                ['Слой «Религия» (клавиша 2) показывает веру каждой области на карте.', 'Press 2 (Religion layer) to view every area\'s faith on the map.'],
                ['Обычная смена веры стоит престижа и стабильности и может вызвать беспорядки; контрреформация оплачивается УПР без этих штрафов.', 'Normal conversion costs prestige and stability; Counter-Reformation costs ADM without those penalties.'],
            ],
            related: ['catholic', 'orthodox', 'muslim', 'protestant', 'counterReformed', 'act.convert'],
        },
        catholic: {
            icon: 'cross', tone: 'faith', cat: ['Религия', 'Religion'],
            title: ['Католичество', 'Catholicism'],
            summary: ['В первой эпохе католичество распространено в Западной Европе. Католические державы участвуют в работе Курии.', 'Catholicism is the faith of Western Europe in Age I. Catholic realms participate in the Papal Curia.'],
            rules: [
                ['Только католическая держава может получать кардиналов и контролировать Курию (картами «Человек церкви»).', 'Only a Catholic realm can gain Cardinals and control the Curia (through Man of the Church cards).'],
                ['Со II эпохи католическая держава может сменить веру на протестантизм, а после Тридентского собора — принять контрреформацию. Контрреформация считается католичеством.', 'From Age II a Catholic realm may turn Protestant, and after the Council of Trent adopt the Counter-Reformation, which still counts as Catholic.'],
                ['Браки — только с христианскими державами.', 'Marriages only with Christian realms.'],
                ['Если ваша провинция находится в области другой веры, в области есть религиозные разногласия. В фазе мира добавьте беспорядки в один ваш город в каждой такой области. Потеряйте 1 влияние или добавьте беспорядки вассалу.', 'An area of another faith with your provinces has religious dissent. In the Peace Phase, add unrest to one of your towns in each such area. Lose 1 Influence or add unrest to a vassal.'],
            ],
            related: ['cardinal', 'counterReformed', 'protestant', 'act.convert'],
        },
        orthodox: {
            icon: 'cross', tone: 'faith', cat: ['Религия', 'Religion'],
            title: ['Православие', 'Orthodoxy'],
            summary: ['Православие распространено в Восточной Европе. Православная держава тратит меньше на восстановление стабильности.', 'Orthodoxy is the faith of Eastern Europe. An Orthodox realm pays less to restore stability.'],
            rules: [
                ['Подъём стабильности с −1 до 0 и с 0 до +1 стоит на 1 УПР меньше.', 'Raising stability from −1 to 0 and from 0 to +1 costs 1 ADM less.'],
                ['В Курии не участвует; сменить государственную веру обычным действием нельзя.', 'Takes no part in the Curia; cannot change state religion by the basic action.'],
                ['Браки — только с христианскими державами.', 'Marriages only with Christian realms.'],
                ['Если ваша провинция находится в области другой веры, в области есть религиозные разногласия. В фазе мира добавьте беспорядки в один ваш город в каждой такой области. Потеряйте 1 влияние или добавьте беспорядки вассалу.', 'An area of another faith with your provinces has religious dissent. In the Peace Phase, add unrest to one of your towns in each such area. Lose 1 Influence or add unrest to a vassal.'],
            ],
            related: ['stability', 'stateReligion', 'act.convert'],
        },
        muslim: {
            icon: 'cross', tone: 'faith', cat: ['Религия', 'Religion'],
            title: ['Ислам', 'Islam'],
            summary: ['Ислам распространён в Анатолии, на Ближнем Востоке и в Северной Африке.', 'Islam is the faith of Anatolia, the Middle East, and North Africa.'],
            rules: [
                ['В I–II эпохах контролёр Курии может объявить крестовый поход против области, где 2+ провинций принадлежат мусульманским державам.', 'In Ages I–II the Papal Controller may call a Crusade on an area where 2+ provinces belong to Muslim realms.'],
                ['Браки — только с мусульманскими державами. В Курии не участвует; сменить государственную веру обычным действием нельзя.', 'Marriages only with Muslim realms. Takes no part in the Curia; cannot change state religion by the basic action.'],
                ['Если ваша провинция находится в области другой веры, в области есть религиозные разногласия. В фазе мира добавьте беспорядки в один ваш город в каждой такой области. Потеряйте 1 влияние или добавьте беспорядки вассалу.', 'An area of another faith with your provinces has religious dissent. In the Peace Phase, add unrest to one of your towns in each such area. Lose 1 Influence or add unrest to a vassal.'],
            ],
            related: ['cardinal', 'stateReligion', 'act.convert'],
        },
        diverse: {
            icon: 'cross', tone: 'faith', cat: ['Религия', 'Religion'],
            title: ['Смешанная вера', 'Diverse Faiths'],
            summary: ['В области нет преобладающей веры.', 'No single faith dominates this area.'],
            rules: [
                ['В такой области у любой державы есть религиозные разногласия. В фазе мира добавьте беспорядки в один свой город в этой области. Потеряйте 1 влияние или добавьте беспорядки вассалу.', 'This area has religious dissent for every realm. In the Peace Phase, add unrest to one of your towns there. Lose 1 Influence or add unrest to a vassal.'],
                ['Её нельзя обратить и нельзя принять как государственную веру. Малые державы в ней сохраняют веру по справочному листу.', 'It cannot be converted nor adopted as a state religion. Minor realms there keep the faith of their player aid.'],
            ],
            related: ['stateReligion', 'unrest', 'act.convert'],
        },
        protestant: {
            icon: 'cross', tone: 'faith', cat: ['Религия', 'Religion'],
            title: ['Протестантизм / Реформация', 'Protestantism / Reformation'],
            summary: ['Со второй эпохи протестантизм распространяется по Европе. Он влияет на союзы и на СРИ.', 'Protestantism spreads across Europe from Age II. It affects alliances and the Holy Roman Empire.'],
            rules: [
                ['Протестантские державы не участвуют в Курии, но открывают особые миссии и события.', 'Protestant realms leave the Curia but unlock distinct missions and events.'],
                ['Обращение области стоит на 1 УПР дешевле; карта «Развитие» тоже на 1 УПР дешевле.', 'Converting an area costs 1 ADM less; the Development card also costs 1 ADM less.'],
                ['Протестантская держава может вернуться в католичество обычным действием. Браки — только с христианскими державами.', 'A Protestant realm may return to Catholicism by the basic action. Marriages only with Christian realms.'],
                ['Если ваша провинция находится в области другой веры, в области есть религиозные разногласия. В фазе мира добавьте беспорядки в один ваш город в каждой такой области. Потеряйте 1 влияние или добавьте беспорядки вассалу.', 'An area of another faith with your provinces has religious dissent. In the Peace Phase, add unrest to one of your towns in each such area. Lose 1 Influence or add unrest to a vassal.'],
            ],
            related: ['stateReligion', 'counterReformed', 'act.convert', 'hre'],
        },
        counterReformed: {
            icon: 'cross', tone: 'faith', cat: ['Религия', 'Religion'],
            title: ['Контрреформация', 'Counter-Reformed'],
            summary: ['Эта католическая вера противостоит Реформации.', 'This Catholic faith opposes the Reformation.'],
            rules: [
                ['Принимается за 3 УПР без потерь престижа, стабильности и браков. Во всём считается католичеством (Курия, крестовые походы, браки).', 'Adopted for 3 ADM without prestige, stability, or marriage losses. Counts as Catholic in every respect (Curia, Crusades, marriages).'],
                ['Заразная вера: распространяется на новые области по значку событий, сдерживая протестантизм.', 'An infectious faith: it spreads to new areas on the event symbol, holding back Protestantism.'],
            ],
            related: ['stateReligion', 'protestant', 'act.convert'],
        },
        cardinal: {
            icon: 'mitre', tone: 'faith', cat: ['Религия', 'Religion'],
            title: ['Кардинал и Курия', 'Cardinal & Papal Curia'],
            summary: ['Кардиналы дают католическим державам влияние в Курии.', 'Cardinals give Catholic realms influence in the Papal Curia.'],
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
            summary: ['Потратьте колониста, чтобы основать город на дальней территории. Получение колониста само по себе не размещает город или отряд на карте.', 'Spend a Colonist to found a town in a distant territory. Gaining a Colonist does not put a town or a unit on the map.'],
            rules: [
                ['Сначала действием «Исследование» получите претензию — свой знак на свободной дальней территории. Затем территория должна быть связана со столицей цепочкой ваших городов и, через море, кораблей.', 'First use Explore to get a Claim, your marker on an empty Distant Territory. It must also connect to your capital through your Towns and Ships across the sea.'],
                ['В свой ход выберите эту территорию на карте и нажмите «Колонизовать». В открывшемся окне выберите, сколько колонистов потратить. После действия знак претензии исчезнет, а вместо него появится ваш малый город.', 'On your turn, select the Territory on the map and choose Colonize. In the window, choose how many Colonists to spend. The Claim is removed and your Small Town takes its place.'],
                ['Обычно цена — 4 единицы: каждый потраченный колонист заменяет 1 административную власть. Например, можно потратить 2 колониста и 2 административной власти, либо 4 колониста, либо 4 административной власти. Потраченные колонисты уходят из запаса.', 'The usual cost is 4: each Colonist spent replaces 1 Administrative Power. For example, pay 2 Colonists and 2 Administrative Power, or 4 of either. Spent Colonists leave your pool.'],
                ['При заключении союза с дальней малой державой учитывайте колонистов как влияние. Не тратьте их при заключении союза. При призыве этого союзника на войну потратьте колонистов вместо влияния.', 'When you form an alliance with a distant non-player realm, count Colonists as Influence. Do not spend them for the alliance. To call that ally to war, spend Colonists instead of Influence.'],
            ],
            related: ['act.explore', 'claim', 'act.colonize', 'adm', 'npr'],
        },
        revolution: {
            icon: 'torch', tone: 'unrest', cat: ['Эпоха IV', 'Age IV'],
            title: ['Революция', 'Revolution'],
            summary: ['Жетон отмечает область революции. В поздних эпохах революция влияет на политику и конфликты.', 'This token marks a revolutionary area. In the later Ages, revolution affects politics and conflicts.'],
            rules: [
                ['Накладывается картами событий IV эпохи и запускает особые эффекты «борьбы за власть».', 'Placed by Age IV events and fuels Power Struggle effects.'],
            ],
            related: ['unrest', 'battleground', 'stability'],
        },
        illHealth: {
            icon: 'skull', tone: 'muted', cat: ['Персонажи и карта', 'Characters & Map'],
            title: ['Нездоровье / чума', 'Ill Health / Plague'],
            summary: ['Жетон болезни угрожает жизни персонажа. В области он уменьшает налог.', 'An Ill Health token puts a character at risk of death. In an area, it reduces tax.'],
            rules: [
                ['На полководце 2 маркера нездоровья приводят к его гибели; на правителе ускоряют риск смерти.', '2 ill-health tokens kill a general; on a ruler they increase the chance of death.'],
                ['На области (чума) уменьшает её налоговый доход вдвое до конца раунда.', 'On a map area (plague) it halves that area\'s tax income until round end.'],
            ],
            related: ['mortality', 'ruler', 'disputedSuccession', 'leader'],
        },
        battleground: {
            icon: 'target', tone: 'unrest', cat: ['Эпоха', 'Age'],
            title: ['Поле борьбы', 'Battleground'],
            summary: ['Карта борьбы за власть называет ключевую область или цель эпохи.', 'The Power Struggle card identifies the key region or objective for the Age.'],
            rules: [
                ['Успехи в этом регионе приносят дополнительный престиж при подведении итогов эпохи.', 'Success here awards extra prestige when scoring the struggle.'],
            ],
            related: ['prestige', 'mission'],
        },
        actionCard: {
            icon: 'cards', tone: 'gold', cat: ['Карты', 'Cards'],
            title: ['Карта действий', 'Action Card'],
            summary: ['Карта действия относится к административной, дипломатической или военной колоде. Заплатите цену, указанную значками вверху карты.', 'An action card belongs to the Administrative, Diplomatic, or Military deck. Pay the cost shown at the top of the card.'],
            rules: [
                ['Лимит руки в конце раунда — 5 карт.', 'Hand limit at the end of a round is 5 cards.'],
                ['На карте может быть указан советник или полководец — его можно нанять ко двору как малое действие.', 'May also carry an advisor or leader who can be appointed as a minor action.'],
            ],
            related: ['act.draw', 'displayCard', 'covertAction', 'reaction', 'battleAction'],
        },
        displayCard: {
            icon: 'book', tone: 'gold', cat: ['Карты', 'Cards'],
            title: ['Постоянное действие (витрина)', 'Display Card'],
            summary: ['Оставьте карту открытой. Её эффект действует постоянно или допускает повторное применение.', 'Keep this card face up. Its effect continues or you can use it again.'],
            rules: [
                ['Одновременно на витрине может быть до 2 карт; они доступны во вкладке «Миссии» до исчерпания зарядов.', 'Up to 2 display cards may be active at once; use them in the Missions tab until charges run out.'],
            ],
            related: ['actionCard'],
        },
        covertAction: {
            icon: 'dagger', tone: 'prestige', cat: ['Карты', 'Cards'],
            title: ['Тайное действие', 'Covert Action'],
            summary: ['Направьте тайное действие против соперника. К таким действиям относятся шпионаж, саботаж и подрывная деятельность.', 'Use a covert action against a rival. Examples include espionage, sabotage, and subversion.'],
            rules: [
                ['Некоторые тайные действия играются прямо в ответ на ход другого игрока (реакция).', 'Some covert actions can be played as a reaction to another player\'s turn.'],
            ],
            related: ['actionCard', 'reaction'],
        },
        reaction: {
            icon: 'bolt', tone: 'gold', cat: ['Карты', 'Cards'],
            title: ['Реакция', 'Reaction'],
            summary: ['Примените реакцию при указанном условии. Это можно сделать и в чужой ход.', 'Use a reaction when its condition occurs. You can do this during another player’s turn.'],
            rules: [
                ['Не тратит ваш обычный ход в фазе действий.', 'Does not consume your regular turn in the Action phase.'],
            ],
            related: ['actionCard', 'covertAction'],
        },
        battleAction: {
            icon: 'swords', tone: 'mil', cat: ['Карты', 'Cards'],
            title: ['Боевое действие', 'Battle Action'],
            summary: ['Разыграйте карту в бою или при осаде, чтобы усилить свои войска.', 'Play this card during a battle or siege to strengthen your forces.'],
            rules: [
                ['Даёт дополнительные кубики, перебросы или защиту от потерь.', 'Grants extra dice, rerolls, or casualty protection.'],
            ],
            related: ['act.fight', 'battleDice', 'actionCard'],
        },
        ruleProcedure: {
            icon: 'book', tone: 'neutral', cat: ['Журнал', 'Journal'],
            title: ['Процедура правил', 'Rule procedure'],
            summary: ['Сообщите игрокам об этом шаге правил. Это может быть проверка или повторный бросок.', 'Tell the players about this rule step. It can be a check or a new roll.'],
            rules: [], related: ['activity', 'act.phase'],
        },
        mission: {
            icon: 'check', tone: 'gold', cat: ['Победа', 'Victory'],
            title: ['Миссия', 'Mission'],
            summary: ['Миссия — закрытая цель вашей державы. Выполните её для получения престижа и награды.', 'A mission is a private objective for your realm. Complete it to gain prestige and a reward.'],
            rules: [
                ['Ваши миссии скрыты от соперников, пока вы их не закроете.', 'Your missions stay hidden from rivals until scored.'],
                ['Обменять или добрать новую миссию можно в фазе добора.', 'You can swap or draw a new mission during the Draw phase.'],
            ],
            related: ['prestige', 'act.draw'],
        },
        event: {
            icon: 'book', tone: 'gold', cat: ['Фаза II · Действия', 'Phase II · Actions'],
            title: ['Событие эпохи', 'Age Event'],
            summary: ['Событие действует в текущем раунде. До паса каждый игрок должен взять хотя бы одно событие.', 'An event affects the current round. Each player must take at least one event before passing.'],
            rules: [
                ['Выбор события занимает ваш ход и открывает один из вариантов ответа (A, B, …).', 'Taking an event uses your turn and resolves one of its options (A, B, …).'],
                ['Нажмите на подсвеченное название страны или области в тексте события, чтобы сразу увидеть её на карте.', 'Click any highlighted realm or area name inside an event to locate it on the map.'],
            ],
            related: ['act.pass'],
        },
        idea: {
            icon: 'book', tone: 'adm', cat: ['Держава', 'Realm'],
            title: ['Идея', 'Idea'],
            summary: ['Изучите идею на вкладке державы. Административные, дипломатические и военные идеи дают постоянные улучшения.', 'Research an idea in the Realm tab. Administrative, Diplomatic, and Military ideas give permanent improvements.'],
            rules: [
                ['Требует указанное количество власти монарха и тратит основной ход.', 'Costs the listed monarch power and takes your main action.'],
                ['Даёт долгосрочные бонусы на всю оставшуюся кампанию.', 'Grants lasting bonuses for the rest of the campaign.'],
            ],
            related: ['monarchPower', 'adm', 'dip', 'mil'],
        },
        secondaryEffects: {
            icon: 'book', tone: 'gold', cat: ['Событие', 'Event'],
            title: ['Последующие эффекты', 'Subsequent effects'],
            summary: ['После основного текста примените нижние символы слева направо. У невыбранных событий пропустите основной текст. Их нижние символы действуют после выбора событий.', 'After the main text, resolve the bottom symbols from left to right. Skip the main text of unchosen events. Resolve their bottom symbols after event selection.'],
            rules: [['Эффекты выполняются автоматически; если требуется выбор, игра запрашивает решение.', 'Effects resolve automatically; the game prompts when a choice is needed.']],
            related: ['event', 'unrest', 'rebelDice', 'mortality'],
        },
        secondaryUnrest: {
            icon: 'rebel', tone: 'gold', cat: ['Последующий эффект', 'Subsequent effect'],
            title: ['Беспокойство и восстания', 'Unrest and Rebellion'],
            summary: ['Проверяйте области по очереди. Бросьте один кубик мятежников за каждый город или вассала с беспорядками. Не учитывайте занятые и восставшие города. Для выбранного события активная держава бросает не более одного кубика и при необходимости выбирает цель. Бот бросает не более пяти кубиков.', 'Check each area separately. Roll one Rebel Die for each town or vassal with unrest. Do not count occupied or rebel towns. For a chosen event, the active realm rolls at most one die and chooses the target if necessary. A bot rolls at most five dice.'],
            rules: [], related: ['unrest', 'rebelDice'],
        },
        secondaryNative: {
            icon: 'colonist', tone: 'gold', cat: ['Последующий эффект', 'Subsequent effect'],
            title: ['Восстание туземцев', 'Native Uprising'],
            summary: ['Державы теряют по одному колонисту и получают беспорядки в дальнем городе. Активная держава может избежать одного из этих эффектов.', 'Each realm loses a Colonist and gains unrest in a distant town. The active realm can avoid one of these effects.'],
            rules: [], related: ['colonist', 'unrest'],
        },
        secondaryLostAtSea: {
            icon: 'ship', tone: 'gold', cat: ['Последующий эффект', 'Subsequent effect'],
            title: ['Потеря в море', 'Lost at Sea'],
            summary: ['Каждая другая держава теряет один корабль, который не находится рядом с дружественным портом.', 'Each other realm loses one ship that is not adjacent to a friendly port.'],
            rules: [], related: ['ships', 'port'],
        },
        secondaryPirates: {
            icon: 'anchor', tone: 'gold', cat: ['Последующий эффект', 'Subsequent effect'],
            title: ['Пираты', 'Pirates'],
            summary: ['Разместите пирата в морском торговом узле. Если игра запросит узел, выберите его.', 'Place a pirate in a maritime trade node. If the game asks for a node, select one.'],
            rules: [], related: ['pirates', 'tradeNode'],
        },
        secondaryCardinal: {
            icon: 'mitre', tone: 'gold', cat: ['Последующий эффект', 'Subsequent effect'],
            title: ['Смерть кардинала', 'Cardinal dies'],
            summary: ['Один кардинал покидает Курию. Римский кардинал остаётся.', 'One cardinal leaves the Curia. The Cardinal of Rome stays.'],
            rules: [], related: ['cardinal'],
        },
        secondaryAttrition: {
            icon: 'swords', tone: 'gold', cat: ['Последующий эффект', 'Subsequent effect'],
            title: ['Истощение войск', 'Attrition'],
            summary: ['Каждая воюющая держава теряет один сухопутный отряд за каждые четыре на карте. Держава, выбравшая событие, не теряет отряды.', 'Each realm at war loses one land unit for every four it has on the map. The realm that chose the event loses no units.'],
            rules: [], related: ['army', 'act.declareWar'],
        },
        secondaryDisloyal: {
            icon: 'vassal', tone: 'gold', cat: ['Последующий эффект', 'Subsequent effect'],
            title: ['Непокорные вассалы', 'Disloyal Vassals'],
            summary: ['Нелояльные вассалы вызывают беспорядки. Они могут восстать.', 'Disloyal vassals cause unrest. They can revolt.'],
            rules: [], related: ['vassal', 'unrest', 'rebels'],
        },
        secondaryDnpr: {
            icon: 'minor', tone: 'gold', cat: ['Последующий эффект', 'Subsequent effect'],
            title: ['Расширение динамических держав', 'Dynamic Realm expansion'],
            summary: ['Динамические малые державы указанных цветов могут расширить свои владения.', 'Dynamic non-player realms of the indicated colours can gain territory.'],
            rules: [], related: ['npr'],
        },
        secondaryReligious: {
            icon: 'cross', tone: 'gold', cat: ['Последующий эффект', 'Subsequent effect'],
            title: ['Распространение религии', 'Religious spread'],
            summary: ['Выберите область рядом с группой протестантских или контрреформированных областей. Положите в неё жетон той же веры. Не выбирайте православную или мусульманскую область.', 'Select an area adjacent to a group of Protestant or Counter-Reformed areas. Place a matching faith token there. Do not select an Orthodox or Muslim area.'],
            rules: [], related: ['stateReligion'],
        },
        secondaryRevolution: {
            icon: 'torch', tone: 'gold', cat: ['Последующий эффект', 'Subsequent effect'],
            title: ['Распространение революции', 'Revolution spreads'],
            summary: ['Положите жетон революции рядом с группой революционных областей. Если жетонов нет, выберите две столичные области игроков. Положите по одному жетону в каждую.', 'Place a Revolutionary token next to a group of revolutionary areas. If there are no tokens, select two player capital areas. Place one token in each.'],
            rules: [], related: ['revolution'],
        },
        secondaryPowerStruggle: {
            icon: 'target', tone: 'gold', cat: ['Последующий эффект', 'Subsequent effect'],
            title: ['Борьба за власть', 'Power Struggle'],
            summary: ['Если сценарий разрешает этот символ, предстоящая борьба за власть становится активной. Сам символ не даёт очков.', 'If the scenario permits this symbol, the upcoming Power Struggle becomes active. The symbol gives no points.'],
            rules: [], related: ['battleground', 'prestige'],
        },
        estatesGeneral: {
            icon: 'crown', tone: 'dip', cat: ['Держава', 'Realm'],
            title: ['Генеральные штаты', 'Estates-General'],
            summary: ['До Нидерландской революции Нидерландами правит собрание сословий, а не монарх.', 'Before the Dutch Revolt, an assembly of the estates governs the Netherlands instead of a monarch.'],
            rules: [
                ['Пока правитель — Генеральные штаты, Нидерланды не объявляют войн (но могут откликаться на призыв союзников) и не заключают династических браков.', 'While the Estates-General rule, the Netherlands may not Declare War (they may still answer Allies’ calls to arms) nor enter Royal Marriages.'],
                ['Сменяется обычным правителем по событию «Голландцы объявляют независимость».', 'Replaced by an ordinary Ruler when the “Dutch Declare Independence” Event resolves.'],
            ],
            related: ['ruler', 'marriage', 'alliance'],
        },
        peaceKeep: {
            icon: 'scroll', tone: 'gold', cat: ['Фаза мира', 'Peace phase'],
            title: ['Сохранить положение (мирное условие)', 'Keep Current Board State (peace term)'],
            summary: ['Это условие доступно при частичной или полной победе. Владельцы получают занятые столицы обратно за выкуп в 10 дукатов. Остальные занятые провинции остаются у оккупантов.', 'This term requires Partial or Total Victory. Owners recover occupied capitals for a ransom of 10 ducats. Occupiers keep the other occupied provinces.'],
            rules: [
                ['Победитель вместо этого может обменять занятые провинции на равные по налогу, вернуть их за 3 дуката за налог или освободить нечужие ядра ради престижа.', 'The Victor may instead swap occupied Provinces for equal tax value, return them for 3 ducats per tax value, or Liberate non-core Provinces for Prestige.'],
                ['Доступно против игроков, ботов и ННИД; занимать столицу проигравшего не требуется.', 'Available against players, bots and NPRs; occupying the Loser’s Capital is not required.'],
            ],
            related: ['act.peace', 'occupation', 'peaceAnnex'],
        },
        peaceAnnex: {
            icon: 'scroll', tone: 'gold', cat: ['Фаза мира', 'Peace phase'],
            title: ['Полная аннексия (мирное условие)', 'Full Annexation (peace term)'],
            summary: ['Это условие требует полной победы над ботом или малой державой. Все законные провинции проигравшей стороны переходят в состав державы победителя.', 'This term requires Total Victory against a bot or a non-player realm. The victor incorporates all the loser’s de jure provinces.'],
            rules: [
                ['Против державы игрока недоступна — максимум унижение или вассализация.', 'Not available against a player realm — Humiliation or Vassalization at most.'],
                ['Снимите с аннексированных провинций жетоны союза, брака, войны и оккупации. Если проигравшая держава была активным союзником игрока, этот игрок теряет 2 престижа.', 'Remove alliance, royal marriage, war, and occupation tokens from the annexed provinces. If the loser was a player’s active ally, that player loses 2 prestige.'],
                ['Сбросив претензию в области с аннексированными провинциями, можно снять там 2 беспорядка.', 'Discarding a Claim in an Area with annexed Provinces also removes 2 Unrest there.'],
            ],
            related: ['act.peace', 'vassal', 'peaceKeep'],
        },
        administrativeSkill: {
            icon: 'crown', tone: 'adm', cat: ['Двор', 'Court'],
            title: ['Суммарный административный навык', 'Administrative Skill Total'],
            summary: ['Сложите административный навык правителя и навык административного советника.', 'For this check, add the ruler’s Administrative skill to the Administrative advisor’s skill.'],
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
            summary: ['Советник даёт постоянный бонус. Платите за его содержание каждый раунд.', 'An advisor gives a permanent bonus. Pay the advisor’s upkeep each round.'],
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
            summary: ['В фазе IV три навыка правителя определяют доход административной, дипломатической и военной власти.', 'In Phase IV, the ruler’s three skills determine your Administrative, Diplomatic, and Military Power income.'],
            rules: [
                ['В конце раунда проверяется символ смертности правителя. После смерти возможен спор за наследство и выборы Императора СРИ.', 'During Cleanup the ruler\'s mortality symbol is rolled. Death may trigger disputed succession or HRE elections.'],
                ['Во время междуцарствия (пока нет правителя) каждый навык равен 1.', 'During an Interregnum (no ruler), every skill counts as 1.'],
            ],
            related: ['monarchPower', 'mortality', 'illHealth', 'disputedSuccession', 'advisor'],
        },
        leader: {
            icon: 'swords', tone: 'mil', cat: ['Двор', 'Court'],
            title: ['Полководец (генерал / адмирал)', 'Leader (General / Admiral)'],
            summary: ['Командир добавляет боевые кубики. В бою каждая сторона может использовать одного командира.', 'A leader adds battle dice. Each side can use one leader in a battle.'],
            rules: [
                ['Назначается с карты действий в руке за указанную военную власть (малое действие). Генерал командует на суше, адмирал — в море.', 'Appointed from an action card in hand for its listed MIL (minor action). Generals lead on land; admirals lead at sea.'],
                ['Погибает при выпадении символа смертности или получении 2 маркеров нездоровья.', 'Dies if their mortality symbol is rolled or upon taking 2 ill-health tokens.'],
            ],
            related: ['act.fight', 'battleDice', 'mortality', 'advisor', 'actionCard'],
        },
        botPower: {
            icon: 'bot', tone: 'muted', cat: ['Боты', 'Bots'],
            title: ['Сила бота', 'Bot Power'],
            summary: ['Число рядом с именем бота показывает его запас силы. Бот тратит силу на действия. Без силы он не может оплатить действие.', 'The number beside the bot’s name shows its available Bot Power. Each bot action costs points. Without points, the bot cannot pay for an action.'],
            rules: [
                ['В фазе дохода каждые 5 дукатов дохода дают боту 1 очко силы. Предел этого дохода — 5 очков за раунд. За каждый жетон процентов бот теряет 1 очко. Неиспользованные очки остаются на следующий раунд.', 'In the Income Phase, the bot gains 1 point per 5 ducats of income. This gain cannot exceed 5 points per round. Each interest token costs 1 point. The bot keeps unused points for the next round.'],
                ['Первый бот, который спасовал, получает 2 очка. Второй получает 1 очко. При 20 малых или 8 крупных городах и более держава получает ещё 1 очко. Сценарий может задать начальную силу бота.', 'The first bot to pass gains 2 points. The second gains 1. A realm gains 1 more if it has at least 20 small towns or 8 large towns. The scenario can set the starting Bot Power.'],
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
            suppressUnrest: 'unrest', siege: 'act.siege', fight: 'act.fight', retreat: 'act.retreat',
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
