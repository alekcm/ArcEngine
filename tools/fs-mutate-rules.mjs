// ============================================================================
//  fs-mutate-rules.mjs — мутационная таблица проверок правил
// ----------------------------------------------------------------------------
//  node tools/fs-mutate-rules.mjs              все мутации
//  node tools/fs-mutate-rules.mjs mat-         только проверки, в имени которых есть слово
//  node tools/fs-mutate-rules.mjs --list       напечатать таблицу, ничего не менять
//
//  tools/fs-mutate.mjs ломает строки движка и смотрит на карты
//  (tools/fs-card-check.mjs). Здесь то же самое для сверки с правилами
//  (tools/fs-audit.mjs): каждая строка таблицы выключает ОДНО правило, после
//  чего прогоняется одна проверка аудита — и она обязана покраснеть.
//
//  Зачем это отдельным файлом: «проверка проходит» само по себе ничего не
//  доказывает — правило может быть выключено, а проверка остаться зелёной
//  (она тогда держится посторонним отказом или совпадением). Мутация,
//  которая выжила, — это проверка без доказательства, и она попадает в отчёт.
//
//  Правило таблицы: ломать смысл, а не форматирование. `MATERIEL_MAX: 99` —
//  мутация, `MATERIEL_MAX: 14 ` (пробел) — нет: вторую не заметит ни одно
//  правило, и она только увеличит счёт.
// ============================================================================
import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';
import { execFileSync } from 'node:child_process';

const ROOT = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '..');

/**
 * `old` обязан встречаться в `file` ровно один раз: иначе мутация меняет не ту
 * строку, и «поймано» ничего не значит. `check` — фильтр аудита (подстрока
 * имени или текста проверки).
 */
const TABLE = [
    // The markdown audit must catch wrong directions even when the event's
    // name, type and text still match the approved transcription.
    {
        check: 'cards-md-3', file: 'js/fs/FSData.js',
        old: '   "name": "Багровая стража",\n   "type": "tactic",\n   "storm": [\n    "W",\n    "E"',
        new: '   "name": "Багровая стража",\n   "type": "tactic",\n   "storm": [\n    "N",\n    "S"',
        why: 'значок события сверяется со строкой и легендой 06',
    },
    {
        check: 'cards-md-3', file: 'js/fs/FSData.js',
        old: '   "name": "Теософия",\n   "type": "tactic",\n   "storm": [\n    "any"',
        new: '   "name": "Теософия",\n   "type": "tactic",\n   "storm": [\n    "N",\n    "S"',
        why: 'особая иконка Теософии не подменяется осевой парой',
    },
    // --- frozen roads of a movement step and «Крестный ход» -----------------
    {
        check: 'orders-sisters-1b', file: 'js/fs/effects/ask/FSOrderAsks.js',
        old: "            march.setUncontrolled(step.n || 0);\n            // The card may be played after the roads of the step were frozen:\n            // the legal paths of a simultaneous movement are drawn anew.\n            R.refreshAdvanceRoutes(state, seat);",
        new: "            march.setUncontrolled(step.n || 0);",
        why: 'карта, сыгранная после заморозки дорог, перечерчивает дороги шага',
    },
    {
        check: 'orders-sisters-1b', file: 'js/fs/rules/AdvanceRules.js',
        old: '        if (passages.length > march.uncontrolledLeft) {',
        new: '        if (passages.length > 99) {',
        why: 'замороженные дороги не отменяют предел в два отряда',
    },
    {
        check: 'step-2b', file: 'js/fs/rules/AdvanceRules.js',
        old: "        if (now.ok && march.route) return { ok: false, error: 'Этому отряду некуда идти: в начале движения у него не было дороги.' };",
        new: '        if (false) return { ok: false };',
        why: 'отряд без дороги в начале шага не получает её от доски момента',
    },
    // --- «Орочьи корабли»: two units, one void, once per path ---------------
    {
        check: 'orders-orks-1', file: 'js/fs/rules/AdvanceRules.js',
        old: '        if (voidPasses.length > move.passVoidLeft) {',
        new: '        if (voidPasses.length > 99) {',
        why: 'через пустоту проходят не больше двух отрядов приказа',
    },
    {
        check: 'orders-orks-1', file: 'js/fs/effects/ask/FSOrderAsks.js',
        old: "            move.setPassVoid(step.n || 0);\n            R.refreshAdvanceRoutes(state, seat);",
        new: "            move.setPassVoid(step.n || 0);",
        why: 'карта, сыгранная после заморозки дорог, перечерчивает дороги шага',
    },
    {
        check: 'orders-orks-1', file: 'js/fs/rules/AdvanceRules.js',
        old: '            if (m.usedVoid) OrderMove.of(order).returnPassVoid();',
        new: '            /* mutation: the passage is not returned */',
        why: 'отмена хода возвращает проход через пустоту',
    },
    {
        check: 'orders-orks-2', file: 'js/fs/core/FSBoard.js',
        old: '                    if (!pass || !area || area.world || voids >= 1',
        new: '                    if (!pass || !area || area.world || voids >= pass',
        why: 'путь идёт через одну пустоту, а не через столько, сколько отрядов',
    },
    {
        check: 'orders-orks-2', file: 'js/fs/core/FSBoard.js',
        old: '                        || (voidOnly && !voidOnly.includes(key))',
        new: '                        || false',
        why: 'после первого прохода дороги считаются только через ту же пустоту',
    },
    {
        check: 'orders-orks-2', file: 'js/fs/rules/AdvanceRules.js',
        old: "        if (voidPasses.length && !(voidAreas && voidAreas.length)) {",
        new: "        if (false) {",
        why: 'разные пустоты в одном приказе — отказ',
    },
    // --- ordered end-of-damage promises, including older saves -------------
    {
        check: 'combat-0f', file: 'js/fs/effects/ask/FSStrikeAsks.js',
        old: 'setDeferred({ seat, steps: step.steps || [], eachStep: step.eachStep });',
        new: 'setDeferred({ seat, steps: step.steps || [], eachStep: !!step.eachStep });',
        why: 'старый ещё не зарегистрированный шаг Роя сохраняет отсутствие признака',
    },
    {
        check: 'combat-0f', file: 'js/fs/core/FSCombatPlans.js',
        old: '        const one = this.deferredEntries().find(x => !x.done && this.inRound(x));',
        new: '        const one = this.deferredEntries().find(x => !x.done);',
        why: 'обещание будущего раунда не выполняется раньше времени',
    },
    {
        check: 'combat-0f', file: 'js/fs/rules/CombatRules.js',
        old: '            if (needsTarget && !targets.length && !hasToken) continue;',
        new: '            if (needsTarget && !targets.length && !hasToken) return false;',
        why: 'недоступная цель не заглушает следующие обещания',
    },
    // --- damage-start event plans and saved Space Marine plans --------------
    {
        check: 'space-marine-damage-start', file: 'js/fs/FSEffects.js',
        old: "bonusPerAsset: 'forge', bonusPerAssetN: Number(m[3]), who: 'me' }",
        new: "who: 'me' }",
        why: 'новый план «Адептус Механикус» добавляет жетоны за кузницы',
    },
    {
        check: 'space-marine-damage-start', file: 'js/fs/FSEffects.js',
        old: '        if (step.bonusPerAsset) n += (step.bonusPerAssetN || 1) * R.player(state, seat).assetCount(step.bonusPerAsset);',
        new: '        /* mutation: ignore forge assets */',
        why: 'бонус кузниц доходит до реального количества жетонов',
    },
    {
        check: 'space-marine-damage-start', file: 'js/fs/FSEffects.js',
        old: "                    ? Object.assign({}, one, { bonusPerAsset: 'forge', bonusPerAssetN: 1 }) : one);",
        new: '                    ? one : one);',
        why: 'старое сохранение с неполным шагом получает тот же бонус',
    },
    {
        check: 'space-marine-damage-start', file: 'js/fs/rules/OperationsRules.js',
        old: "            && (trigger === 'damage-start' ? s.trigger === trigger || startDamage(s)",
        new: "            && (trigger === 'damage-start' ? s.trigger === trigger",
        why: 'старый триггер начала урона по-прежнему предлагается',
    },
    {
        check: 'space-marine-damage-start', file: 'js/fs/rules/CombatRules.js',
        old: "                    if (this.engine.maybeScheme(state, owner, 'damage-start', { kind: 'combat', ctx: { side } })) {",
        new: '                    if (false) {',
        why: 'начало урона открывает окно планов до распределения',
    },
    {
        check: 'space-marine-damage-repeat', file: 'js/fs/rules/CombatRules.js',
        old: "            CombatHooks.of(c).forget('damageHook', 'damageStartHook', 'criticalHook').forgetEnd();",
        new: "            CombatHooks.of(c).forget('damageHook', 'criticalHook').forgetEnd();",
        why: 'отклонённый план предлагают в повторном шаге повреждений',
    },
    // --- starting forces and the Mechanicus home system ---------------------
    {
        check: 'sheet-1',
        file: 'js/fs/FSData.js',
        old: '     "id": "скитарии",\n     "name": "Скитарии",\n     "kl": 0,\n     "cost": 2,\n     "forge": false,\n     "combat": 2,',
        new: '     "id": "скитарии",\n     "name": "Скитарии",\n     "kl": 0,\n     "cost": 2,\n     "forge": false,\n     "combat": 3,',
        why: 'значение боя Скитариев сверяется с планшетом',
    },
    {
        check: 'mech-setup-1',
        file: 'js/fs/FSData.js',
        old: '   "start": {\n    "factory": 2,\n    "city": 0,\n    "bastion": 0,\n    "forge": 1,',
        new: '   "start": {\n    "factory": 1,\n    "city": 0,\n    "bastion": 0,\n    "forge": 1,',
        why: 'партия начинается с двумя фабриками, а не одной',
    },
    {
        check: 'mech-system-18',
        file: 'js/fs/FSData.js',
        old: '"name": "Sulymaan",\n      "materiel": 0,\n      "capacity": 4,',
        new: '"name": "Sulymaan",\n      "materiel": 0,\n      "capacity": 3,',
        why: 'оборотная сторона домашнего тайла сверена по вместимости мира',
    },
    {
        check: 'mech-system-18',
        file: 'js/fs/FSData.js',
        old: '"name": "Runux 2",\n      "materiel": 0,\n      "capacity": 4,\n      "assets": [\n       "prosperity"\n      ],\n      "objective": true',
        new: '"name": "Runux 2",\n      "materiel": 0,\n      "capacity": 4,\n      "assets": [\n       "prosperity"\n      ],\n      "objective": false',
        why: 'на 18B оба нижних мира имеют места для жетонов целей',
    },
    {
        check: 'mech-system-18',
        file: 'js/fs/rules/SetupRules.js',
        old: '                    objective: !!a.world.objective,',
        new: '                    objective: true,',
        why: 'при сборке карты бирки нельзя добавлять ко всем мирам',
    },
    // --- спорная область и источники отступления ----------------------------
    {
        check: 'adv-capture-1',
        file: 'js/fs/core/FSBoard.js',
        old: '        for (const s of this.structuresAt(systemId, pos)) seats.add(s.seat);',
        new: '        /*мутация: вражеская постройка не создаёт спорную область*/',
        why: 'фабрика без отрядов защищающегося становится спорной до захвата',
    },
    {
        check: 'adv-capture-routed',
        file: 'js/fs/rules/CombatRules.js',
        old: '            if (routed) {\n                // The loser still retreats routed units',
        new: '            if (false) {\n                // The loser still retreats routed units',
        why: 'мгновенная победа не пропускает отступление деморализованного защитника',
    },
    {
        check: 'ret-origins-destroyed',
        file: 'js/fs/core/FSMarchTrail.js',
        old: '                if (!participants.includes(m.piece) || this.lastOf(seat, m.piece) !== m) continue;',
        new: '                if (this.lastOf(seat, m.piece) !== m) continue;',
        why: 'источник уничтоженного до боя отряда не ограничивает бой',
    },
    {
        check: 'ret-origins-route',
        file: 'js/fs/core/FSMarchTrail.js',
        old: '                if (!participants.includes(m.piece) || this.lastOf(seat, m.piece) !== m) continue;',
        new: '                if (!participants.includes(m.piece)) continue;',
        why: 'повторный вход одного отряда учитывает только последний источник',
    },
    {
        check: 'ret-origins-undo-legacy',
        file: 'js/fs/rules/AdvanceRules.js',
        old: '            MarchTrail.of(state).unrecord(seat, from, to, m.id);',
        new: '            /*мутация: отменённый марш оставляет ложный источник*/',
        why: 'отмена марша удаляет только соответствующую запись пути',
    },
    // --- материя: предел, накопление, старт, цена, тайник -------------------
    {
        check: 'mat-1',
        file: 'js/fs/core/FSRulesConfig.js',
        old: 'MATERIEL_MAX: 14,',
        new: 'MATERIEL_MAX: 99,',
        why: '«The maximum amount of materiel that a player can have at any time is 14»',
    },
    {
        check: 'mat-2',
        file: 'js/fs/core/FSPlayers.js',
        old: 'this.data.materiel = Math.min(FS_RULES_CONFIG.MATERIEL_MAX, this.materiel + Math.max(0, Number(n) || 0));',
        new: 'this.data.materiel = Math.max(0, Number(n) || 0);',
        why: '«Unspent materiel persists from round to round» — доход не заменяет диск',
    },
    {
        check: 'mat-3',
        file: 'js/fs/rules/SetupRules.js',
        old: '                materiel: 6,',
        new: '                materiel: 2,',
        why: '«Each player begins the game with the amount of materiel in the Initial Forces box»',
    },
    {
        check: 'mat-4',
        file: 'js/fs/rules/DeployRules.js',
        old: '        this.engine.player(state, seat).payMateriel(total);',
        new: '        /*мутация: покупки приказа не оплачены*/',
        why: '«he decreases his materiel dial by an amount equal to the materiel cost»',
    },
    {
        check: 'mat-5',
        file: 'js/fs/rules/DeployRules.js',
        old: 'if (o.cache) cost = Math.max(0, cost - FS_RULES_CONFIG.CACHE_VALUE);',
        new: 'if (o.cache) cost = Math.max(0, cost);',
        why: '«A player can spend one cache token … to reduce its materiel cost by 2»',
    },
    // --- сброс карты, конвертация, потеря кубика ---------------------------
    {
        check: 'discard-1',
        file: 'js/fs/FSCards.js',
        old: '    discard(name) {\n        if (this.take(name) === null) return false;\n        this.deck.add(name);',
        new: '    discard(name) {\n        if (this.take(name) === null) return false;',
        why: '«…immediately shuffled back into the player’s deck» — сброс возвращает карту в колоду',
    },
    {
        check: 'convert-1',
        file: 'js/fs/effects/FSDiceSteps.js',
        old: '            if (liveIndex(s2, i)) turn.put(s2, i, step.to);',
        new: "            if (liveIndex(s2, i)) turn.put(s2, i, step.to === 'morale' ? 'att' : step.to);",
        why: 'Convert: кубик встаёт новой гранью, а не прежней',
    },
    {
        check: 'gainlose-1',
        file: 'js/fs/effects/ask/FSDiceAsks.js',
        old: '            const gone = options.slice(0, n);',
        new: '            const gone = options.slice(0, 1);',
        why: '«he loses as many … as he is able to» — теряется столько, сколько просили',
    },
    {
        check: 'gainlose-1',
        file: 'js/fs/core/FSPlayers.js',
        old: 'const take = Math.max(0, Math.min(n, have));',
        new: 'const take = Math.max(0, n);',
        why: '«If he does not have any of the required … tokens, he loses nothing» — не в минус',
    },
    // --- очередь боя -------------------------------------------------------
    {
        check: 'combat-reveal-1',
        file: 'js/fs/rules/CombatRules.js',
        old: '                // A card with no applicable ability still counts as revealed:\n                // continue to the other card or to damage without another action.\n                continue;',
        new: '                return turn.step;',
        why: 'вскрытие карты без доступной способности снова оставляет бой без следующего шага',
    },
    {
        check: 'simul-1',
        file: 'js/fs/rules/CombatRules.js',
        old: "        turn.setStep(side === 'attacker' ? 'reinforce-defender' : 'choose-attacker');",
        new: "        turn.setStep(side === 'attacker' ? 'choose-attacker' : 'reinforce-defender');",
        why: '«the attacker resolves his abilities first followed by the defender»',
    },
    // --- области, уничтожение, выбывание -----------------------------------
    {
        check: 'areas-1',
        file: 'js/fs/rules/SetupRules.js',
        old: '            areas: tile.areas.map(a => ({',
        new: '            areas: tile.areas.slice(0, 3).map(a => ({',
        why: '«Each system is divided into four areas» — тайл даёт четыре области, не три',
    },
    {
        check: 'areas-2',
        file: 'js/fs/core/FSBoard.js',
        old: "        if (this.warSeatsAt(systemId, pos).size > 1) return 'contested';",
        new: '        if (false) return \'contested\';',
        why: '«Contested: … units or structures belonging to two factions»',
    },
    {
        check: 'areas-2',
        file: 'js/fs/core/FSBoard.js',
        old: "        return theirs ? 'enemy' : 'uncontrolled';",
        new: "        return 'uncontrolled';",
        why: '«Enemy: … at least one of an opponent’s units or structures»',
    },
    {
        check: 'destroy-1',
        file: 'js/fs/rules/SetupRules.js',
        old: '        if (!unit.reinforcementCombat) p.supply.units[unit.unit] = (p.supply.units[unit.unit] || 0) + 1;',
        new: '        /*мутация: уничтоженный отряд не вернулся в запас*/',
        why: '«…placed back in its owner’s play area»',
    },
    {
        check: 'destroy-2',
        file: 'js/fs/rules/SetupRules.js',
        old: '    destroyStructure(state, s) {\n        const i = state.structures.indexOf(s);\n        if (i >= 0) state.structures.splice(i, 1);',
        new: '    destroyStructure(state, s) {\n        const i = state.structures.indexOf(s);\n        if (i >= 0) { /*мутация: постройка осталась на доске*/ }',
        why: '«Destroyed structures are returned to the supply of unused components»',
    },
    {
        check: 'elim-1',
        file: 'js/fs/rules/RefreshRules.js',
        old: 'const has = this.engine.friendlyWorlds(state, p.seat) > 0;',
        new: "const has = state.systems.some(sys => sys.areas.some(a => this.engine.control(state, p.seat, sys.id, a.pos) === 'friendly'));",
        why: '«A player is eliminated … if he does not have any friendly worlds» — мир, не область',
    },
    {
        check: 'active-2',
        file: 'js/fs/rules/AdvanceRules.js',
        old: "        if (march.hasMoved(unit.id)) return { ok: false, error: 'Этот отряд уже сдвинулся в этом приказе.' };",
        new: "        if (march.hasMoved(unit.id)) return { ok: false, error: 'Этот отряд уже сдвинулся в этом приказе.' };\n        if (target.system !== OrderContext.of(order).system && def0 && def0.type === 'ground') return { ok: true };",
        why: '«The destination must be in the active system» — марш мимо активной системы',
    },
    {
        check: 'dom-4',
        file: 'js/fs/rules/DominateRules.js',
        old: '        if (OrderContext.of(state.order).nested) {',
        new: '        if (false) {',
        why: '«Доминирование (сбор активов из 1 мира …)» — ограниченный приказ собирает один мир',
    },
    {
        check: 'event-4',
        file: 'js/fs/rules/RefreshRules.js',
        old: '        p.decks.event = this.engine.shuffle(state, cards);',
        new: '        p.decks.event = this.engine.shuffle(state, cards.concat([...inPlay]));',
        why: '«Scheme event cards remain in play.» — план не уходит в колоду',
    },
    {
        check: 'event-4',
        file: 'js/fs/rules/RefreshRules.js',
        old: '        const cards = [...new Set(p.decks.event.concat(p.eventDiscard || []))]',
        new: '        const cards = [...new Set(p.decks.event)]',
        why: '«Tactic event cards … are then shuffled back into the player’s event deck»',
    },
    {
        check: 'sheet-2',
        file: 'js/fs/FSData.js',
        old: '    "factory": 1,\n    "city": 0,\n    "bastion": 1,\n    "forge": 0,\n    "cache": 0,\n    "reinforcement": 1,\n    "prosperity": 0,\n    "choice": 0\n   },\n   "ability": {\n    "name": "Тёмный Портал",',
        new: '    "factory": 1,\n    "city": 0,\n    "bastion": 0,\n    "forge": 0,\n    "cache": 0,\n    "reinforcement": 1,\n    "prosperity": 0,\n    "choice": 0\n   },\n   "ability": {\n    "name": "Тёмный Портал",',
        why: '«Всего на старте: … 1 фабрика, 1 бастион» у некронов',
    },
    {
        check: 'sheet-2',
        file: 'js/fs/FSData.js',
        old: '    "reinforcement": 0,\n    "prosperity": 0,\n    "choice": 0\n   },\n   "ability": {\n    "name": "Массовое Производство",',
        new: '    "reinforcement": 1,\n    "prosperity": 0,\n    "choice": 0\n   },\n   "ability": {\n    "name": "Массовое Производство",',
        why: '«Прочее на старте: 1 фабрика» у гвардии — жетона подкрепления нет',
    },
    {
        check: 'abil-3',
        file: 'js/fs/FSEffects.js',
        old: "                    case 'friendlyWorldWithStructureActive':\n                        ok = world && sys.id === active && mine\n                            && R.hasStructure(state, sys.id, area.pos);",
        new: "                    case 'friendlyWorldWithStructureActive':\n                        ok = world && sys.id === active;",
        why: '«в любом дружественном мире активной системы, который содержит постройку»',
    },
    {
        check: 'sheet-1',
        file: 'js/fs/FSData.js',
        old: '     "name": "Гвардейцы",\n     "kl": 0,\n     "cost": 2,\n     "forge": false,\n     "combat": 1,\n     "health": 1,\n     "morale": 2,',
        new: '     "name": "Гвардейцы",\n     "kl": 0,\n     "cost": 2,\n     "forge": false,\n     "combat": 2,\n     "health": 1,\n     "morale": 2,',
        why: 'планшет Имперской гвардии: у Гвардейцев бой 1',
    },
    {
        check: 'sheet-1',
        file: 'js/fs/FSData.js',
        old: '     "id": "корабли-гробницы",\n     "name": "Корабли-гробницы",\n     "kl": 2,\n     "cost": 5,\n     "forge": true,\n     "combat": 3,\n     "health": 6,\n     "morale": 4,\n     "type": "ship",\n     "start": 0,\n     "max": 2',
        new: '     "id": "корабли-гробницы",\n     "name": "Корабли-гробницы",\n     "kl": 2,\n     "cost": 5,\n     "forge": true,\n     "combat": 3,\n     "health": 6,\n     "morale": 4,\n     "type": "ship",\n     "start": 0,\n     "max": 3',
        why: 'планшет некронов: кораблей-гробниц не больше двух',
    },
    {
        check: 'upg-1',
        file: 'js/fs/rules/StrategizeRules.js',
        old: "        if (!order) return { ok: false, error: 'Сейчас нельзя покупать улучшения.' };",
        new: "        if (false) return { ok: false, error: 'Сейчас нельзя покупать улучшения.' };",
        why: '«A player can purchase upgrade cards when he resolves a Strategize Order.»',
    },
    {
        check: 'city-1',
        file: 'js/fs/core/FSPlayers.js',
        old: '        return this.cities() + bonus;',
        new: '        return bonus;',
        why: '«Each city that a player has on the game board increases his command level by one»',
    },
    {
        check: 'city-1',
        file: 'js/fs/core/FSPlayers.js',
        old: '        const used = (this.state.structures || []).filter(s => s.seat === this.seat).length;',
        new: '        const used = 0;',
        why: '«structure control markers» — жетон контроля тратится на постройку',
    },
    {
        check: 'ord-upg-1',
        file: 'js/fs/rules/StrategizeRules.js',
        old: "            const card = FS_CATALOG.card('orders', p.faction, cmd.card);\n            if (!card) return { ok: false, error: 'Нет такой карты.' };\n            if (card.kl > this.engine.commandLevel(state, seat)) return { ok: false, error: 'Не хватает уровня командования.' };",
        new: "            const card = FS_CATALOG.card('orders', p.faction, cmd.card);\n            if (!card) return { ok: false, error: 'Нет такой карты.' };\n            if (false) return { ok: false, error: 'Не хватает уровня командования.' };",
        why: '«for which he meets the command level requirement»',
    },
    {
        check: 'ord-upg-1',
        file: 'js/fs/rules/RefreshRules.js',
        old: '            for (const u of p.upgrades) u.used = false;',
        new: '            for (const u of p.upgrades) u.used = true;',
        why: '«Order upgrade cards are permanent» — карта не гаснет навсегда',
    },
    {
        check: 'ord-upg-2',
        file: 'js/fs/rules/OperationsRules.js',
        old: '            } else if (!OrderContext.of(state.order).isKind(kind)) {',
        new: '            } else if (false) {',
        why: '«an upgrade card that matches the order he is resolving»',
    },
    {
        check: 'ord-upg-2',
        file: 'js/fs/rules/OperationsRules.js',
        old: '        const up = p.upgrades.find(u => u.name === cmd.card && !u.used);',
        new: '        const up = p.upgrades.find(u => u.name === cmd.card);',
        why: 'улучшение разыгрывается один раз в раунд',
    },
    {
        check: 'first-1',
        file: 'js/fs/core/FSGamePhase.js',
        old: '        this.state.firstPlayer = GamePhase.next(this.firstPlayer, this.count);',
        new: '        this.state.firstPlayer = this.firstPlayer;',
        why: '«the first player passes the first player token to the player to his left»',
    },
    {
        check: 'first-1',
        file: 'js/fs/core/FSGamePhase.js',
        old: '        if (!player || !player.eliminated) return first;',
        new: '        if (true) return first;',
        why: 'первый выбыл — открывает следующий живой',
    },
    {
        check: 'morale-1',
        file: 'js/fs/rules/CombatRules.js',
        old: '            attackerWins = attMorale > defMorale;',
        new: '            attackerWins = attMorale >= defMorale;',
        why: '«If players are tied for morale during a combat, the defender wins the tie.»',
    },
    {
        check: 'morale-1',
        file: 'js/fs/rules/CombatRules.js',
        old: "    moraleFromPieces(state, systemId, pos, seat) {\n        let units = 0;\n        for (const u of this.engine.unitsAt(state, systemId, pos)) {\n            if (u.seat !== seat || u.routed) continue;",
        new: "    moraleFromPieces(state, systemId, pos, seat) {\n        let units = 0;\n        for (const u of this.engine.unitsAt(state, systemId, pos)) {\n            if (u.seat !== seat) continue;",
        why: '«Routed units do not contribute their morale to a player’s total morale.»',
    },
    {
        check: 'contested-1',
        file: 'js/fs/core/FSBoard.js',
        old: '                if (this.warSeatsAt(sys.id, area.pos).size > 1) out.push({ system: sys.id, pos: area.pos });',
        new: '                if (this.warSeatsAt(sys.id, area.pos).size > 0) out.push({ system: sys.id, pos: area.pos });',
        why: '«an area that contains units or structures belonging to two different factions»',
    },
    {
        check: 'orden-1',
        file: 'js/fs/core/FSBoard.js',
        old: '        return tokens.length ? tokens[tokens.length - 1] : null;',
        new: '        return tokens.length ? tokens[0] : null;',
        why: '«their own order tokens that are on the top of a stack» — верх стопки',
    },
    {
        check: 'storm-adj-1',
        file: 'js/fs/rules/AdvanceRules.js',
        old: "        if (from !== target.system && this.engine.stormOn(state, from, target.system)\n            && !OrderMove.of(order).crossesStorm(def)) {\n            return { ok: false, error: 'Варп-шторм преграждает путь.' };\n        }",
        new: "        if (false) {\n            return { ok: false, error: 'Варп-шторм преграждает путь.' };\n        }",
        why: '«Units cannot move through Warp Storms»',
    },
    {
        check: 'adjacency-2',
        file: 'js/fs/core/FSGeometry.js',
        old: "    static SAME_TILE = [['TL', 'TR'], ['BL', 'BR'], ['TL', 'BL'], ['TR', 'BR']];",
        new: "    static SAME_TILE = [['TL', 'TR'], ['BL', 'BR'], ['TL', 'BL'], ['TR', 'BR'], ['TL', 'BR']];",
        why: '«Areas … connected by … the corner of a border are not adjacent»',
    },
    {
        check: 'objs-1',
        file: 'js/fs/rules/CoreRules.js',
        old: "            if (this.control(state, seat, objective.system, objective.area) === 'friendly') return state.players[seat];",
        new: "            if (this.control(state, 0, objective.system, objective.area) === 'friendly') return state.players[seat];",
        why: '«A player can only collect objective tokens belonging to his faction»',
    },
    {
        check: 'cost-1',
        file: 'js/fs/core/FSCatalog.js',
        old: "    city: { cost: 3, combat: 0, health: 0, morale: 0, kl: 0, name: 'Город' },",
        new: "    city: { cost: 2, combat: 0, health: 0, morale: 0, kl: 0, name: 'Город' },",
        why: '«Город — 3 материи» (02-factions.md, Cost)',
    },
    {
        check: 'icons-1',
        file: 'js/fs/core/FSChance.js',
        old: "    static FACES = ['att', 'def', 'morale'];",
        new: "    static FACES = ['att', 'def', 'morale', 'wild'];",
        why: '«There are three combat icons: offence, defence, and morale»',
    },
    {
        check: 'spend-2',
        file: 'js/fs/effects/FSDiceSteps.js',
        old: '            if (liveIndex(s2, i)) { turn.take(s2, i); spent++; }',
        new: '            if (liveIndex(s2, i)) { spent++; }',
        why: '«…spend materiel, tokens, or dice» — потраченный кубик уходит со стола',
    },
    {
        check: 'voids-1',
        file: 'js/fs/core/FSBoard.js',
        old: "                if (!area.world) continue;\n                if (this.control(seat, sys.id, area.pos) !== 'friendly') continue;\n                sum += area.world.materiel || 0;",
        new: "                if (this.control(seat, sys.id, area.pos) !== 'friendly') continue;\n                sum += (area.world ? area.world.materiel || 0 : 1);",
        why: '«A void … without a world» — пустота в доход материи не входит',
    },
    {
        check: 'orderend-2',
        file: 'js/fs/rules/OperationsRules.js',
        old: '        if (cmd.toEventDeck) {',
        new: '        if (false) {',
        why: '«…may place the order token on top of his event deck instead of resolving its effect»',
    },
    {
        check: 'elim-2',
        file: 'js/fs/rules/RefreshRules.js',
        old: 'const outcome = GameOutcome.of(state).byElimination(alive.length ? alive[0].seat : null);',
        new: 'const outcome = GameOutcome.of(state).byElimination(null);',
        why: '«If only one player remains in the game, that player immediately wins»',
    },
    // --- разделы-отсылки и короткие разделы справочника ----------------------
    {
        check: 'active-1',
        file: 'js/fs/core/FSGamePhase.js',
        old: '        return this.state.turn === undefined ? null : this.state.turn;\n    }\n\n    /** Does this seat hold the turn of the phase? */',
        new: '        return this.state.turn === undefined ? null : 0;\n    }\n\n    /** Does this seat hold the turn of the phase? */',
        why: '«The active player is the player currently … resolving an order token» — ход читается как место 0',
    },
    {
        check: 'borders-1',
        file: 'js/fs/core/FSGeometry.js',
        old: '        return Math.abs(Number(a.row) - Number(b.row)) + Math.abs(Number(a.col) - Number(b.col)) === 1;',
        new: '        return Math.abs(Number(a.row) - Number(b.row)) <= 1 && Math.abs(Number(a.col) - Number(b.col)) <= 1;',
        why: '«Systems that only share the corner of a border are not adjacent» — угол стал границей',
    },
    {
        check: 'attacker-1',
        file: 'js/fs/core/FSCombatSides.js',
        old: "        return side === CombatSides.ATTACKER ? CombatSides.DEFENDER : CombatSides.ATTACKER;\n    },\n\n    /** The seat that plays a side. */",
        new: "        return CombatSides.DEFENDER;\n    },\n\n    /** The seat that plays a side. */",
        why: '«… у атакующего противник — защитник» — вторая сторона боя потеряна',
    },
    {
        check: 'defender-1',
        file: 'js/fs/core/FSCombatSides.js',
        old: '        return seat === combat.attacker ? combat.defender : combat.attacker;',
        new: '        return combat.attacker;',
        why: '«See “Combat”» — противник места назван атакующим',
    },
    {
        check: 'dice-limit-1',
        file: 'js/fs/core/FSCombatTurn.js',
        old: '        return Math.max(0, FS_RULES_CONFIG.DICE_MAX - this.live(side).length);',
        new: '        return Math.max(0, 99 - this.live(side).length);',
        why: '«…he rolls eight dice instead» — предела восьми кубиков нет',
    },
    {
        check: 'health-1',
        file: 'js/fs/core/FSCatalog.js',
        old: '        return f.units.find(u => u.id === unit.unit) || null;',
        new: '        return f.units[0] || null;',
        why: '«See “Damage and Health”» — профиль отряда подменён первым из планшета',
    },
    {
        check: 'suffering-1',
        file: 'js/fs/rules/CombatRules.js',
        old: '        const owner = CombatSides.seatOf(c, side);\n        const rules = CombatDamage.of(c);',
        new: '        const owner = CombatSides.seatOf(c, CombatSides.foe(side));\n        const rules = CombatDamage.of(c);',
        why: '«See “Damage and Health”» — урон назначают отрядам противной стороны',
    },
    {
        check: 'path-1',
        file: 'js/fs/core/FSBoard.js',
        old: '        if (fromSystem === toSystem && fromPos === toPos) return true;',
        new: '        if (true) return true;',
        why: '«…There must be a legal path between the starting world and the destination world» — путь больше не нужен',
    },
    {
        check: 'purchasing-1',
        file: 'js/fs/rules/DeployRules.js',
        old: "        if (!order || (!OrderContext.of(order).isKind('deploy') && !isGuard) || !OrderContext.of(order).isSeat(seat)) {",
        new: '        if (!order || !OrderContext.of(order).isSeat(seat)) {',
        why: '«See “Deploy Order”» — отряды покупаются в любом приказе',
    },
    {
        check: 'scheme-1',
        file: 'js/fs/rules/RefreshRules.js',
        old: "        if (card && card.type === 'scheme' && !cmd.skip) this.keepEventScheme(state, seat, card);",
        new: '        if (false) this.keepEventScheme(state, seat, card);',
        why: '«Scheme event cards remain in play» — план не кладётся в игровую зону',
    },
    {
        check: 'tactic-1',
        file: 'js/fs/rules/RefreshRules.js',
        old: "        if (card && card.type === 'scheme' && !cmd.skip) this.keepEventScheme(state, seat, card);",
        new: '        if (card && !cmd.skip) this.keepEventScheme(state, seat, card);',
        why: '«Tactic event cards are resolved immediately» — тактика остаётся в игровой зоне',
    },
    {
        check: 'worlds-1',
        file: 'js/fs/rules/SetupRules.js',
        old: '                    capacity: a.world.capacity,',
        new: '                    capacity: 9,',
        why: '«The unit capacity of each world is equal to the number of skull icons printed on that world’s banner»',
    },
    {
        check: 'convert-1b',
        file: 'js/fs/effects/FSDiceSteps.js',
        old: '        let done = 0;\n        for (let i = 0; i < dice.length && done < n; i++) {\n            if (dice[i] !== face) continue;\n            dice[i] = to;\n            done++;\n        }',
        new: '        let done = 0;\n        for (let i = 0; i < dice.length && done < n; i++) {\n            if (dice[i] !== face) continue;\n            dice.push(to);\n            done++;\n        }',
        why: '«…places it with the new icon faceup» — кубик добавлен, а не заменён',
    },
    // --- остальные проверки справочника --------------------------------------
    {
        check: 'adv-3',
        file: 'js/fs/rules/AdvanceRules.js',
        old: '        if (fresh.length > 1) return { ok: false, error: \'Спорной может стать только одна область.\' };',
        new: '        if (false) return { ok: false, error: \'Спорной может стать только одна область.\' };',
        why: '«Only one area can become contested during a single Advance Order.»',
    },
    {
        check: 'mov-1',
        file: 'js/fs/core/FSRulesConfig.js',
        old: '    AREA_MAX_UNITS: 5,     // no more than five units in one area',
        new: '    AREA_MAX_UNITS: 6,     // no more than five units in one area',
        why: '«…can never end the movement with more than five units in a single area»',
    },
    {
        check: 'cmd-1',
        file: 'js/fs/core/FSPlayers.js',
        old: '        return this.cities() + bonus;',
        new: '        return bonus;',
        why: '«A player’s command level is equal to the number of cities he controls»',
    },
    {
        check: 'units-1',
        file: 'js/fs/FSData.js',
        old: '     "type": "ground",\n     "start": 3,\n     "max": 12',
        new: '     "type": "unit",\n     "start": 3,\n     "max": 12',
        why: '«All ships and ground units are units» — третьего вида отрядов нет',
    },
    {
        check: 'systems-1',
        file: 'js/fs/rules/SetupRules.js',
        old: '            areas: tile.areas.map(a => ({',
        new: '            areas: tile.areas.slice(0, 3).map(a => ({',
        why: '«A system is a single tile composed of four areas»',
    },
    {
        check: 'cap-3',
        file: 'js/fs/core/FSTrim.js',
        old: '        return this.entries().length > 0;',
        new: '        return false;',
        why: '«This is only checked after resolving an order and at the end of each Event Phase» — лишние отряды не спрашиваются',
    },
    {
        check: 'combat-11',
        file: 'js/fs/rules/CombatRules.js',
        old: '        const ready = items.filter(x => x.type ? x.type === \'bastion\' : !x.routed);',
        new: '        const ready = items.filter(x => x.type ? x.type === \'bastion\' : false);',
        why: '«A player can assign damage to routed units only if all of his units in the combat are routed»',
    },
    {
        check: 'combat-11b',
        file: 'js/fs/rules/CombatRules.js',
        old: '        unit.routedRound = r || 0;',
        new: '        unit.routedRound = 0;',
        why: '«If a unit suffers damage and is not destroyed, that unit is routed» — круг деморализации не записан',
    },
    {
        check: 'damage-2',
        file: 'js/fs/rules/CombatRules.js',
        old: '                    left -= 1;\n                    const keep = this.forbidsRouteFor(state, unit, def);\n                    if (!keep) {\n                        this.noteFallen(state, unit, false);\n                        this.routeUnit(state, unit, turn.round);\n                        this.noteResurrect(state, unit, false);\n                    }',
        new: '                    left -= 1;',
        why: '«вынудите противника распределять урон по 1 единице за раз» — единица не деморализует',
    },
    {
        check: 'combat-14',
        file: 'js/fs/rules/CombatRules.js',
        old: '            hand.returnAll();',
        new: '            void hand;',
        why: '«discards the combat cards he used … by shuffling them back into his combat deck»',
    },
    {
        check: 'combat-0',
        file: 'js/fs/core/FSCombatTokens.js',
        old: '            this.combat.reinforceFree[side] = (this.combat.reinforceFree[side] || 0) + n;',
        new: '            this.combat.reinforceFree[side] = (this.combat.reinforceFree[side] || 0);',
        why: '«place reinforcement tokens …» — бесплатные жетоны не считаются',
    },
    {
        check: 'dep-3',
        file: 'js/fs/rules/DeployRules.js',
        old: '        if (this.structureBought(order)) return { ok: false, error: \'За один приказ можно построить только одну постройку.\' };',
        new: '        if (false) return { ok: false, error: \'За один приказ можно построить только одну постройку.\' };',
        why: '«A player cannot purchase more than one structure while resolving a single Deploy Order.»',
    },
    {
        check: 'comp-2',
        file: 'js/fs/rules/DeployRules.js',
        old: "        if ((p.supply.units[def.id] || 0) <= 0) return { ok: false, error: 'Такого отряда больше нет в запасе.' };",
        new: "        if (false) return { ok: false, error: 'Такого отряда больше нет в запасе.' };",
        why: '«Players are limited to purchasing the number of units … provided in the game»',
    },
    {
        check: 'strike-2',
        file: 'js/fs/rules/AdvanceRules.js',
        old: "                    && this.engine.structuresAt(state, OrderContext.of(order).system, area.pos).some(st => st.type === 'bastion')) continue;",
        new: "                    && this.engine.structuresAt(state, OrderContext.of(order).system, area.pos).some(st => st.type === 'city')) continue;",
        why: '«An orbital strike cannot be resolved against a world containing a bastion» — заглушка',
    },
    {
        check: 'win-1',
        file: 'js/fs/rules/RefreshRules.js',
        old: '        const alive = state.players.filter(p => !p.eliminated && p.objectives >= needed);',
        new: '        const alive = state.players.filter(p => !p.eliminated && p.objectives > needed);',
        why: '«the game ends» при числе целей, равном числу игроков',
    },
    // --- остальные проверки: по одной мутации на раздел ----------------------
    {
        check: 'plan-1',
        file: 'js/fs/rules/PlanningRules.js',
        old: '        return this.engine.neighbors(state, systemId).some(id => this.hasUnitsOrStructures(state, seat, id));',
        new: '        return true;',
        why: '«A player must place his order token in either a system containing one of his units or structures, or a system adjacent to …»',
    },
    {
        check: 'str-1',
        file: 'js/fs/rules/StrategizeRules.js',
        old: "        if (!OrderDeal.of(order).emptyStrategize\n            && !this.engine.hasUnitsOrStructures(state, seat, OrderContext.of(order).system)) {",
        new: '        if (false) {',
        why: '«The active player can purchase upgrades only if he has at least one unit or structure in the active system.»',
    },
    {
        check: 'combat-10',
        file: 'js/fs/rules/CombatRules.js',
        old: '            if (st.seat !== loser) continue;\n            // A structure without a free control token of the winner is destroyed',
        new: '            if (st.seat !== loser || true) continue;\n            // A structure without a free control token of the winner is destroyed',
        why: '«When the attacker wins a battle, he takes control of all structures remaining on the world»',
    },
    {
        check: 'asset-2',
        file: 'js/fs/core/FSPlayers.js',
        old: '        const limit = this.assetLimit(kind);',
        new: '        const limit = 99;',
        why: '«A player cannot have more than three of each asset token» — четвёртый жетон тиранидов (планшет главнее)',
    },
    {
        check: 'dom-1',
        file: 'js/fs/rules/DominateRules.js',
        old: "            if (this.engine.control(state, seat, systemId, area.pos) !== 'friendly') continue;",
        new: '            if (true) continue;',
        why: '«…he gains the assets that correspond to the asset icons on each friendly world in the active system.»',
    },
    {
        check: 'comp-1',
        file: 'js/fs/rules/CombatRules.js',
        old: '            if (this.engine.structureTokensLeft(state, winner) <= 0) {',
        new: '            if (false) {',
        why: '«If a player would acquire a new structure … but he does not have an available structure control token, that structure is immediately destroyed.»',
    },
    {
        check: 'abil-1',
        file: 'js/fs/FSEffects.js',
        old: '    abilityFor(faction) {',
        new: '    abilityFor(faction) {\n        if (faction) return [];',
        why: '«Resolve Faction Ability: The active player may resolve the special ability … of his faction sheet.»',
    },
    {
        check: 'free-1',
        file: 'js/fs/effects/FSPlaceSteps.js',
        old: '        for (let i = 0; i < want; i++) {\n            if ((p.supply.units[def.id] || 0) <= 0) break;',
        new: '        for (let i = 0; i < want; i++) {\n            if (false) break;',
        why: '«Free units come from the player’s supply … he cannot place that unit» — запас не спрашивается',
    },
    {
        check: 'adv-4',
        file: 'js/fs/rules/AdvanceRules.js',
        old: '        if (def.type === \'ground\') {\n            if (!this.engine.pathExists(state, seat, unit.system, unit.area, target.system, target.pos,',
        new: '        if (true) {\n            if (!this.engine.pathExists(state, seat, unit.system, unit.area, target.system, target.pos,',
        why: '«Ships do not require a path to move» — путь спрашивают у всех отрядов',
    },
    {
        check: 'plan-2',
        file: 'js/fs/core/FSRulesConfig.js',
        old: '    ORDER_SUPPLY: 2,       // two tokens of every kind in the hand of a player',
        new: '    ORDER_SUPPLY: 3,       // two tokens of every kind in the hand of a player',
        why: '«Each player must place four order tokens during each Planning Phase.» — два жетона каждого приказа',
    },
    {
        check: 'setup-2',
        file: 'js/fs/rules/SetupRules.js',
        old: "            if (this.engine.unitsAt(state, sys.id, area.pos).length >= this.engine.capacity(state, sys.id, area.pos)) return { ok: false, error: 'Вместимость области исчерпана.' };",
        new: '            if (false) return { ok: false, error: \'Вместимость области исчерпана.\' };',
        why: '«He cannot exceed an area’s unit capacity» — вместимость при сборке карты',
    },
    {
        check: 'storm-2',
        file: 'js/fs/FSWarpStorms.js',
        old: '        const next = edge.shift(dir);',
        new: "        const next = edge.shift(dir === 'E' ? 'NE' : dir);",
        why: '«Each Warp Storm movement icon indicates two possible directions» — вторую координату шторма',
    },
    {
        check: 'ret-1',
        file: 'js/fs/rules/CombatRules.js',
        old: '                    if (came.fromArea(sid, area.pos)) continue;',
        new: '                    if (false) continue;',
        why: '«Defending units cannot retreat to an area from which attacking units moved from.»',
    },
    {
        check: 'rein-2',
        file: 'js/fs/rules/CombatRules.js',
        old: '        return this.tokenUnits(state, side).alive * (def ? def.morale : 0);',
        new: '        return 0;',
        why: '«Each of these tokens is treated as one of his command level zero units» — мораль жетона',
    },
    // --- последние разделы без мутации ---------------------------------------
    {
        check: 'combat-3',
        file: 'js/fs/rules/CombatRules.js',
        old: '            if (u.seat !== seat || u.routed) continue;\n            const def = this.engine.unitOf(state, u);\n            if (def) sum += def.combat;',
        new: '            if (u.seat !== seat) continue;\n            const def = this.engine.unitOf(state, u);\n            if (def) sum += def.combat;',
        why: '«Routed units do not contribute combat dice at the start of combat or orbital strikes.»',
    },
    {
        check: 'plan-4',
        file: 'js/fs/core/FSBoard.js',
        old: '        return tokens.length ? tokens[tokens.length - 1] : null;',
        new: '        return tokens.length ? tokens[0] : null;',
        why: '«The active player must choose one of his order tokens that is on the top of a stack.» — вскрывается нижний',
    },
    {
        check: 'adv-2',
        file: 'js/fs/rules/AdvanceRules.js',
        old: '        if (froms.size > 1) {',
        new: '        if (froms.size > 2) {',
        why: '«Ground units cannot move into the active system from more than one adjacent system.»',
    },
    {
        check: 'mov-2',
        file: 'js/fs/rules/AdvanceRules.js',
        old: "            if (ground.length) move.setWay('ground', way);\n            if (ships.length) move.setWay('ship', way);",
        new: "            if (ground.length) move.setWay('ground', way);",
        why: '«…if a ship moved from an adjacent system … ground units cannot move into the active system from a different adjacent system»',
    },
    {
        check: 'cards-1',
        file: 'js/fs/rules/OperationsRules.js',
        old: '        const steps = FS_EFFECTS.parse(card.general || \'\', { kind: \'combat\', faction });',
        new: '        const steps = FS_EFFECTS.parse(\'\', { kind: \'combat\', faction });',
        why: '«If the rules text on a card … takes precedence» — текст карты не разыгрывается',
    },
    {
        check: 'save-1',
        file: 'js/fs/rules/DeployRules.js',
        old: 'forge: !!def.forge, forgeKl, cache, deal: !!supplyDeal,',
        new: 'forge: !!def.forge, forgeKl, cache, deal: OrderDeal.of(order),',
        why: 'в запись покупки снова попадает объект-вид: состояние перестаёт быть сериализуемым',
    },
    {
        check: 'save-1b',
        file: 'js/fs/rules/DeployRules.js',
        old: 'forge: !!def.forge, forgeKl, cache, deal: !!supplyDeal,',
        new: 'forge: !!def.forge, forgeKl, cache, deal: !!supplyDeal, buyer,',
        why: 'в покупку кладут ссылку на живого игрока: круг через состояние',
    },
    {
        check: 'geo-1c',
        file: 'js/fs/core/FSGeometry.js',
        old: '        return { cx: r.x + r.w / 2, cy: r.y + r.h / 2, size: r.w };',
        new: '        return { cx: r.x + r.w / 4, cy: r.y + r.h / 4, size: r.w / 2 };',
        why: '«Each area takes one quarter of the tile» — миры съезжают к центру и наезжают друг на друга',
    },
    {
        check: 'adv-7',
        file: 'js/fs/rules/AdvanceRules.js',
        old: '            if (n - this.engine.unitLimit(state, systemId, pos) > 0) {',
        new: '            if (n - this.engine.unitLimit(state, systemId, pos, seat) > 0) {',
        why: '«… can never end the movement with more than five units in a single area» — итог хода меряют местом до хода',
    },
    {
        check: 'cap-1c',
        file: 'js/fs/core/FSBoard.js',
        old: '        let cap = area.world ? (area.world.capacity || FS_RULES_CONFIG.AREA_CAP) : FS_RULES_CONFIG.AREA_CAP;',
        new: '        let cap = FS_RULES_CONFIG.AREA_MAX_UNITS;',
        why: '«he must destroy any units that are in excess of three (the void’s unit capacity)» — пустота держит пять',
    },
    {
        check: 'storm-12',
        file: 'js/fs/FSWarpStorms.js',
        old: "        if (d === 'E') return new WarpStormEdge(this.kind, r, c + 1);",
        new: "        if (d === 'E') return new WarpStormEdge('V', r, c + 1);",
        why: '«moves it in one of the two directions shown on the Warp Storm icon» — шаг вдоль края снова поворачивает шторм на бок тайла',
    },
    // Снимок «Смертоукасатели»: обе боковые грани, а не шаг вдоль стоячего
    // шторма и не поворот на горизонталь, от которого уже отказывались.
    {
        check: 'storm-15',
        file: 'js/fs/FSWarpStorms.js',
        old: "            if (d === 'N') return new WarpStormEdge('V', r, c + 1);",
        new: "            if (d === 'N') return new WarpStormEdge('V', r - 1, c);",
        why: 'N стоячего шторма снова скользит вдоль него вместо боковой грани',
    },
    {
        check: 'storm-15',
        file: 'js/fs/FSWarpStorms.js',
        old: "            if (d === 'S') return new WarpStormEdge('V', r, c - 1);",
        new: "            if (d === 'S') return new WarpStormEdge('V', r + 1, c);",
        why: 'S стоячего шторма снова скользит вдоль него вместо боковой грани',
    },
    {
        check: 'storm-15',
        file: 'js/fs/FSWarpStorms.js',
        old: "            if (d === 'N') return new WarpStormEdge('V', r, c + 1);",
        new: "            if (d === 'N') return new WarpStormEdge('H', r, c);",
        why: 'N снова поворачивает стоячий шторм на горизонталь',
    },
    {
        check: 'storm-15',
        file: 'js/fs/FSWarpStorms.js',
        old: "            if (d === 'S') return new WarpStormEdge('V', r, c - 1);",
        new: "            if (d === 'S') return new WarpStormEdge('H', r + 1, c);",
        why: 'S снова поворачивает стоячий шторм на горизонталь',
    },
    {
        check: 'storm-12',
        file: 'js/fs/FSWarpStorms.js',
        old: "            if (d === 'E') return new WarpStormEdge('V', r + 1, c);",
        new: "            if (d === 'E') return new WarpStormEdge('V', r, c + 1);",
        why: 'E стоячего шторма указывает туда же, куда N, а не вдоль шторма',
    },
    {
        check: 'storm-12',
        file: 'js/fs/FSWarpStorms.js',
        old: "            if (d === 'W') return new WarpStormEdge('V', r - 1, c);",
        new: "            if (d === 'W') return new WarpStormEdge('V', r, c - 1);",
        why: 'W стоячего шторма указывает туда же, куда S, а не вдоль шторма',
    },
    {
        check: 'storm-12',
        file: 'js/fs/FSWarpStorms.js',
        old: "        if (d === 'N') return new WarpStormEdge(this.kind, r - 1, c);",
        new: "        if (d === 'N') return new WarpStormEdge(this.kind, r, c + 1);",
        why: 'рабочий N лежачего шторма уходит вбок вместо соседней грани сверху',
    },
    {
        check: 'storm-12',
        file: 'js/fs/FSWarpStorms.js',
        old: "        if (d === 'S') return new WarpStormEdge(this.kind, r + 1, c);",
        new: "        if (d === 'S') return new WarpStormEdge(this.kind, r, c - 1);",
        why: 'рабочий S лежачего шторма уходит вбок вместо соседней грани снизу',
    },
    {
        check: 'storm-14',
        file: 'js/fs/FSWarpStorms.js',
        old: "            const pc = d[1] === 'E' ? c + 1 : c;",
        new: "            const pc = d[1] === 'E' ? c : c + 1;",
        why: '«the two directions shown on the Warp Storm icon» — S-кривая зеркалится обратно: шторм уходит не на ту грань',
    },
    {
        check: 'storm-13',
        file: 'js/fs/FSWarpStorms.js',
        old: "        const pc = d[0] === 'N' ? c : c - 1;",
        new: "        const pc = d[0] === 'N' ? c - 1 : c;",
        why: '«the two directions shown on the Warp Storm icon» — вертикаль зеркалится: та же карта крутит шторм против себя',
    },
    // --- Командная игра 2×2 (docs/forbidden-stars/18-team-play.md): каждая мутация выключает одно
    // правило команд, и проверка `team-N`, которая его хранит, обязана покраснеть.
    // Фильтр аудита — подстрока, поэтому у `team-1 ` пробел на конце: без него он совпал бы и с team-10…19.
    {
        check: 'team-9',
        file: 'js/fs/core/FSBoard.js',
        old: "if (theirs && this.mateAt(seat, systemId, pos)) return 'allied';",
        new: "if (false) return 'allied';",
        why: 'область союзника снова «чужая»: на неё можно напасть',
    },
    {
        check: 'team-9',
        file: 'js/fs/core/FSBoard.js',
        old: "        const teams = Teams.of(this.state);\n        if (!teams.active) return false;\n        for (const other of this.warSeatsAt(systemId, pos)) {",
        new: "        const teams = Teams.of(this.state);\n        if (true) return false;\n        for (const other of this.warSeatsAt(systemId, pos)) {",
        why: 'мир союзника не опознаётся: в область союзника можно войти маршем',
    },
    {
        check: 'team-11',
        file: 'js/fs/core/FSBoard.js',
        old: "&& this.areaState(seat, next.system, next.pos) === 'allied';",
        new: "&& this.areaState(seat, next.system, next.pos) === 'allied' && false;",
        why: 'наземный путь не проходит через мир союзника',
    },
    {
        check: 'team-11',
        file: 'js/fs/core/FSBoard.js',
        old: "const byMate = control !== 'friendly' && !!area && !!area.world\n",
        new: "const byMate = control !== 'friendly' && !!area\n",
        why: 'путь проходит через любую область союзника, и через пустоту с его флотом',
    },
    {
        check: 'team-1 ',
        file: 'js/fs/core/FSTeams.js',
        old: "return !this.sameTeam(a, b);",
        new: "return a !== b;",
        why: 'союзник — противник: «противник» считается по месту, а не по команде',
    },
    {
        check: 'team-4',
        file: 'js/fs/rules/CoreRules.js',
        old: "for (const seat of Teams.of(state).members(owner)) {",
        new: "for (const seat of [owner]) {",
        why: 'жетон команды забирает только владелец: союзник, державший мир один, ничего не берёт',
    },
    {
        check: 'team-3',
        file: 'js/fs/rules/SetupRules.js',
        old: "if (!teams.active) p.objectivePool.push(opponent.seat, opponent.seat);",
        new: "if (true) p.objectivePool.push(opponent.seat, opponent.seat);",
        why: 'жетоны раздаются как в обычной партии: по два каждому, союзнику тоже',
    },
    {
        check: 'team-5',
        file: 'js/fs/rules/RefreshRules.js',
        old: "if (Teams.of(state).active) return this.teamObjectiveWinners(state);",
        new: "",
        why: 'командная победа по жетонам не проверяется: правило обычной партии',
    },
    {
        check: 'team-5',
        file: 'js/fs/core/FSRulesConfig.js',
        old: "TEAM_OBJECTIVES_NEEDED: 8,",
        new: "TEAM_OBJECTIVES_NEEDED: 7,",
        why: 'порог команды — 7, а не 8',
    },
    {
        check: 'team-5',
        file: 'js/fs/rules/RefreshRules.js',
        old: "for (const seat of seats) {\n            const mine = this.rank(state, state.players[seat]);",
        new: "for (const seat of seats.filter(x => !state.players[x].eliminated)) {\n            const mine = this.rank(state, state.players[seat]);",
        why: 'выбывший союзник уносит свои жетоны из счёта команды',
    },
    {
        check: 'team-8',
        file: 'js/fs/rules/RefreshRules.js',
        old: ".filter(seats => seats.some(seat => !state.players[seat].eliminated));",
        new: ".filter(seats => seats.every(seat => !state.players[seat].eliminated));",
        why: 'команда считается выбывшей, когда выбыл один из двоих',
    },
    {
        check: 'team-7',
        file: 'js/fs/rules/RefreshRules.js',
        old: "rank.worlds += mine.worlds;",
        new: "",
        why: 'после последнего раунда команды не сравниваются по мирам',
    },
    {
        check: 'team-7',
        file: 'js/fs/rules/RefreshRules.js',
        old: "rank.units += mine.units;",
        new: "",
        why: 'после последнего раунда команды не сравниваются по отрядам',
    },
    {
        check: 'team-6',
        file: 'js/fs/rules/RefreshRules.js',
        old: "if (leaders.length > 1) {\n            const seats = [].concat",
        new: "if (false) {\n            const seats = [].concat",
        why: 'равенство по всем признакам не объявляется ничьей',
    },
    {
        check: 'team-9',
        file: 'js/fs/rules/AdvanceRules.js',
        old: "if (this.engine.board(state).mateAt(seat, target.system, target.pos)) {",
        new: "if (false) {",
        why: 'марш в область союзника разрешён',
    },
    {
        check: 'team-10',
        file: 'js/fs/rules/AdvanceRules.js',
        old: "if (this.engine.areaState(state, seat, OrderContext.of(order).system, area.pos) !== 'enemy') continue;",
        new: "if (this.engine.areaState(state, seat, OrderContext.of(order).system, area.pos) === 'friendly') continue;",
        why: 'орбитальный удар бьёт по миру союзника',
    },
    {
        check: 'team-17',
        file: 'js/fs/effects/ask/FSEarnAsks.js',
        old: ": Teams.of(state).opponentOf(seat);",
        new: ": (state.players[1 - seat] ? 1 - seat : null);",
        why: '«Воруй!» без названного врага берёт жетон у «второго места», а не у противника',
    },
    {
        check: 'team-16',
        file: 'js/fs/effects/ask/FSEarnAsks.js',
        old: "!Teams.of(state).sameTeam(R.objectiveOwnerSeat(state, o), seat)",
        new: "R.objectiveOwnerSeat(state, o) !== seat",
        why: 'жетон союзника не считается своим для «Триумфального отхода»',
    },
    {
        check: 'team-15',
        file: 'js/fs/effects/FSStepContext.js',
        old: "(state.players.find(x => Teams.of(state).isFoe(owner, x.seat)) || {}).seat",
        new: "(state.players.find(x => x.seat !== owner) || {}).seat",
        why: '«противник» шага карты — любое чужое место, в том числе союзник',
    },
    {
        check: 'team-15',
        file: 'js/fs/rules/CoreRules.js',
        old: "const theirs = state.units.some(u => u.system === sys.id && teams.isFoe(seat, u.seat));",
        new: "const theirs = state.units.some(u => u.system === sys.id && u.seat !== seat);",
        why: 'система «со смешанными отрядами» считает союзника врагом',
    },
    {
        check: 'team-14',
        file: 'js/fs/rules/CombatRules.js',
        old: "if (where === 'contested' || where === 'enemy' || where === 'allied') continue;",
        new: "if (where === 'contested' || where === 'enemy') continue;",
        why: 'проигравший бой отступает в мир союзника',
    },
    {
        check: 'team-1 ',
        file: 'js/fs/core/FSTeams.js',
        old: "for (let i = 0; i < sides[0].length; i++) order.push(sides[0][i], sides[1][i]);",
        new: "for (let i = 0; i < sides[0].length; i++) order.push(sides[0][i]); for (let i = 0; i < sides[1].length; i++) order.push(sides[1][i]);",
        why: 'стол командной партии рассажен А, А, Б, Б, а не А, Б, А, Б',
    },
    {
        check: 'team-2',
        file: 'js/fs/core/FSTeams.js',
        old: "return sizes[0] === count / 2 && sizes[1] === count / 2;",
        new: "return true;",
        why: 'разбиение три и один принимается за командное',
    },
    {
        check: 'team-5',
        file: 'js/fs/core/FSGameOutcome.js',
        old: "if (won && won.team !== undefined && won.team !== null) this.state.winnerTeam = won.team;",
        new: "if (false) this.state.winnerTeam = won.team;",
        why: 'победившая команда не записывается: исход объявляет одно место',
    },
    {
        check: 'team-14',
        file: 'js/fs/core/FSBoard.js',
        old: "        const mine = this.unitsAt(systemId, pos).some(u => u.seat === seat)\n            || this.structuresAt(systemId, pos).some(s => s.seat === seat);\n        if (!mine) return 'none';\n        const theirs = this.unitsAt(systemId, pos).some(u => u.seat !== seat)\n            || this.structuresAt(systemId, pos).some(s => s.seat !== seat);\n        return theirs ? 'contested' : 'friendly';",
        new: "        const T = Teams.of(this.state);\n        const mine = this.unitsAt(systemId, pos).some(u => T.sameTeam(seat, u.seat))\n            || this.structuresAt(systemId, pos).some(s => T.sameTeam(seat, s.seat));\n        if (!mine) return 'none';\n        const theirs = this.unitsAt(systemId, pos).some(u => !T.sameTeam(seat, u.seat))\n            || this.structuresAt(systemId, pos).some(s => !T.sameTeam(seat, s.seat));\n        return theirs ? 'contested' : 'friendly';",
        why: 'мир, который держит союзник, дружественный: даёт материю и принимает отступление',
    },
    {
        check: 'team-19',
        file: 'js/fs/effects/ask/FSCardAsks.js',
        old: "state.players.filter(p => Teams.of(state).isFoe(seat, p.seat)).map(p => p.seat);",
        new: "state.players.filter(p => p.seat !== seat).map(p => p.seat);",
        why: 'карта предлагает выбрать противником союзника',
    },
    {
        check: 'team-19',
        file: 'js/fs/FSEffects.js',
        old: "if (R.board(state).mateAt(seat, sys.id, area.pos)) continue;\n                if (what === 'structure'",
        new: "if (what === 'structure'",
        why: 'области союзника предлагаются картам как цель или место',
    },
    {
        check: 'team-19',
        file: 'js/fs/FSEffects.js',
        old: "if (foe) return Board.of(state).areaState(seat, systemId, pos) === 'allied' ? 'allied' : 'enemy';",
        new: "if (foe) return 'enemy';",
        why: '«положение» области не знает союзника',
    },
    {
        check: 'team-19',
        file: 'js/fs/FSEffects.js',
        old: "if (where === 'contested' || where === 'enemy' || where === 'allied') continue;\n                if (ground && typeof R.pathExists",
        new: "if (where === 'contested' || where === 'enemy') continue;\n                if (ground && typeof R.pathExists",
        why: 'отступление вне боя ведёт в область союзника',
    },
    {
        check: 'team-19',
        file: 'js/fs/effects/ask/FSPlaceAsks.js',
        old: "state.structures.filter(s => Teams.of(state).isFoe(seat, s.seat)).map(s => s.system)",
        new: "state.structures.filter(s => s.seat !== seat).map(s => s.system)",
        why: 'диверсия предлагает постройки союзника',
    },
    {
        check: 'team-17',
        file: 'js/fs/core/FSTeams.js',
        old: "return Array.isArray(players) && players[1 - seat] ? 1 - seat : null;",
        new: "return null;",
        why: 'у «противника» обычной партии нет ответа: «Воруй!» и дуэльные карты молчат',
    },
    {
        check: "card-e1",
        file: "js/fs/FSEffects.js",
        old: "        for (const one of pieces) if (one) delete one.ability;",
        new: "        for (const one of pieces) if (one) void one;",
        why: "у награды «чтобы получить …» нет собственного разрешения: цена и награда — одна способность",
    },
    {
        check: "card-e5",
        file: "js/fs/FSEffects.js",
        old: "            for (const one of tailSteps) if (one) delete one.ability;",
        new: "            for (const one of tailSteps) if (one) void one;",
        why: "награда ветки «уничтожьте …, чтобы …» не спрашивается отдельно от цены",
    },
    {
        check: "card-e2",
        file: "js/fs/effects/ask/FSPlaceAsks.js",
        old: "            if (step.price) {",
        new: "            if (false) {",
        why: "цену нечем платить — способность не выполняется, награда не выдаётся даром",
    },
    {
        check: "card-e3",
        file: "js/fs/FSEffects.js",
        old: "        this.joinAbilities(steps, marks);",
        new: "        void marks;",
        why: "«потратьте … За каждый потраченный …» — плата и выплата в одной способности",
    },
    {
        check: "card-e4",
        file: "js/fs/FSEffects.js",
        old: "                    if (earlier && !/(?:^|[^а-яёa-z])(?:можете|может)(?:[^а-яёa-z]|$)/i.test(body)) {",
        new: "                    if (false) {",
        why: "«Если вы это сделаете, …» входит в способность, которая его вызывает",
    },
    {
        check: "card-e4",
        file: "js/fs/FSEffects.js",
        old: "        for (const one of add) if (one.ability && one.ability === step.ability) one.asked = true;",
        new: "        for (const one of add) if (one.ability && one.ability === step.ability) one.asked = false;",
        why: "шаги «чтобы» и «если вы это сделаете» идут за уже данным разрешением",
    },
    {
        check: "card-e5",
        file: "js/fs/FSEffects.js",
        old: "            const unrouted = /недеморализованн/i.test(String(what || '')) ? 'недеморализованных ' : '';",
        new: "            const unrouted = '';",
        why: "жертва за «недеморализованных» — только недеморализованный отряд",
    },
    {
        check: "card-e3",
        file: "js/fs/FSEffects.js",
        old: "                mk('spendDie', { n: 2, kind: 'morale', pick: true, any: true, all: false, who: 'me' }, bc),",
        new: "                mk('spendDie', { n: 2, kind: 'morale', pick: true, any: true, all: false, who: 'me' }, b),",
        why: "«Превосходство» (Тау): плата и выплата — одно разрешение",
    },
    {
        check: "card-e3",
        file: "js/fs/FSEffects.js",
        old: "                mk('spendDie', { n: 99, kind: 'any', pick: true, any: true, all: false, who: 'me' }, ab),",
        new: "                mk('spendDie', { n: 99, kind: 'any', pick: true, any: true, all: false, who: 'me' }, a),",
        why: "«Перегруппировка» (Тау): плата и выплата — одно разрешение",
    },
    {
        check: "card-e3",
        file: "js/fs/FSEffects.js",
        old: "                mk('spendDie', { n: 2, kind: 'any', pick: true, any: true, all: false, who: 'me' }, ab),",
        new: "                mk('spendDie', { n: 2, kind: 'any', pick: true, any: true, all: false, who: 'me' }, a),",
        why: "«Монт'ка» (Тау, способность отряда): плата и выплата — одно разрешение",
    },
    {
        check: "card-e6",
        file: "js/fs/effects/FSChooseSteps.js",
        old: "        effects.markAsked(option);",
        new: "        void option;",
        why: "выбранная ветка принадлежит уже данному разрешению",
    },
    {
        check: "card-e6",
        file: "js/fs/FSEffects.js",
        old: "        for (const one of step.steps || []) this.markAsked(one);",
        new: "        for (const one of step.steps || []) void one;",
        why: "шаги выбранной ветки-последовательности не спрашиваются заново",
    },
    {
        check: "deck-view-1",
        file: "js/fs/FSCards.js",
        old: "        names.push(...table.hand(side));\n",
        new: "        void table;\n",
        why: "карты в руке не входят в колоду, которую видят игроки: список в бою короче и выдаёт руку",
    },
    {
        check: "deck-view-1",
        file: "js/fs/FSCards.js",
        old: "        for (const one of table.played(side)) if (one && one.name && !one.borrowed) names.push(one.name);\n",
        new: "        void table;\n",
        why: "открытые карты не входят в колоду: список короче на сыгранные",
    },
    {
        check: "deck-view-2",
        file: "js/fs/FSCards.js",
        old: "if (one && one.name && !one.borrowed) names.push(one.name);",
        new: "if (one && one.name) names.push(one.name);",
        why: "чужая карта со взятыми взаймы значками попадает в колоду того, кто её взял",
    },
    {
        check: "deck-view-2",
        file: "js/fs/FSCards.js",
        old: "        names.push(...table.discarded(side));\n",
        new: "        void table;\n",
        why: "карта, отложенная на время боя, пропадает из колоды",
    },
    {
        check: "deck-view-1",
        file: "js/fs/FSCards.js",
        old: "        if (staged && staged.name) names.push(staged.name);\n",
        new: "        void staged;\n",
        why: "карта, лежащая рубашкой вверх, пропадает из колоды",
    },
    {
        check: "deck-view-2",
        file: "js/fs/core/FSCombatCards.js",
        old: "        pile.played = [];\n        pile.discarded = [];\n",
        new: "        pile.played = [];\n",
        why: "после боя список отложенных карт помнится: карта в колоде дважды",
    },
    {
        check: "deck-view-1",
        file: "js/fs/rules/CoreRules.js",
        old: "FS_CARDS.combatDeck(this.engine, state, i).whole().sort();",
        new: "(state.players[i].decks.combat || []).slice().sort();",
        why: "вид отдаёт только колоду-стопку: в бою она на руку короче",
    },
    {
        check: "deck-view-1",
        file: "js/fs/rules/CoreRules.js",
        old: "combat: FS_CARDS.combatDeck(this.engine, state, p.seat).whole().length,",
        new: "combat: (p.decks.combat || []).length,",
        why: "число карт колоды в виде — размер стопки: по нему считается рука",
    },
    {
        check: "strike-diag", file: "js/fs/rules/AdvanceRules.js",
        old: "            if (this.engine.areaState(state, seat, systemId, area.pos) !== 'enemy') continue;\n            const touching",
        new: "            const touching",
        why: "по диагонали «вне досягаемости» значится и свой, и пустой мир",
    },
    {
        check: "strike-diag", file: "js/fs/rules/AdvanceRules.js",
        old: "            if (touching) continue;\n            out.push({ system: systemId, pos: area.pos, from: shipVoids.map(from => from.pos) });",
        new: "            out.push({ system: systemId, pos: area.pos, from: shipVoids.map(from => from.pos) });",
        why: "соседний мир, по которому можно бить, объявлен лежащим по диагонали",
    },
    {
        check: "strike-diag", file: "js/fs/rules/AdvanceRules.js",
        old: "            if (u.seat !== seat || u.system !== systemId || u.area !== from.pos || u.routed) return false;\n            const def = this.engine.unitOf(state, u);\n            return !!def && def.type === 'ship';\n        }));\n        if (!shipVoids.length) return [];",
        new: "            if (u.seat !== seat || u.system !== systemId || u.area !== from.pos) return false;\n            const def = this.engine.unitOf(state, u);\n            return !!def && def.type === 'ship';\n        }));\n        if (!shipVoids.length) return [];",
        why: "деморализованные корабли считаются стреляющими: подсказка про диагональ для флота, который не стреляет",
    },
    {
        check: "strike-diag", file: "js/fs/rules/AdvanceRules.js",
        old: "        if (!shipVoids.length) return [];\n        const out = [];\n        for (const area of sys.areas) {\n            if (!area.world) continue;\n            if (this.engine.areaState(state, seat, systemId, area.pos) !== 'enemy') continue;",
        new: "        const out = [];\n        for (const area of sys.areas) {\n            if (!area.world) continue;\n            if (this.engine.areaState(state, seat, systemId, area.pos) !== 'enemy') continue;",
        why: "без кораблей в пустоте подсказка называет каждый вражеский мир системы «по диагонали»",
    },
    {
        check: "strike-diag", file: "js/fs/rules/AdvanceRules.js",
        old: "            const touching = shipVoids.some(from => this.engine.areasAround(state, systemId, from.pos)",
        new: "            const touching = shipVoids.every(from => this.engine.areasAround(state, systemId, from.pos)",
        why: "мир считается недосягаемым, если хоть одна из двух пустот с кораблями не рядом с ним",
    },
    {
        check: "card-guard-1", file: "js/fs/FSEffects.js",
        old: "                    amount += live;\n",
        new: "                    amount += 0;\n",
        why: "жетоны подкрепления в бою не считаются отрядами: «Ложись!» даёт жетонов только за пластик",
    },
    {
        check: "card-guard-1", file: "js/fs/FSEffects.js",
        old: "                const live = R.tokenUnits(state, side).alive;\n",
        new: "                const live = R.tokenUnits(state, side).used;\n",
        why: "деморализованный жетон подкрепления считается за недеморализованный отряд",
    },
    {
        check: "card-guard-1", file: "js/fs/FSEffects.js",
        old: "            n = (step.n || 1) * (byLevel ? levels.size : amount);\n            if (step.max) n = Math.min(n, step.max);\n",
        new: "            n = (step.n || 1) * (byLevel ? levels.size : amount);\n",
        why: "«максимум 3»: предел жетонов «Ложись!» не соблюдается",
    },
    {
        check: "card-e7", file: "js/fs/FSEffects.js",
        old: "        for (const one of pieces) if (one) delete one.ability;",
        new: "        for (const one of pieces) if (one) void one;",
        why: "награда после платы остаётся отдельным предложением: цена, которую нечем платить, уносит вместе с собой и его",
    },
    {
        check: "card-tok-1", file: "js/fs/effects/ask/FSPlaceAsks.js",
        old: "combat ? Object.assign({}, step, { includeReinforcements: true }) : step);",
        new: "step);",
        why: "«Светоч веры»/«Отметка Тзинча» не предлагают жетоны подкрепления — они «не считаются войсками»",
    },
    {
        check: "card-tok-1", file: "js/fs/effects/FSPlaceSteps.js",
        old: "        if (!list.length && !tokens.length) return null;",
        new: "        if (!list.length) return null;",
        why: "ответ «заменить жетон» отбрасывается: жетон остаётся на столе, кубики не выдаются",
    },
    {
        check: "card-tok-1", file: "js/fs/effects/FSPlaceSteps.js",
        old: "            if (!R.destroyReinforcementToken(state, t.side, t.index, false)) continue;\n",
        new: "",
        why: "заменённый жетон остаётся на столе вместе с новой моделью: отряд появляется из воздуха",
    },
    {
        check: "card-tok-1", file: "js/fs/effects/FSPlaceSteps.js",
        old: "            R.addUnit(state, seat, def.id, field.system, field.pos);\n            R.log(state, seat, state.players[seat].name + ' заменяет жетон подкрепления",
        new: "            R.log(state, seat, state.players[seat].name + ' заменяет жетон подкрепления",
        why: "на месте жетона не встаёт новая модель",
    },
    {
        check: "card-tok-1", file: "js/fs/effects/FSPlaceSteps.js",
        old: "            if ((p.supply.units[def.id] || 0) <= 0) break;\n            if (!R.destroyReinforcementToken",
        new: "            if (!R.destroyReinforcementToken",
        why: "замена жетона идёт без проверки запаса: модели нет, а жетон снят",
    },
    {
        check: "card-tok-1", file: "js/fs/effects/FSPlaceSteps.js",
        old: "            p.supply.units[def.id]--;\n            R.addUnit(state, seat, def.id, field.system, field.pos);",
        new: "            R.addUnit(state, seat, def.id, field.system, field.pos);",
        why: "модель за жетон берётся не из запаса: запас не уменьшается",
    },
    {
        check: "card-tok-1", file: "js/fs/effects/FSPlaceSteps.js",
        old: "            if (!side || CombatSides.seatOf(combat, side) !== seat) continue;\n",
        new: "            if (!side) continue;\n",
        why: "чужой жетон можно «заменить» своей картой",
    },
    {
        check: "card-tok-1", file: "js/fs/effects/FSPlaceSteps.js",
        old: "if (!R.destroyReinforcementToken(state, t.side, t.index, false)) continue;",
        new: "if (!R.destroyReinforcementToken(state, t.side, t.index, true)) continue;",
        why: "заменённый жетон считается уничтоженным: «за каждый уничтоженный отряд» платит за него",
    },
    {
        check: "simul-2", file: "js/fs/rules/CombatRules.js",
        old: "                if (!turn.choosing) return { ok: false, error: 'Сейчас не выбор боевой карты.' };\n                if (CombatCards.of(c).laid(side)) return",
        new: "                if (!turn.is('choose-' + side)) return { ok: false, error: 'Сейчас не выбор боевой карты.' };\n                if (CombatCards.of(c).laid(side)) return",
        why: "карту можно положить только на шаге своей стороны: защитник ждёт атакующего",
    },
    {
        check: "simul-2", file: "js/fs/rules/CombatRules.js",
        old: "                if (CombatCards.of(c).laid(side)) return { ok: false, error: 'Ваша карта уже лежит на столе: ждём соперника.' };",
        new: "                if (false) return { ok: false, error: 'Ваша карта уже лежит на столе: ждём соперника.' };",
        why: "отказ второй карты той же стороны не объясняет причину",
    },
    {
        check: "simul-2", file: "js/fs/rules/CombatRules.js",
        old: "        return !CombatCards.of(c).laid(side) && this.engine.player(state, seat).combatHand.size() > 0;",
        new: "        return this.engine.player(state, seat).combatHand.size() > 0;",
        why: "сторона с картой на столе всё ещё «должна» карту: она могла бы класть вторую, а соперник ждал бы её",
    },
    {
        check: "simul-2", file: "js/fs/rules/CombatRules.js",
        old: "        return !CombatCards.of(c).laid(side) && this.engine.player(state, seat).combatHand.size() > 0;",
        new: "        return !CombatCards.of(c).laid(side);",
        why: "сторона без карт в руке всё ещё «должна» карту: бой застынет в ожидании",
    },
    {
        check: "simul-2", file: "js/fs/rules/CombatRules.js",
        old: "        for (const side of ['attacker', 'defender']) if (this.cardOwed(state, side)) return side;\n        return null;",
        new: "        for (const side of ['defender', 'attacker']) if (this.cardOwed(state, side)) return side;\n        return null;",
        why: "шаг выбора называет первым защитника, а не атакующего",
    },
    {
        check: "simul-2", file: "js/fs/rules/CombatRules.js",
        old: "        turn.setStep(awaited ? 'choose-' + awaited : 'reveal');",
        new: "        turn.setStep('reveal');",
        why: "после первой карты бой сразу вскрывает карты, не дождавшись второй",
    },
    {
        check: "simul-2", file: "js/fs/rules/CombatRules.js",
        old: "                else turn.setStep(CombatCards.of(c).anyStaged ? 'reveal' : 'damage-attacker');",
        new: "                else turn.setStep('damage-attacker');",
        why: "карта, лежащая на столе при пустых руках, не вскрывается: шаг идёт к урону",
    },
    {
        check: "simul-2", file: "js/fs/core/FSCombatCards.js",
        old: "        return !!this.staged(side) || !!(this.combat.chosen && this.combat.chosen[side] === true);",
        new: "        return !!this.staged(side);",
        why: "в виде соперника не видно, что карта лежит (остался только флаг)",
    },
    {
        check: "simul-2", file: "js/fs/core/FSCombatCards.js",
        old: "        return !!this.staged(side) || !!(this.combat.chosen && this.combat.chosen[side] === true);",
        new: "        return !!(this.combat.chosen && this.combat.chosen[side] === true);",
        why: "на сервере карта на столе не считается положенной",
    },
    {
        check: "simul-2", file: "js/fs/rules/CoreRules.js",
        old: "            if (!out.includes(p.seat) && this.canAct(state, p.seat)) out.push(p.seat);",
        new: "            if (false) out.push(p.seat);",
        why: "сервер не видит второго, кто может действовать сейчас",
    },
    {
        check: "simul-4", file: "js/fs/rules/CoreRules.js",
        old: "        return !!side && this.engine.cardOwed(state, side);",
        new: "        return false;",
        why: "выбирающий карту не вправе действовать, если шаг называет не его",
    },
    {
        check: "simul-4", file: "js/fs/bot/FSBot.js",
        old: "        return FS_RULES.canAct(view, this.seat);",
        new: "        return FSBot.activeSeat(view) === this.seat;",
        why: "бот ждёт, пока шаг назовёт его сторону",
    },
    {
        check: "simul-4", file: "js/fs/bot/FSBot.js",
        old: "            const side = CombatSides.sideOf(c, seat);\n            if (!side || CombatCards.of(c).laid(side)) return null;",
        new: "            const side = sideOf(step);\n            if (CombatSides.seatOf(c, side) !== seat) return null;",
        why: "бот выбирает карту только на шаге своей стороны",
    },
    {
        check: "simul-3", file: "js/fs/rules/CombatRules.js",
        old: "                for (const hs of ['attacker', 'defender']) {\n                    if (!CombatHooks.of(c).ask('playHook', hs)) continue;",
        new: "                for (const hs of ['attacker']) {\n                    if (!CombatHooks.of(c).ask('playHook', hs)) continue;",
        why: "защитника не спрашивают о плане при выборе карты",
    },
    {
        check: "card-tok-2", file: "js/fs/effects/ask/FSPlaceAsks.js",
        old: "        const units = effects.unitsOf(R, state, target, combat, { includeReinforcements: true });\n        if (!units.length) return null;\n        return { question: { kind: 'units', who: effects.askerOf(step, target, seat), op: 'retreat'",
        new: "        const units = effects.unitsOf(R, state, target, combat, {});\n        if (!units.length) return null;\n        return { question: { kind: 'units', who: effects.askerOf(step, target, seat), op: 'retreat'",
        why: "жетон подкрепления не предлагается среди тех, кто может отступить по карте",
    },
    {
        check: "card-tok-2", file: "js/fs/effects/ask/FSDiceAsks.js",
        old: "        const units = effects.unitsOf(R, state, foeSeat, combat, { includeReinforcements: true });\n        if (!units.length) return null;\n        step.stage = 'asked';",
        new: "        const units = effects.unitsOf(R, state, foeSeat, combat, {});\n        if (!units.length) return null;\n        step.stage = 'asked';",
        why: "противнику с одними жетонами отступление не предлагают: жетон — не отряд",
    },
    {
        check: "card-tok-2", file: "js/fs/effects/FSMoveSteps.js",
        old: "        if ((u ? u.seat : slot.seat) !== target) return { ok: false, error: 'Выберите отряд из предложенных.' };",
        new: "        if (false) return { ok: false, error: 'Выберите отряд из предложенных.' };",
        why: "по сети можно отвести чужой отряд или чужой жетон: ответ не сверяется с владельцем",
    },
    {
        check: "card-tok-2", file: "js/fs/effects/FSMoveSteps.js",
        old: "                if (!CombatTokens.of(combat).moveAway(slot.side, slot.index)) return null;",
        new: "                if (!R.destroyReinforcementToken(state, slot.side, slot.index, false)) return null;",
        why: "отступивший жетон просто исчезает: он должен стоять на столе до конца боя",
    },
    {
        check: "card-tok-2", file: "js/fs/effects/FSMoveSteps.js",
        old: "                if (slot) R.destroyReinforcementToken(state, slot.side, slot.index, true);\n                else R.destroyUnit(state, u);",
        new: "                if (slot) CombatTokens.of(combat).moveAway(slot.side, slot.index);\n                else R.destroyUnit(state, u);",
        why: "жетону некуда отступать, а он не уничтожен, а лишь «ушёл» из боя",
    },
    {
        check: "card-tok-2", file: "js/fs/effects/FSMoveSteps.js",
        old: "R.retreatTargets(state, owner, slot ? slot.def : undefined) : [];",
        new: "R.retreatTargets(state, owner) : [];",
        why: "последний жетон стороны не находит, куда отступать, и гибнет",
    },
    {
        check: "card-tok-2", file: "js/fs/rules/CombatRules.js",
        old: "        const ground = defs.length ? defs[0].type === 'ground' : (token ? token.type === 'ground' : true);",
        new: "        const ground = defs.length ? defs[0].type === 'ground' : true;",
        why: "жетон-корабль последний в космическом бою ищет мир, а не пустоту",
    },
    {
        check: "card-tok-2", file: "js/fs/FSEffects.js",
        old: "            out[0].then = [pay];",
        new: "            out[0].then = [pay].concat(pay.then);\n            pay.then = [];",
        why: "восстановление отступившего отряда не ждёт оплаты: отряд встаёт, даже если кубик не потрачен",
    },
    {
        check: "card-tok-2", file: "js/fs/effects/FSMoveSteps.js",
        old: "        const slot = !u && inCombat ? effects.tokenSlot(R, state, combat, (answer.units || [])[0]) : null;",
        new: "        const slot = null;",
        why: "жетон по ответу не находится: отступает кто-то другой или никто",
    },
];

const args = process.argv.slice(2);
const filter = args.find(a => !a.startsWith('--')) || '';
const LIST = args.includes('--list');
const paint = (code, text) => code + text + '\x1b[0m';

const rows = filter ? TABLE.filter(m => (m.check + ' ' + m.why).toLowerCase().includes(filter.toLowerCase())) : TABLE;
if (LIST) {
    for (const m of rows) console.log([m.check, m.file, m.why].join(' | '));
    process.exit(0);
}

/** Прогон одной проверки аудита: сколько строк с FAIL и что именно упало. */
function run(check) {
    let out = '';
    try {
        out = execFileSync('node', ['tools/fs-audit.mjs', check], { cwd: ROOT, encoding: 'utf8', timeout: 600000 });
    } catch (e) {
        out = (e.stdout || '') + (e.stderr || '');
    }
    const plain = out.replace(/\x1b\[[0-9;]*m/g, '');
    if (/Провалено: 0 из/.test(plain) && /0 провалов/.test(plain)) return { failed: [] };
    const failed = plain.split('\n').filter(l => /^\s+FAIL/.test(l)).map(l => l.trim().replace(/^FAIL\s*/, ''));
    // Проверка, которая не нашлась по фильтру, ничего не доказывает.
    if (!failed.length && !/проверок, 0 провалов|проверок, 0 провалов/.test(plain)) {
        if (/0 проверок/.test(plain)) return { failed: ['ни одна проверка не выбрана фильтром'] };
    }
    return { failed };
}

console.log('\x1b[1m  Мутации проверок правил: сломанное правило обязано покраснеть\x1b[0m');

const survivors = [];
let killed = 0;
for (const m of rows) {
    const file = path.join(ROOT, m.file);
    const original = fs.readFileSync(file, 'utf8');
    const at = original.split(m.old).length - 1;
    if (at !== 1) {
        console.log('  ' + paint('\x1b[31m', 'якорь') + '  ' + m.check + ' — строка встречается ' + at + ' раз(а), нужна ровно одна');
        survivors.push({ ...m, why2: 'якорь' });
        continue;
    }
    fs.writeFileSync(file, original.replace(m.old, m.new));
    let res;
    try {
        res = run(m.check);
    } finally {
        fs.writeFileSync(file, original);
    }
    if (res.failed.length) {
        killed++;
        console.log('  ' + paint('\x1b[32m', 'ловит') + '  ' + m.check
            + ' — ' + res.failed[0].slice(0, 100));
    } else {
        console.log('  ' + paint('\x1b[31m', 'выжила') + ' ' + m.check + ' — ' + m.why);
        survivors.push(m);
    }
}

// Чистый прогон обязан быть зелёным, иначе «поймано» ничего не значит.
const clean = run('');
console.log('  ' + (clean.failed.length ? paint('\x1b[31m', 'красно') : paint('\x1b[32m', 'зелено'))
    + ' аудит без мутаций');
if (clean.failed.length) survivors.push({ check: '—', why: 'чистый прогон красный' });

console.log('\n  Мутаций: ' + rows.length + ', поймано: ' + killed + ', выжило: ' + survivors.length);
if (survivors.length) {
    for (const s of survivors) console.log('    — ' + s.check + ': ' + s.why);
    process.exit(1);
}
