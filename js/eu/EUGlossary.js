// EUGlossary.js — interactive mechanic cheat-sheet, 1-second hover tooltip data,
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
        'trade node': 'tradeNode', 'trade power': 'tradePower',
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
        // ── Resources & monarch power ────────────────────────────────────────
        adm: {
            icon: 'crown', tone: 'adm', cat: ['Ресурс', 'Resource'],
            title: ['Административная власть', 'Administrative Power'],
            summary: ['Очки управления государством. Отображаются зелёной короной в правом верхнем углу.', 'Points used to govern your realm, shown by the green crown in the top-right bar.'],
            rules: [
                ['Тратится на повышение стабильности, обращение областей, колонизацию, идеи и административные карты.', 'Spent on raising stability, converting areas, colonizing, ideas, and admin cards.'],
                ['Максимум на планшете — 10. Излишек сверх предела в фазе дохода сгорает.', 'Capped at 10 on your mat; excess gained during Income is lost.'],
            ],
            tip: ['Держите запас 3–5 очков перед фазой мира, чтобы быстро погасить падение стабильности или беспорядки.', 'Keep 3–5 saved before Peace to recover quickly from stability drops.'],
            related: ['monarchPower', 'stability', 'act.convert', 'act.colonize'],
        },
        dip: {
            icon: 'quill', tone: 'dip', cat: ['Ресурс', 'Resource'],
            title: ['Дипломатическая власть', 'Diplomatic Power'],
            summary: ['Очки дипломатии, торговли и влияния. Отображаются синим пером в правом верхнем углу.', 'Points for diplomacy, trade, and influence, shown by the blue quill in the top-right bar.'],
            rules: [
                ['Тратится на размещение влияния, торговлю, браки, союзы, фабрикацию претензий и морские/дипломатические карты.', 'Spent on placing influence, trading, marriages, alliances, claims, and diplomatic cards.'],
                ['Максимум на планшете — 10. Контролёр Курии получает +1 в фазе дохода.', 'Capped at 10. The Papal Controller gains +1 during Income.'],
            ],
            tip: ['1 очко дипломатии на торговлю часто окупается сразу 6–12 дукатами.', '1 Diplomatic Power spent on Trade often returns 6–12 ducats immediately.'],
            related: ['monarchPower', 'act.trade', 'influence', 'claim'],
        },
        mil: {
            icon: 'swords', tone: 'mil', cat: ['Ресурс', 'Resource'],
            title: ['Военная власть', 'Military Power'],
            summary: ['Очки ведения войны и командования. Отображаются красными мечами в правом верхнем углу.', 'Points for warfare and command, shown by the crossed swords in the top-right bar.'],
            rules: [
                ['Тратится на марш армий, поход флота, набор войск, объявление войны, восстановление резерва и назначение полководцев.', 'Spent on marching, sailing, recruiting, declaring war, refreshing manpower, and appointing leaders.'],
                ['Максимум на планшете — 10. Пополняется в фазе дохода по навыку правителя.', 'Capped at 10. Refilled in Income based on your ruler skill.'],
            ],
            tip: ['Без хотя бы 1 очка военной власти вы не сможете двинуть войско или нанять отряды в решающий ход.', 'Without at least 1 Military Power you cannot march or recruit on a critical turn.'],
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
                ['Приходят из налогов городов, вассалов (по ½ дуката за пару), торговли и раннего паса.', 'Earned from town taxes, vassals (½ ducat per pair), trade, and passing early.'],
                ['Если в казне накапливается 50+ дукатов, в фазе дохода появляется коррупция (штраф властью монарха).', 'Holding 50+ ducats triggers corruption in Income (losing monarch power).'],
            ],
            tip: ['Не копите лишние горы золота сверх 49 дукатов — вкладывайте в армию, влияние или флот.', 'Avoid hoarding past 49 ducats; invest in troops, influence, or ships.'],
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
        stability: {
            icon: 'balance', tone: 'stab', cat: ['Держава', 'Realm'],
            title: ['Стабильность', 'Stability'],
            cost: 'от 5 УПР + текущая',
            summary: ['Устойчивость вашей державы по шкале от −3 до +3. Влияет на доход, власть и риск мятежей.', 'Internal order of your realm from −3 to +3. Affects income, monarch power, and revolt risk.'],
            rules: [
                ['На +1 и выше даёт +2 дуката к доходу; на −1 и ниже отнимает 2 дуката.', 'At +1 or higher gives +2 ducat income; at −1 or lower subtracts 2 ducats.'],
                ['На +3 даёт +2 бонусной власти монарха; на −3 отнимает 1. Повышение на +3 даёт 2 очка управления вместо роста.', 'At +3 grants +2 bonus monarch power; at −3 subtracts 1.'],
                ['Повышение стоит 5 административной власти плюс текущее значение стабильности (основное действие).', 'Raising costs 5 Admin Power plus your current stability (main action).'],
            ],
            tip: ['Война без претензии (повода) сразу роняет стабильность на −2 (и ещё −1, если есть брак).', 'Declaring war without a claim drops stability by −2 (plus −1 more if married).'],
            related: ['adm', 'unrest', 'act.declareWar', 'loan'],
        },
        manpower: {
            icon: 'reserve', tone: 'mil', cat: ['Армия', 'Military'],
            title: ['Рекрутский резерв', 'Manpower'],
            summary: ['Доступные люди для найма регулярных сухопутных войск (дешевле наёмников вдвое).', 'Available recruits for raising regular land units (much cheaper than mercenaries).'],
            rules: [
                ['При найме регулярного отряда резерв переходит в «В строю», при потере — в «Уставшие».', 'Recruiting moves manpower to Deployed; losses move it to Exhausted.'],
                ['Восстановление резерва — малое действие (не тратит ход): 1 военная власть возвращает до 3 уставших отрядов.', 'Refreshing manpower is a minor action: 1 Military Power restores up to 3 exhausted units.'],
            ],
            related: ['act.recruit', 'mil', 'mercenary'],
        },
        tax: {
            icon: 'coin', tone: 'ducat', cat: ['Экономика', 'Economy'],
            title: ['Налог (базовый налог)', 'Tax Value'],
            summary: ['Ценность провинций и областей для казны и условий миссий.', 'Economic value of provinces and areas for income and mission goals.'],
            rules: [
                ['Малый город даёт 1 дукат налога, крупный город — 2 дуката. Оккупированные и мятежные города не платят.', 'Small town gives 1 tax, large town gives 2. Occupied or rebel towns do not pay.'],
                ['Несколько миссий, мирных требований и цена союза с малой державой считаются от суммы базового налога.', 'Missions, peace demands, and forging alliances with NPRs scale with base tax.'],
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
            summary: ['Семейный союз с другой державой. Защищает от нападений, даёт доступ к событиям и бонусной карте.', 'A dynastic bond with another realm. Deters attacks, unlocks events, and grants an action card.'],
            rules: [
                ['У державы по умолчанию до 3 жетонов брака. В одной сделке за 1 ДИП можно заключить брак и взять карту выбранной колоды.', 'Each realm starts with up to 3 marriage tokens. Signing a marriage costs 1 DIP and grants a card.'],
                ['Нападение на державу, с которой заключён брак, дополнительно снижает стабильность на −1.', 'Declaring war on a married realm inflicts an extra −1 stability penalty.'],
                ['Уменьшает стоимость мирного разрыва союза, а в событиях открывает шансы на унии и спорное наследование.', 'Reduces cost of breaking a peaceful alliance and unlocks succession events.'],
            ],
            tip: ['Заключайте брак с сильным соседом, чтобы обезопасить фланг и получить право претендовать на трон по событиям.', 'Marry a strong neighbor to secure your border and unlock succession events.'],
            related: ['disputedSuccession', 'alliance', 'influence', 'act.declareWar'],
        },
        disputedSuccession: {
            icon: 'brokenRing', tone: 'unrest', cat: ['Дипломатия', 'Diplomacy'],
            title: ['Спорное наследование', 'Disputed Succession'],
            summary: ['Особый кризис династии: даёт повод вмешаться в судьбу трона и заработать крупный престиж.', 'A succession crisis that creates a casus belli to contest a throne and score prestige.'],
            rules: [
                ['Появляется в результате событий или смерти правителя при наличии браков/влияния.', 'Triggered by events or ruler deaths when marriages or influence are present.'],
                ['По миру «Обеспечить наследование» даёт +3 престижа за каждый снятый жетон.', 'The Secure Succession peace term awards +3 prestige per removed token.'],
            ],
            related: ['marriage', 'act.peace', 'prestige'],
        },
        alliance: {
            icon: 'alliance', tone: 'dip', cat: ['Дипломатия', 'Diplomacy'],
            title: ['Союз', 'Alliance'],
            cost: '1 ДИП · ход',
            summary: ['Военный пакт с другой державой или малой державой. Позволяет звать союзников в войну.', 'A military pact with another realm or minor realm, letting you call them to arms.'],
            rules: [
                ['Лимит — до 3 союзов (идея может добавить ещё 1).', 'Up to 3 alliances by default (an idea can grant +1).'],
                ['Призыв в оборонительную войну стоит 1 влияние (в наступательную — 2). Союзная малая держава выставляет отряды на ½ своего налога (до 5).', 'Defensive call to arms costs 1 influence (offensive costs 2). An NPR ally sends units equal to ½ its tax (max 5).'],
                ['Отказ прийти на защиту союзника стоит −2 престижа, −5 влияния и накладывает перемирие.', 'Refusing a defensive call costs −2 prestige, −5 influence, and places a truce.'],
            ],
            tip: ['Союзник, граничащий с врагом, при призыве приносит ещё +1 военную власть.', 'An ally bordering the new enemy also grants +1 Military Power when called.'],
            related: ['act.forgeAlliance', 'marriage', 'influence', 'act.cutTies'],
        },
        'act.forgeAlliance': {
            icon: 'alliance', tone: 'dip', cat: ['Дипломатия', 'Diplomacy'],
            title: ['Союз с малой державой', 'Forge Alliance (NPR)'],
            cost: '1–3 ДИП · ход',
            summary: ['Присоединяет независимую малую державу к вашему лагерю — она будет воевать за вас и не достанется врагам.', 'Binds a minor realm (NPR) to your side so it fights for you instead of your rivals.'],
            rules: [
                ['Нужны: свободный жетон союза, мир с этой державой и минимум 2 кубика вашего влияния в её областях.', 'Requires a free alliance token, peace, and at least 2 of your influence in its areas.'],
                ['Цена — половина её базового налога в очках дипломатии (от 1 до 3).', 'Costs half its base tax in Diplomatic Power (1 to 3).'],
                ['Чтобы перехватить союз у соперника, у вас должно быть строго больше влияния, чем у него.', 'To steal an alliance from a rival, you must have strictly more influence than them.'],
            ],
            related: ['alliance', 'influence', 'npr', 'vassal'],
        },
        influence: {
            icon: 'cube', tone: 'dip', cat: ['Дипломатия', 'Diplomacy'],
            title: ['Влияние (кубики)', 'Influence'],
            cost: '1 ДИП (далее 1 ДИП или 3 дук.)',
            summary: ['Политическое присутствие вашей державы в областях на карте. Ключ к союзам, вассалам и миссиям.', 'Your political sway in map areas. Essential for alliances, vassals, claims, and missions.'],
            rules: [
                ['За одно действие первый кубик стоит 1 ДИП, каждый следующий — 1 ДИП или 3 дуката.', 'In one action the first cube costs 1 DIP; each extra costs 1 DIP or 3 ducats.'],
                ['Ограничения: не более 2 кубиков в одну область за ход и не более 5 кубиков всего в области.', 'Limits: max 2 cubes per area per turn, and max 5 cubes total per area.'],
                ['Размещается в соседних областях, прибрежных к вашим морям или по условиям карт.', 'Placed in adjacent areas, reachable coastlines, or via card effects.'],
            ],
            tip: ['Если кубики в запасе кончились, старые можно вернуть малым действием «Разрыв связей» или прямо при размещении.', 'If you run out of cubes, retrieve old ones via Cut Ties or inside the Influence panel.'],
            related: ['act.forgeAlliance', 'claim', 'act.cutTies', 'dip'],
        },
        claim: {
            icon: 'scroll', tone: 'claim', cat: ['Дипломатия', 'Diplomacy'],
            title: ['Претензия', 'Claim'],
            cost: '2 ДИП · ход',
            summary: ['Законный повод для войны (Casus Belli) и условие для покупки чужих провинций в области.', 'A lawful casus belli for war and a prerequisite for buying enemy provinces in that area.'],
            rules: [
                ['Позволяет объявить войну владельцу провинций в области без штрафа −2 к стабильности.', 'Lets you declare war on the owner without the −2 stability penalty.'],
                ['Общий запас жетонов претензий и щитов ограничен 8 штуками.', 'Your combined pool of Claim and Core tokens is limited to 8.'],
                ['Также даёт преимущество при мирном договоре и часто требуется для миссий.', 'Also required to purchase provinces in deals and for many missions.'],
            ],
            related: ['core', 'act.declareWar', 'act.deals', 'influence'],
        },
        core: {
            icon: 'seal', tone: 'core', cat: ['Держава', 'Realm'],
            title: ['Щитовая область (Core)', 'Core Area'],
            summary: ['Закреплённое историческое право на область, которой вы владеете полностью.', 'Permanent legal integration of an area you fully control.'],
            rules: [
                ['Доступна, когда все провинции области принадлежат вам. Отображается жетоном печати.', 'Available once you own every province in the area.'],
                ['Снимает часть рисков восстаний, считается как претензия при сделках и засчитывается в миссии.', 'Protects the area, counts as a claim in deals, and satisfies mission goals.'],
                ['Продажа собственной щитовой провинции стоит престижа.', 'Selling a province in your own core area costs prestige.'],
            ],
            related: ['claim', 'unrest', 'act.deals'],
        },
        vassal: {
            icon: 'vassal', tone: 'vassal', cat: ['Дипломатия', 'Diplomacy'],
            title: ['Вассал', 'Vassal'],
            summary: ['Зависимая провинция или малая держава под вашим сюзеренитетом.', 'A subordinate town or minor realm under your overlordship.'],
            rules: [
                ['Приносит ½ дуката налога за каждого вассала (считаются парами: 2 вассала = +1 дукат).', 'Pays ½ ducat of tax each (counted in pairs: 2 vassals = +1 ducat).'],
                ['В отличие от прямой аннексии, не требует сразу переваривать чужую веру и беспорядки; засчитывается во многие миссии.', 'Unlike direct annexation, eases unrest and faith penalties and counts toward many missions.'],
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
        'act.cutTies': {
            icon: 'close', tone: 'muted', cat: ['Малое действие', 'Minor action'],
            title: ['Разрыв связей', 'Cut Ties'],
            cost: 'Малое · ход не тратит',
            summary: ['Позволяет вернуть свои кубики влияния и претензии в запас или расторгнуть союз.', 'Retrieve your influence cubes or claims back to supply, or cancel an alliance.'],
            rules: [
                ['Не тратит ваш основной ход. Браки и щитовые жетоны этим действием не снимаются.', 'Does not spend your turn. Marriages and cores cannot be removed this way.'],
                ['Расторжение мирного союза стоит влияние (меньше, если есть брак); воюющего — всё влияние и стабильность, плюс перемирие.', 'Breaking a peaceful alliance costs influence; breaking a warring one costs all influence, stability, and adds a truce.'],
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
            summary: ['Перемещает вашу сухопутную армию по карте в соседние доступные области.', 'Moves your land army into reachable neighboring areas.'],
            rules: [
                ['Нажмите кнопку (или M), выберите своё войско, затем щёлкните по подсвеченной золотом области.', 'Click (or press M), select your army, then click a gold-highlighted destination area.'],
                ['Вход в область с вражеским войском запускает бой; в область с чужими городами без армии позволяет начать осаду.', 'Entering an enemy army starts a battle; entering unguarded enemy towns lets you besiege them.'],
                ['Завершает ваш ход в фазе действий. Нажмите Esc для отмены режима.', 'Ends your turn in the Action phase. Press Esc to cancel targeting.'],
            ],
            related: ['mil', 'act.siege', 'act.fight', 'act.retreat'],
        },
        'act.naval': {
            icon: 'ship', tone: 'dip', cat: ['Основное действие', 'Main action'],
            title: ['Поход флота', 'Naval Movement'],
            cost: '1 ВОЕН · ход',
            summary: ['Направляет корабли в соседние морские зоны, порты или ячейки охраны торговли.', 'Sends ships to adjacent sea zones, ports, or trade protection slots.'],
            rules: [
                ['Нажмите кнопку (или N), выберите свой флот, затем подсвеченное море, порт или кнопку якоря для охраны.', 'Click (or press N), pick your fleet, then pick a highlighted sea, port, or anchor slot.'],
                ['Лёгкий корабль на ячейке охраны повышает вашу торговую мощь в связанном морском узле.', 'A Light Ship on a protection slot boosts your Trade Power in the linked maritime node.'],
            ],
            related: ['ships', 'tradePower', 'blockade', 'mil'],
        },
        'act.recruit': {
            icon: 'reserve', tone: 'mil', cat: ['Основное действие', 'Main action'],
            title: ['Набор войск и флота', 'Recruit Units'],
            cost: '1 ВОЕН + дук. · ход',
            summary: ['Найм сухопутных отрядов в своей области и постройка кораблей в своём порту за одно действие.', 'Raise land units in an owned area and build ships in an owned port in one action.'],
            rules: [
                ['Регулярные войска тратят дукаты и рекрутский резерв (пехота 2, кавалерия 5, артиллерия 6 дук.).', 'Regular units spend ducats and manpower (infantry 2, cavalry 5, artillery 6).'],
                ['Наёмники не тратят резерв, но стоят дороже при найме и содержании.', 'Mercenaries skip manpower but cost more to hire and maintain.'],
                ['Корабли строятся только в портах: галера 2, лёгкий 4, тяжёлый 10 дук.', 'Ships are built in ports: galley 2, light 4, heavy 10 ducats.'],
            ],
            related: ['manpower', 'infantry', 'cavalry', 'artillery', 'ships', 'mercenary'],
        },
        'act.siege': {
            icon: 'castle', tone: 'mil', cat: ['Война', 'Warfare'],
            title: ['Осада', 'Siege'],
            summary: ['Захват (оккупация) вражеского города армией, стоящей в его области.', 'Capture (occupy) an enemy town using your army stationed in its area.'],
            rules: [
                ['Требуется ваше войско в области с чужим городом во время войны и без вражеской армии в ней.', 'Requires your army in an area with an enemy town during war and no enemy army present.'],
                ['Артиллерия ускоряет осады. Занятые города лишают врага налога и приближают полную победу.', 'Artillery accelerates sieges. Occupied towns deny enemy tax and count toward victory.'],
            ],
            related: ['occupation', 'artillery', 'fortress', 'act.peace'],
        },
        'act.fight': {
            icon: 'swords', tone: 'unrest', cat: ['Война', 'Warfare'],
            title: ['Бой', 'Battle'],
            summary: ['Проводит очередной раунд открытого сражения. Пока идёт ваш бой, другие действия заблокированы.', 'Resolves the next round of an open battle. Other actions wait until it finishes.'],
            rules: [
                ['Стороны бросают боевые кубики за свои отряды и бонусы полководца/карт.', 'Both sides roll battle dice for their units plus leader and card bonuses.'],
                ['Артиллерия и кавалерия бьют сильнее пехоты; потери и отступления выбирает владелец.', 'Artillery and cavalry hit harder than infantry; each owner chooses losses and retreats.'],
            ],
            related: ['battleDice', 'act.retreat', 'leader', 'battleAction'],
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
                ['Стоит 1 военную власть. Без претензии (повода) вы теряете −2 стабильности.', 'Costs 1 Military Power. Without a claim (casus belli) you lose −2 stability.'],
                ['Нападение на державу с вашим браком отнимает ещё −1 стабильности.', 'Attacking a realm you are married to costs an extra −1 stability.'],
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
                ['Частичная победа: перевес 2:1 по сухопутным войскам. Неопределённый белый мир отнимает −1 престижа у каждого игрока.', 'Partial Victory: 2:1 deployed land units. White peace costs −1 prestige each.'],
                ['После мира накладывается перемирие. Сдача даёт −2 престижа, но обязывает врага закрыть войну.', 'Peace imposes a truce. Surrendering costs −2 prestige and forces the war to end.'],
            ],
            related: ['occupation', 'truce', 'prestige', 'vassal'],
        },
        'act.explore': {
            icon: 'compass', tone: 'dip', cat: ['Экспансия', 'Expansion'],
            title: ['Исследование', 'Explore'],
            summary: ['Открывает далёкие заморские области и моря для торговли и колонизации.', 'Reveals distant overseas areas and sea zones for trade and colonization.'],
            rules: [
                ['Доступно на заморских территориях (переключите карту кнопкой глобуса «Весь мир»).', 'Available on distant territories (toggle the globe button for the world view).'],
                ['Открытые земли можно заселить колонистами и получать с них доход.', 'Explored lands can then be settled by colonists for income and missions.'],
            ],
            related: ['act.colonize', 'colonist', 'tradeNode'],
        },
        'act.colonize': {
            icon: 'town', tone: 'adm', cat: ['Экспансия', 'Expansion'],
            title: ['Колонизация', 'Colonize'],
            summary: ['Основывает ваш город в открытой заморской области.', 'Establishes your town in an explored overseas territory.'],
            rules: [
                ['Увеличивает налоговую базу, торговое влияние в дальних узлах и закрывает миссии эпох открытий.', 'Grows tax income, overseas trade reach, and discovery-era missions.'],
                ['Обычно требует административную власть и/или колониста по правилам сценария.', 'Requires Administrative Power and/or a colonist per scenario rules.'],
            ],
            related: ['colonist', 'act.explore', 'adm', 'town'],
        },
        'act.convert': {
            icon: 'cross', tone: 'faith', cat: ['Религия', 'Religion'],
            title: ['Обратить область', 'Convert Area'],
            summary: ['Меняет религию вашей области на государственную веру державы.', 'Changes the faith of your area to match your state religion.'],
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
            summary: ['В начале каждого раунда вы берёте 3 карты действий и решаете, какие оставить за дукаты.', 'At the start of each round you draw 3 action cards and choose which to keep for ducats.'],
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
                ['Перед пасом обязательно возьмите 1 событие раунда во вкладке «События».', 'You must take 1 round event in the Events tab before you can pass.'],
                ['Чем раньше вы спасуете, тем больше дукатов получите (до 5 дукатов первым).', 'Passing earlier pays more ducats (up to 5 for passing first).'],
                ['После паса вы уже не сможете выполнять действия до следующего раунда.', 'Once passed, you take no more actions until next round.'],
            ],
            related: ['event', 'ducats', 'act.end', 'act.phase'],
        },
        'act.end': {
            icon: 'arrow', tone: 'gold', cat: ['Фаза II · Действия', 'Phase II · Actions'],
            title: ['Завершить ход', 'End Turn'],
            summary: ['Передаёт очередь следующему игроку, оставляя вас в текущем раунде.', 'Passes the turn to the next player while keeping you active in the round.'],
            rules: [
                ['В свой ход вы обычно делаете 1 основное действие (или берёте событие), а затем завершаете ход.', 'On your turn take 1 main action (or an event), then end your turn.'],
                ['Малые действия (займы, восстановление резерва, назначение персонажей, разрыв связей) ход не тратят.', 'Minor actions (loans, refresh manpower, appoint characters, cut ties) do not spend your turn.'],
            ],
            related: ['act.pass', 'act.catalog', 'event'],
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
            related: ['act.end', 'act.pass', 'event'],
        },
        'act.bot': {
            icon: 'play', tone: 'muted', cat: ['Боты', 'Bots'],
            title: ['Шаг бота', 'Bot Step'],
            summary: ['Просит сервер выполнить один ход текущей державы-бота по правилам соло-режима.', 'Asks the server to execute one turn for the active bot realm.'],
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
            title: ['Заём (жетон процента)', 'Loan (Interest Token)'],
            cost: '+5 дук. / возврат −6 дук.',
            summary: ['Экстренные деньги в казну. Взять и вернуть заём — малое действие (ход не тратит).', 'Emergency treasury cash. Taking and repaying a loan are minor actions.'],
            rules: [
                ['Каждый заём сразу даёт +5 дукатов и кладёт 1 жетон процента (−1 дукат в каждую фазу дохода).', 'Each loan gives +5 ducats immediately and adds 1 interest token (−1 ducat each Income).'],
                ['Возврат стоит 6 дукатов. Предел — 5 займов; при превышении грозит банкротство (−3 стабильности, −5 престижа).', 'Repaying costs 6 ducats. Limit is 5; exceeding it risks bankruptcy (−3 stability, −5 prestige).'],
            ],
            related: ['ducats', 'stability', 'act.collect'],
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
                ['Складывается из купцов (по 1), ключевых провинций узла и лёгких кораблей на слотах охраны.', 'Sum of merchants (1 each), key node provinces, and Light Ships on guard slots.'],
                ['Чем выше мощь по сравнению с соперниками, тем выше ваша строка и больше дукатов.', 'Higher power relative to rivals places you on a richer payout row.'],
            ],
            related: ['tradeNode', 'act.trade', 'merchant'],
        },
        merchant: {
            icon: 'coin', tone: 'gold', cat: ['Торговля', 'Trade'],
            title: ['Купец', 'Merchant'],
            summary: ['Ваш представитель в торговом узле. Даёт торговую мощь и право участвовать в дележе дохода.', 'Your envoy in a trade node, granting Trade Power and access to its payouts.'],
            rules: [
                ['Стоящий купец — готов; лежащий — уже использован в этом раунде.', 'Standing merchant is ready; lying down has already been used this round.'],
            ],
            related: ['tradeNode', 'tradePower', 'act.trade'],
        },
        pirates: {
            icon: 'anchor', tone: 'unrest', cat: ['Торговля', 'Trade'],
            title: ['Пираты', 'Pirates'],
            summary: ['Участвуют в морских торговых узлах как конкурент, отбирая прибыль у держав.', 'Compete inside maritime trade nodes, siphoning profits away from realms.'],
            rules: [
                ['Отображаются красным счётчиком на морском узле в слое «Торговля».', 'Shown by a red badge on maritime nodes in the Trade layer.'],
            ],
            related: ['tradeNode', 'act.naval'],
        },
        unrest: {
            icon: 'flame', tone: 'unrest', cat: ['Опасность', 'Hazard'],
            title: ['Беспорядки', 'Unrest'],
            summary: ['Недовольство в городе. Отключает доход и может перерасти в вооружённое восстание.', 'Dissent inside a town. Blocks income and can erupt into rebellion.'],
            rules: [
                ['Появляется от событий, затяжных войн, чужой религии и низкой стабильности.', 'Caused by events, long wars, religious dissent, and low stability.'],
                ['В фазе III (мир и повстанцы) города с беспорядками рискуют стать мятежными.', 'In Phase III (Peace & Rebels), restless towns risk flipping to rebels.'],
            ],
            related: ['rebels', 'stability', 'act.convert', 'town'],
        },
        rebels: {
            icon: 'rebel', tone: 'unrest', cat: ['Опасность', 'Hazard'],
            title: ['Мятежники', 'Rebels'],
            summary: ['Враждебные повстанческие отряды или восставшие города, мешающие сбору налогов.', 'Hostile rebel units or revolted towns that block tax collection.'],
            rules: [
                ['Повстанческие города нужно вернуть осадой/боем, как и занятые врагом.', 'Rebel towns must be retaken by battle or siege just like occupied ones.'],
            ],
            related: ['unrest', 'act.fight', 'act.siege'],
        },
        occupation: {
            icon: 'flag', tone: 'claim', cat: ['Война', 'Warfare'],
            title: ['Оккупация', 'Occupation'],
            summary: ['Временный контроль над чужим городом во время войны.', 'Temporary control over an enemy town during wartime.'],
            rules: [
                ['Оккупированный город не приносит налог владельцу и нельзя его продать.', 'Occupied towns pay no tax to their owner and cannot be sold.'],
                ['Чтобы город стал вашим навсегда, закрепите его условиями мира.', 'To keep a town permanently, claim it in the peace treaty.'],
            ],
            related: ['act.siege', 'act.peace', 'tax'],
        },
        town: {
            icon: 'town', tone: 'town', cat: ['Карта', 'Map'],
            title: ['Город (малый / крупный)', 'Town (Small / Large)'],
            summary: ['Фишка вашего владения в провинции. Главный источник налогов и основа державы.', 'Your ownership token in a province — the core source of tax and realm strength.'],
            rules: [
                ['Малый город даёт 1 дукат налога, крупный — 2 дуката.', 'Small town pays 1 ducat tax; large town pays 2 ducats.'],
                ['Столица выделена золотой рамкой и даёт особую ценность при осаде и мире.', 'Your capital is highlighted with a gold frame and matters heavily in peace terms.'],
            ],
            related: ['tax', 'vassal', 'core', 'fortress'],
        },
        fortress: {
            icon: 'tower', tone: 'town', cat: ['Война', 'Warfare'],
            title: ['Крепость', 'Fortress'],
            summary: ['Укреплённый город, который труднее и дольше взять осадой.', 'A fortified town that is harder and slower to capture by siege.'],
            rules: [
                ['Артиллерия особенно полезна против крепостей.', 'Artillery is especially effective against fortresses.'],
            ],
            related: ['act.siege', 'artillery', 'town'],
        },
        blockade: {
            icon: 'anchor', tone: 'dip', cat: ['Флот', 'Naval'],
            title: ['Блокада', 'Blockade'],
            summary: ['Морское перекрытие вражеских портов, ослабляющее осаждаемые города и доход.', 'Naval cutoff of enemy ports, weakening besieged towns and income.'],
            rules: [
                ['Устанавливается кораблями в прилегающей морской зоне во время войны.', 'Imposed by ships in the adjacent sea zone during war.'],
            ],
            related: ['act.naval', 'ships', 'act.siege'],
        },
        infantry: {
            icon: 'infantry', tone: 'mil', cat: ['Войска', 'Units'],
            title: ['Пехота', 'Infantry'],
            cost: '2 дук. (наём. 4)',
            summary: ['Самый дешёвый и массовый род сухопутных войск, основа любой армии.', 'The cheapest backbone unit of every land army.'],
            rules: [
                ['Найм: 2 дуката и 1 резерв (наёмная — 4 дуката, без резерва). Содержание: 1 дукат (наёмная — 2).', 'Cost: 2 ducats + 1 manpower (mercenary 4). Upkeep: 1 (mercenary 2).'],
            ],
            related: ['cavalry', 'artillery', 'mercenary', 'act.recruit'],
        },
        cavalry: {
            icon: 'cavalry', tone: 'mil', cat: ['Войска', 'Units'],
            title: ['Кавалерия', 'Cavalry'],
            cost: '5 дук. (наём. 7)',
            summary: ['Ударная конница, наносящая больше попаданий в открытом бою, чем пехота.', 'Shock horsemen that score more hits in pitched battles than infantry.'],
            rules: [
                ['Найм: 5 дукатов и 1 резерв (наёмная — 7). Содержание: 1 дукат (наёмная — 2).', 'Cost: 5 ducats + 1 manpower (mercenary 7). Upkeep: 1 (mercenary 2).'],
            ],
            related: ['infantry', 'artillery', 'battleDice', 'act.recruit'],
        },
        artillery: {
            icon: 'artillery', tone: 'mil', cat: ['Войска', 'Units'],
            title: ['Артиллерия', 'Artillery'],
            cost: '6 дук. (наём. 8)',
            summary: ['Самый мощный род войск для осад крепостей и поздних сражений.', 'The strongest unit type for sieges and late-game battles.'],
            rules: [
                ['Найм: 6 дукатов и 1 резерв (наёмная — 8). Содержание: 1 дукат (наёмная — 2).', 'Cost: 6 ducats + 1 manpower (mercenary 8). Upkeep: 1 (mercenary 2).'],
                ['Даёт решающее преимущество при осаде и усиленные кубики в бою.', 'Provides a decisive advantage in sieges and heavy hits in battle.'],
            ],
            related: ['act.siege', 'fortress', 'battleDice', 'act.recruit'],
        },
        mercenary: {
            icon: 'swords', tone: 'claim', cat: ['Войска', 'Units'],
            title: ['Наёмники', 'Mercenaries'],
            summary: ['Отряды, которые нанимаются за чистое золото — не расходуют рекрутский резерв.', 'Units hired purely with gold, sparing your manpower reserve.'],
            rules: [
                ['Стоят на 2 дуката дороже регулярных при найме и 2 дуката в содержании (вместо 1).', 'Cost 2 more ducats to hire and 2 ducats upkeep (instead of 1).'],
            ],
            tip: ['Удобно нанимать в затяжной войне, когда резерв опустел, а казна ещё полна.', 'Ideal in long wars when manpower is empty but your treasury is full.'],
            related: ['manpower', 'act.recruit', 'ducats'],
        },
        ships: {
            icon: 'ship', tone: 'dip', cat: ['Флот', 'Naval'],
            title: ['Корабли (флот)', 'Ships (Navy)'],
            summary: ['Морские силы трёх классов: галеры, лёгкие и тяжёлые корабли.', 'Naval units in three classes: galleys, light ships, and heavy ships.'],
            rules: [
                ['Галера (2 дук.) — дешёвая охрана внутренних морей. Лёгкий (4 дук.) — охраняет торговлю в слотах узлов. Тяжёлый (10 дук.) — основа морских битв.', 'Galley (2): cheap inland defender. Light (4): guards trade slots. Heavy (10): main warship.'],
                ['Содержание любого корабля — ½ дуката за раунд.', 'Upkeep is ½ ducat per ship per round.'],
            ],
            related: ['act.naval', 'tradePower', 'blockade', 'act.recruit'],
        },
        battleDice: {
            icon: 'dice', tone: 'mil', cat: ['Война', 'Warfare'],
            title: ['Боевые кубики', 'Battle Dice'],
            summary: ['Особые кубики пехоты, кавалерии и артиллерии, определяющие потери в раунде боя.', 'Special infantry, cavalry, and artillery dice determining casualties each battle round.'],
            rules: [
                ['На гранях выпадают попадания и черепа (потери). Более тяжёлые кубики попадают чаще.', 'Faces show hits and casualties; heavier unit dice hit more reliably.'],
            ],
            related: ['act.fight', 'infantry', 'cavalry', 'artillery'],
        },
        hre: {
            icon: 'eagle', tone: 'gold', cat: ['СРИ', 'HRE'],
            title: ['Священная Римская империя (СРИ)', 'Holy Roman Empire (HRE)'],
            summary: ['Политический союз немецких и соседних земель в центре Европы во главе с Императором.', 'A confederation of Central European lands led by the Emperor.'],
            rules: [
                ['На слое карты «СРИ» (клавиша 3) видна печатная граница империи, курфюрсты и текущий Император.', 'Press 3 (HRE map layer) to see the printed border, electors, and current Emperor.'],
                ['Император защищает империю и получает престиж, авторитет и особые события.', 'The Emperor defends the empire and gains prestige, authority, and special events.'],
            ],
            related: ['imperialAuthority', 'elector', 'notHre'],
        },
        imperialAuthority: {
            icon: 'eagle', tone: 'gold', cat: ['СРИ', 'HRE'],
            title: ['Имперский авторитет', 'Imperial Authority'],
            summary: ['Сила власти Императора СРИ. Нужна для имперских реформ, событий и очков победы.', 'Strength of the HRE Emperor\'s rule. Drives imperial reforms, events, and victory points.'],
            rules: [
                ['Падает, если земли СРИ захватывают чужаки или меняют веру во время Реформации.', 'Drops when outsiders hold HRE land or areas flip faith during the Reformation.'],
            ],
            related: ['hre', 'elector', 'notHre'],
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
            title: ['Жетон «Вне СРИ»', 'Not HRE Token'],
            summary: ['Отмечает, что область внутри печатной границы вышла из состава Священной Римской империи.', 'Marks an area inside the printed border that has left the HRE.'],
            rules: [
                ['Такая область перестаёт считаться имперской, но сама печатная линия границы не меняется.', 'The area no longer counts as imperial while the printed border line stays fixed.'],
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
            related: ['act.convert', 'protestant', 'counterReformed', 'cardinal'],
        },
        protestant: {
            icon: 'cross', tone: 'faith', cat: ['Религия', 'Religion'],
            title: ['Протестантизм / Реформация', 'Protestantism / Reformation'],
            summary: ['Новое течение, распространяющееся по Европе со II эпохи и раскалывающее католический мир.', 'The new faith spreading across Europe from Age II, reshaping alliances and the HRE.'],
            rules: [
                ['Протестантские державы не участвуют в Курии, но открывают особые миссии и события.', 'Protestant realms leave the Curia but unlock distinct missions and events.'],
            ],
            related: ['stateReligion', 'counterReformed', 'act.convert', 'hre'],
        },
        counterReformed: {
            icon: 'cross', tone: 'faith', cat: ['Религия', 'Religion'],
            title: ['Контрреформация', 'Counter-Reformed'],
            summary: ['Усиленная католическая позиция для борьбы с Реформацией.', 'A militant Catholic stance resisting the Reformation.'],
            rules: [
                ['Принимается за административную власть без потерь престижа, стабильности и браков.', 'Adopted for Administrative Power without prestige, stability, or marriage losses.'],
            ],
            related: ['stateReligion', 'protestant', 'act.convert'],
        },
        cardinal: {
            icon: 'mitre', tone: 'faith', cat: ['Религия', 'Religion'],
            title: ['Кардинал и Курия', 'Cardinal & Papal Curia'],
            summary: ['Влияние в Папской курии для католических держав. Контролёр Курии получает +1 ДИП и бонусы.', 'Influence in the Papal Curia for Catholic realms. The Papal Controller gains +1 DIP and bonuses.'],
            rules: [
                ['Чем больше у вас кардиналов, тем выше шанс стать контролёром Курии.', 'More cardinals increase your chance of controlling the Curia.'],
            ],
            related: ['stateReligion', 'dip', 'prestige'],
        },
        colonist: {
            icon: 'colonist', tone: 'adm', cat: ['Экспансия', 'Expansion'],
            title: ['Колонист', 'Colonist'],
            summary: ['Ресурс для основания и развития заморских колоний.', 'Specialist used to found and expand overseas colonies.'],
            rules: [
                ['Получается по событиям, идеям и условиям сценариев эпох открытий.', 'Gained from events, ideas, and discovery-era scenarios.'],
            ],
            related: ['act.colonize', 'act.explore'],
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
            icon: 'skull', tone: 'muted', cat: ['Правитель', 'Ruler'],
            title: ['Болезнь / упадок', 'Ill Health'],
            summary: ['Угроза скорой смерти правителя или потери сил/наследия.', 'Marks failing ruler health or loss effects on a card.'],
            rules: [
                ['Когда правитель умирает, могут сработать события смены династии и выборы Императора СРИ.', 'When a ruler dies, succession events and HRE elections may trigger.'],
            ],
            related: ['disputedSuccession', 'marriage', 'elector'],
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
            title: ['Постоянное действие', 'Display Card'],
            summary: ['Карта, остающаяся открытой на столе и дающая повторяемый или длительный эффект.', 'A card kept face-up in front of you for a lasting or repeatable effect.'],
            rules: [
                ['Выкладывается на планшет и остаётся доступной во вкладке «Миссии» до исчерпания зарядов.', 'Stays available in the Missions tab until its charges are spent.'],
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
            related: ['act.pass', 'act.end'],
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
        advisor: {
            icon: 'crown', tone: 'gold', cat: ['Двор', 'Court'],
            title: ['Советник', 'Advisor'],
            summary: ['Специалист при дворе, дающий постоянный бонус за небольшое содержание каждый раунд.', 'A court specialist granting a permanent bonus for a small upkeep each round.'],
            rules: [
                ['Нанимается с карты действий в руке — малое действие (ход не тратит).', 'Appointed from an action card in hand as a minor action.'],
                ['Можно в любой момент снять во вкладке «Держава», чтобы сэкономить дукаты.', 'Can be dismissed anytime in the Realm tab to save ducats.'],
            ],
            related: ['actionCard', 'leader', 'ducats'],
        },
        leader: {
            icon: 'swords', tone: 'mil', cat: ['Двор', 'Court'],
            title: ['Полководец', 'Leader (General)'],
            summary: ['Командующий вашей армией, добавляющий бонусные кубики или силу в сражениях.', 'Commander of your army who adds bonus dice or strength in battle.'],
            rules: [
                ['Назначается с карты действий в руке за указанную военную власть (малое действие).', 'Appointed from an action card in hand for its listed Military Power (minor action).'],
            ],
            related: ['act.fight', 'advisor', 'actionCard'],
        },
        botPower: {
            icon: 'bot', tone: 'muted', cat: ['Боты', 'Bots'],
            title: ['Сила бота', 'Bot Power'],
            summary: ['Особый счётчик усиления державы-бота в соло-игре и партиях с ИИ.', 'Special scaling counter for AI-controlled realms.'],
            rules: [
                ['Накапливается при раннем пасе бота и за крупное число городов, усиливая его действия.', 'Earned when a bot passes early or holds many towns, boosting its actions.'],
            ],
            related: ['act.bot', 'act.autobot'],
        },
    },

    /** Glossary phrase stems/forms for auto-underlining in prose (lowercased). */
    termPhrases: {
        ru: [
            ['династический брак', 'marriage'], ['династического брака', 'marriage'], ['династическому браку', 'marriage'],
            ['династическим браком', 'marriage'], ['династическом браке', 'marriage'], ['династические браки', 'marriage'],
            ['династических браков', 'marriage'], ['династических брака', 'marriage'], ['династическими браками', 'marriage'],
            ['брак', 'marriage'], ['брака', 'marriage'], ['браку', 'marriage'], ['браком', 'marriage'], ['браке', 'marriage'],
            ['браки', 'marriage'], ['браков', 'marriage'], ['бракам', 'marriage'], ['браками', 'marriage'], ['браках', 'marriage'],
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
            ['протестантизм', 'protestant'], ['протестантизма', 'protestant'], ['протестантизму', 'protestant'], ['реформация', 'protestant'], ['реформации', 'protestant'],
            ['колонист', 'colonist'], ['колониста', 'colonist'], ['колонисты', 'colonist'], ['колонистов', 'colonist'],
            ['колонизация', 'act.colonize'], ['колонизации', 'act.colonize'], ['колонизацию', 'act.colonize'],
            ['блокада', 'blockade'], ['блокады', 'blockade'], ['блокаду', 'blockade'], ['блокаде', 'blockade'], ['блокадой', 'blockade'],
            ['пираты', 'pirates'], ['пиратов', 'pirates'], ['пиратам', 'pirates'], ['пиратами', 'pirates'],
            ['купец', 'merchant'], ['купца', 'merchant'], ['купцу', 'merchant'], ['купцы', 'merchant'], ['купцов', 'merchant'], ['купцами', 'merchant'],
            ['заём', 'loan'], ['займа', 'loan'], ['займу', 'loan'], ['займом', 'loan'], ['займе', 'loan'],
            ['займы', 'loan'], ['займов', 'loan'], ['займам', 'loan'], ['займами', 'loan'],
            ['банкротство', 'loan'], ['банкротства', 'loan'], ['банкротстве', 'loan'],
            ['осада', 'act.siege'], ['осады', 'act.siege'], ['осаду', 'act.siege'], ['осаде', 'act.siege'], ['осадой', 'act.siege'],
            ['оккупация', 'occupation'], ['оккупации', 'occupation'], ['оккупацию', 'occupation'],
            ['крепость', 'fortress'], ['крепости', 'fortress'], ['крепостей', 'fortress'], ['крепостью', 'fortress'],
            ['артиллерия', 'artillery'], ['артиллерии', 'artillery'], ['артиллерию', 'artillery'], ['артиллерией', 'artillery'],
            ['кавалерия', 'cavalry'], ['кавалерии', 'cavalry'], ['кавалерию', 'cavalry'], ['кавалерией', 'cavalry'],
            ['пехота', 'infantry'], ['пехоты', 'infantry'], ['пехоту', 'infantry'], ['пехотой', 'infantry'],
            ['наёмники', 'mercenary'], ['наёмников', 'mercenary'], ['наёмникам', 'mercenary'], ['наёмниками', 'mercenary'],
            ['резерв', 'manpower'], ['резерва', 'manpower'], ['резерву', 'manpower'], ['резерве', 'manpower'],
            ['революция', 'revolution'], ['революции', 'revolution'], ['революцию', 'revolution'],
            ['советник', 'advisor'], ['советника', 'advisor'], ['советники', 'advisor'], ['советников', 'advisor'],
            ['полководец', 'leader'], ['полководца', 'leader'], ['полководцы', 'leader'], ['полководцев', 'leader'],
            ['дукат', 'ducats'], ['дуката', 'ducats'], ['дукатов', 'ducats'], ['дукаты', 'ducats'], ['дукатами', 'ducats'], ['дукатах', 'ducats'],
            ['налог', 'tax'], ['налога', 'tax'], ['налоги', 'tax'], ['налогов', 'tax'], ['налогом', 'tax'],
            ['торговля', 'act.trade'], ['торговли', 'act.trade'], ['торговлю', 'act.trade'], ['торговле', 'act.trade'],
        ],
        en: [
            ['royal marriage', 'marriage'], ['royal marriages', 'marriage'],
            ['disputed succession', 'disputedSuccession'],
            ['state religion', 'stateReligion'],
            ['imperial authority', 'imperialAuthority'],
            ['trade node', 'tradeNode'], ['trade nodes', 'tradeNode'],
            ['trade power', 'tradePower'],
            ['monarch power', 'monarchPower'],
            ['administrative power', 'adm'], ['diplomatic power', 'dip'], ['military power', 'mil'],
            ['holy roman empire', 'hre'], ['hre', 'hre'], ['not hre', 'notHre'],
            ['counter-reformed', 'counterReformed'], ['counter-reformation', 'counterReformed'],
            ['base tax', 'tax'], ['tax', 'tax'],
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
            ['siege', 'act.siege'], ['occupation', 'occupation'],
            ['fortress', 'fortress'], ['fortresses', 'fortress'],
            ['artillery', 'artillery'], ['cavalry', 'cavalry'], ['infantry', 'infantry'],
            ['mercenary', 'mercenary'], ['mercenaries', 'mercenary'],
            ['manpower', 'manpower'], ['revolution', 'revolution'],
            ['advisor', 'advisor'], ['advisors', 'advisor'], ['leader', 'leader'],
            ['ducat', 'ducats'], ['ducats', 'ducats'],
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
        ['Уэльс', 'area', 'WALES & WEST COUNTRY'],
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
        ['Пруссия', 'realm', 'prussia'],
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
            trade: 'act.trade', pass: 'act.pass', end: 'act.end', phase: 'act.phase',
            catalog: 'act.catalog', bot: 'act.bot', autobot: 'act.autobot',
            influence: 'act.influence', fabricate: 'act.fabricate', core: 'act.core',
            convert: 'act.convert', explore: 'act.explore', colonize: 'act.colonize',
            openDiplo: 'act.diplo', diplo: 'act.diplo', declareWar: 'act.declareWar',
            tradeLayer: 'tradeNode', openArea: 'town', openEvents: 'act.trade',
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

    _pickMapCandidate(list, prevWord, nextWord, phrase) {
        if (!list || !list.length) return null;
        if (list.length === 1) return list[0];
        const ctx = `${prevWord || ''} ${nextWord || ''}`.toLowerCase();
        const prefer = kind => list.find(x => x.kind === kind);
        if (/(узел|узл|торгов|node)/.test(ctx)) return prefer('tradeNode') || list[0];
        if (/(област|регион|area|region)/.test(ctx)) return prefer('area') || list[0];
        if (/(город|провинци|порт|столиц|town|city|port|province)/.test(ctx)) return prefer('city') || list[0];
        if (/(мор[еяю]|залив|пролив|океан|зон[аеуы]|sea|gulf|bay|ocean|channel|strait)/.test(ctx)) return prefer('sea') || list[0];
        if (phrase && /(мор[еяюм]|залив|пролив|океан|ла-манш|sea|gulf|bay|ocean|channel|strait)/.test(phrase)) return prefer('sea') || list[0];
        return list[0];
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
                        const hit = this._pickMapCandidate(mapList, prev, next, phrase);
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
