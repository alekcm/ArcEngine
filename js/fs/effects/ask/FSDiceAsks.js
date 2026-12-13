// FSDiceAsks.js — вопросы шага: кубики.
//
// Одна группа веток бывшего switch в FS_EFFECTS.step(), который решает,
// ЧТО шаг спросит у игрока. Тело каждого шага перенесено дословно;
// окружение — параметр effects и рамка шага f (FSStepContext).

class DiceAsks {
    static ops = ['rerollStrikeDice', 'gainStrikeDie', 'foePayFork', 'foeRetreatOffer', 'destroyFoeUnlessPays', 'stealMostDie', 'gainDie', 'loseDie', 'rerollDie', 'spendDie', 'flipDie', 'rerollValue', 'stealDie', 'convertFoeDice', 'setDie', 'loseDieIfMore', 'rerollAll', 'moveUnitToCombatForDice'];

    static rerollStrikeDice(effects, f) {
        const plan = f.state.order && StrikePlan.of(f.state.order).planned;
        if (!plan || !plan.pool || !plan.pool.length) return null;
        const options = plan.pool.map((die, i) => die == null ? -1 : i).filter(i => i >= 0);
        return { question: { kind: 'dice', who: f.seat, op: 'rerollStrikeDice',
            diceSource: 'strike', options, n: options.length, multi: true, any: true, strictDice: true,
            text: 'Какие кубики орбитального удара перебросить? Можно не выбирать ни одного.' } };
    }

    static gainStrikeDie(effects, f) {
        const plan = f.state.order && StrikePlan.of(f.state.order).planned;
        if (!plan || plan.pool.length >= f.R.DICE_MAX) return null;
        return { question: { kind: 'choice', who: f.seat, op: 'gainStrikeDie',
            options: ['Кубик атаки', 'Кубик обороны', 'Кубик морали'],
            text: 'Какой кубик получить для этого удара?' } };
    }

    static stealMostDie(effects, f) {
        const { seat, step, combat, inCombat, side } = f;
        // «противник теряет 1 `att. cube`, 1 `def. cube` или 1 `morale
        // cube` — в зависимости от того, чего больше всего. Если
        // одинаково, выбираете Вы. Затем получите … того же»
        // («Аколыты-гибриды»).
        if (!inCombat) return null;
        const foe = CombatSides.foe(side);
        const kinds = step.kinds || ['att', 'def', 'morale'];
        const turn = CombatTurn.of(combat);
        const counts = {};
        for (const k of kinds) counts[k] = turn.count(foe, k);
        const have = kinds.filter(k => counts[k] > 0);
        if (!have.length) return null;
        if (!step.kind) {
            const max = Math.max.apply(null, have.map(k => counts[k]));
            const top = have.filter(k => counts[k] === max);
            if (top.length > 1) {
                // «Если одинаково, выбираете Вы». The answer is the INDEX of the
                // option: the step remembers which kinds were offered.
                step.tied = top;
                return {
                    question: {
                        kind: 'choice', who: seat, op: 'stealMostDie',
                        options: top.map(k => ({ op: 'stealMostDie', kind: k, kinds: kinds, gain: step.gain, text: effects.kindName(k) })),
                        text: 'Какой кубик отнять у противника?',
                    },
                };
            }
            step.kind = top[0];
        }
        // One printed ability — one permission: the owner has already said «Применить»
        // to the ability this step belongs to, and the kind is counted, not chosen — the
        // cube is taken at once, with no second «Отнять у противника …?».
        if (step.asked) return effects.apply(f.R, f.state, seat, step, {}, f.ctx);
        return { question: { kind: 'yesno', who: seat, op: 'stealMostDie', kind2: step.kind, text: 'Отнять у противника ' + effects.kindName(step.kind) + '?' } };
    }

    static gainDie(effects, f) {
        const { R, state, seat, step, ctx, combat, inCombat, side, foe } = f;
        // `count` is shared with the other combat effects: it includes matching
        // reinforcement tokens, deduplicates levels and respects battle scope.
        const n = effects.count(R, state, seat, step, ctx);
        if (!inCombat) {
            // «Во время этого орбитального удара получите 1 `any cube`»
            // («Набег жнецов»): the cube of the strike is rolled, and only
            // its `att` face adds a hit to the strike.
            if (state.order && PhasePlan.of(state.order).is('strike') && OrderContext.of(state.order).isSeat(seat)) {
                let bonus = 0;
                const faces = [];
                const strike = StrikePlan.of(state.order);
                const room = Math.max(0, R.DICE_MAX - strike.dice.length);
                for (let i = 0; i < Math.min(n, room); i++) {
                    const face = step.kind === 'any' ? R.rollDice(state, 1)[0] : step.kind;
                    if (face === 'att') bonus += 1;
                    faces.push(face);
                }
                // The cube the card gave is a cube of the player: the
                // payment of «Разведка генокрадов» may spend it.
                strike.addDice(faces).addBonus(bonus);
                if (faces.length) R.log(state, seat, state.players[seat].name + ' получает кубик для удара с орбиты'
                    + (bonus ? ': он выпал на атаку.' : ': он не выпал на атаку.'));
                else R.log(state, seat, 'Больше восьми кубиков при орбитальном ударе быть не может.');
            }
            return null;
        }
        // The condition of the text: "if the opponent has a die of this kind".
        if (step.onlyIfFoeHas) {
            const s2 = CombatSides.foe(side);
            if (!(CombatTurn.of(combat).indexOf(s2, step.onlyIfFoeHas) >= 0)) return null;
        }
        // «… для того, чтобы получить 1 `any cube`» (the opponent's
        // branch of «Соблазны Хаоса»): the die belongs to the OTHER side.
        const dSide = step.who === 'foe'
            ? (CombatSides.foe(side)) : side;
        // No more than DICE_MAX dice in a combat: a card that gives a
        // die past the limit simply adds nothing.
        const turn = CombatTurn.of(combat);
        const got = Math.min(n, turn.room(dSide));
        for (let i = 0; i < got; i++) {
            if (step.kind === 'any') {
                // A rolled die is written down for the halves that count
                // «выброшенные во время применения общих способностей этой
                // карты» («Благословленное наступление»).
                const face = R.rollDice(state, 1)[0];
                turn.add(dSide, face);
                effects.noteRoll(combat, dSide, face);
            } else {
                turn.add(dSide, step.kind);
            }
        }
        R.log(state, seat, (step.who === 'foe' ? 'Противник получает '
            : state.players[seat].name + ' получает ') + got + ' кубик(ов)'
            + (step.kind !== 'any' ? ' ' + effects.kindName(step.kind) : '') + '.'
            + (got < n ? ' Больше восьми кубиков быть не может.' : ''));
        return null;
    }

    static loseDie(effects, f) {
        const { R, state, seat, step, ctx, combat, inCombat, side } = f;
        if (!inCombat) return null;
        // «затем вы теряете 3 ваших кубика» («Взгляд без глаз»): the loss of
        // the owner's own dice when the text names them (`who: 'me'`).
        const s2 = step.who === 'me' ? side : CombatSides.foe(side);
        const turn = CombatTurn.of(combat);
        // «потерять 1 `att. cube` или 1 `morale cube`» («Стойкость духа»): the
        // dice of any listed kind are offered, the loser picks among them.
        const kinds = Array.isArray(step.kinds) && step.kinds.length ? step.kinds : [step.kind];
        const anyKind = kinds.includes('any');
        const options = turn.slots(s2, d => anyKind || kinds.includes(d));
        if (!options.length) return null;
        // «за каждый потраченный куб» («Божественное благословение»): the
        // count of the loss follows what the card has just counted.
        const want = step.per ? effects.count(R, state, seat, step, ctx) : step.n;
        const n = Math.min(want, options.length);
        // «за каждого уничтоженного Гвардейца» — nobody died, nobody loses dice.
        if (n <= 0) return null;
        // The dice of one kind are alike and a loss of all that is possible is
        // not a choice either: the engine takes them itself, without a question.
        if ((!anyKind && kinds.length === 1) || n >= options.length) {
            const gone = options.slice(0, n);
            for (const i of gone) turn.take(s2, i);
            R.log(state, seat, (s2 === side ? 'Вы теряете ' : 'Противник теряет ') + n
                + ' кубик(ов)' + (!anyKind && kinds.length === 1 ? ' ' + effects.kindName(step.kind) : '') + '.');
            return null;
        }
        return { question: { kind: 'dice', who: effects.seatOf(combat, s2), diceSide: s2, op: 'loseDie', n, options,
            kind2: anyKind || kinds.length > 1 ? 'any' : step.kind, kinds, text: 'Какие кубики теряются?' } };
    }

    static rerollDie(effects, f) {
        const { R, state, seat, step, ctx, combat, inCombat, side } = f;
        if (!inCombat) return null;
        const s2 = effects.diceSideOf(combat, side, step);
        // The text may name a union of kinds: «перебросьте 2 `def. cube`
        // и/или `morale cube`» — the dice of any listed kind are offered.
        const kinds = Array.isArray(step.kinds) && step.kinds.length ? step.kinds : [step.kind];
        const fits = d => kinds.includes('any') || kinds.includes(d);
        const turn = CombatTurn.of(combat);
        const options = turn.slots(s2, fits);
        if (!options.length) return null;
        if (step.all) {
            // All the dice of the kind are rerolled.
            for (const i of options) {
                const face = R.rollDice(state, 1)[0];
                turn.put(s2, i, face);
                effects.noteRoll(combat, s2, face);
            }
            R.log(state, seat, state.players[seat].name + ' перебрасывает кубики.');
            return null;
        }
        const want = effects.count(R, state, seat, step, ctx);
        if (want <= 0) return null;
        const required = effects.diceStepSelectionMode(step) === true;
        return { question: { kind: 'dice', who: effects.diceAsker(combat, side, step), diceSide: s2,
            op: 'rerollDie', n: Math.min(want, options.length), options, kind2: step.kind, kinds,
            required, any: !required, multi: !required,
            text: required ? 'Какие кубики перебросить?' : 'Какие кубики перебросить? Можно выбрать меньше или ни одного.' } };
    }

    // «Если противник не потратит 1 `morale cube`, получите 3 `def. token`»:
    // the question goes to HIS seat, and the first stage is marked here — the
    // executor acts only on the answer.
    static foePayFork(effects, f) {
        const { step, combat, inCombat, side } = f;
        if (!inCombat || step.stage) return null;
        const foeSide = CombatSides.foe(side);
        const foeSeat = CombatSides.seatOf(combat, foeSide);
        if (foeSeat === null || foeSeat === undefined) return null;
        const kinds = Array.isArray(step.kinds) && step.kinds.length ? step.kinds : ['any'];
        const options = CombatTurn.of(combat)
            .slots(foeSide, d => kinds.includes('any') || kinds.includes(d));
        const need = step.n || 1;
        if (!options.length) {
            // Nothing to pay with: the second half of the card happens at once.
            return step.then && step.then.length ? { replace: step.then.slice() } : null;
        }
        step.stage = 'dice';
        step.options = options;
        return { question: {
            kind: 'dice', who: foeSeat, diceSide: foeSide, op: 'foePayFork',
            n: Math.min(need, options.length), options, any: true,
            text: 'Потратить ' + need + ' кубик(а) или принять эффект?',
        } };
    }

    // «Ваш противник может отступить 1 своим юнитом»: his own yes-or-no, and his
    // own choice of the unit. The passage on the refusal waits for the answer.
    static foeRetreatOffer(effects, f) {
        const { R, state, step, combat, inCombat, side } = f;
        if (!inCombat || step.stage) return null;
        const foeSide = CombatSides.foe(side);
        const foeSeat = CombatSides.seatOf(combat, foeSide);
        if (foeSeat === null || foeSeat === undefined) return null;
        // The foe's reinforcement tokens are units he may retreat with, too.
        const units = effects.unitsOf(R, state, foeSeat, combat, { includeReinforcements: true });
        if (!units.length) return null;
        step.stage = 'asked';
        return { question: {
            kind: 'yesno', who: foeSeat, op: 'foeRetreatOffer',
            text: 'Отступить одним своим отрядом?',
        } };
    }

    // «Уничтожьте его, если противник не потратит количество кубиков, равное
    // командному уровню этого отряда»: the victim is chosen first, the price
    // follows from it, and the cubes are asked of the owner of the victim.
    static destroyFoeUnlessPays(effects, f) {
        const { R, state, seat, step, combat, inCombat, side } = f;
        if (!inCombat || step.stage) return null;
        const foeSide = CombatSides.foe(side);
        const foeSeat = CombatSides.seatOf(combat, foeSide);
        if (foeSeat === null || foeSeat === undefined) return null;
        // «вынудить вашего противника выбрать и деморализовать 1 свой отряд.
        // Он может избежать этого эффекта, если потратит количество кубов,
        // равное боевой мощи выбранного отряда» («Убийственная ловкость»):
        // the same bargain over a rout, the victim named by its owner.
        const routing = step.action === 'route';
        const units = effects.unitsOf(R, state, foeSeat, combat, routing ? { includeReinforcements: false } : {});
        if (!units.length) return null;
        step.stage = 'victim';
        const asker = step.chooser === 'foe' ? foeSeat : seat;
        return { question: {
            kind: 'units', who: asker, op: 'destroyFoeUnlessPays',
            n: 1, options: units.map(u => u.id),
            text: routing ? 'Какой отряд деморализовать?' : 'Какой отряд противника уничтожить?',
        } };
    }

    static spendDie(effects, f) {
        const { R, state, seat, step, ctx, combat, inCombat, side } = f;
        if (!inCombat) return null;
        const s2 = effects.diceSideOf(combat, side, step);
        // A step may cover a union of cube kinds («тратится def. или morale»):
        // one spend of one die of ANY listed kind resolves the card.
        const kinds = Array.isArray(step.kinds) && step.kinds.length ? step.kinds : [step.kind];
        const turn = CombatTurn.of(combat);
        const match = d => kinds.includes('any') || kinds.includes(d);
        const options = turn.slots(s2, match);
        // «за каждого недеморализованного Воина или Корабля-Улья
        // потратьте 1 кубик» («Выводок воинов», другая редакция): one
        // cube for every unit the card counts.
        const want0 = step.per ? effects.count(R, state, seat, step, ctx) : step.n;
        if (!options.length) {
            // «Потратьте любое количество `morale cube`» («Величие роя»):
            // zero is a legal answer, so the card goes on.
            if (step.any) return null;
            // «Потратьте … чтобы …» — a payment that cannot be made
            // buys nothing: the rest of the ability does not happen.
            R.log(state, seat, state.players[seat].name + ' нечем оплатить: «'
                + String(step.ability || '').slice(0, 60) + '» не выполняется.');
            return step.pick ? { stop: true } : null;
        }
        if (step.all) {
            // All the dice of the kind are spent: they lie on the
            // ground, spent in place — never spliced out, so the
            // remaining dice keep their identity.
            for (const i of options) turn.take(s2, i);
            R.log(state, seat, state.players[seat].name + ' тратит кубики.');
            return null;
        }
        return {
            question: {
                kind: 'dice', who: effects.diceAsker(combat, side, step), diceSide: s2,
                op: 'spendDie', n: Math.max(1, Math.min(want0, options.length)), options,
                kind2: step.kind, kinds, strictDice: !!step.strictDice,
                // «Потратьте любое количество `morale cube`»: the count
                // is free, so fewer dice than offered may be chosen.
                any: !!step.any,
                text: step.any ? 'Какие кубики потратить? (любое количество)' : 'Какие кубики потратить?',
            },
        };
    }

    static flipDie(effects, f) {
        const { R, state, seat, step, combat, inCombat, side } = f;
        if (!inCombat) {
            // «Вы можете перевернуть 1 из своих `morale cube` на `att.
            // cube`» во время орбитального удара («Маскированная
            // бомбардировка»): the cube of the strike is a hit. The turn is
            // paid by a cube of the named kind — a strike without one has
            // nothing to turn, and the sentence gives nothing.
            if (state.order && PhasePlan.of(state.order).is('strike') && OrderContext.of(state.order).isSeat(seat)) {
                const plan = StrikePlan.of(state.order);
                const kind = step.kind === 'any' ? null : step.kind;
                const at = plan.dice.findIndex(f => !kind || f === kind);
                if (at < 0) {
                    R.log(state, seat, state.players[seat].name + ': нечего обращать в атаку — в ударе нет кубика «'
                        + fsFaceName(kind || 'any') + '».');
                    return null;
                }
                const faces = plan.dice.slice();
                faces[at] = step.to || 'att';
                plan.setDice(faces);
                R.log(state, seat, state.players[seat].name + ' обращает кубик удара в атаку.');
            }
            return null;
        }
        const s2 = effects.diceSideOf(combat, side, step);
        const turn = CombatTurn.of(combat);
        const options = turn.slots(s2, d => step.kind === 'any' || d === step.kind);
        if (!options.length) return null;
        if (step.all) {
            for (const i of options) turn.put(s2, i, step.to);
            return null;
        }
        return { question: { kind: 'dice', who: effects.diceAsker(combat, side, step), diceSide: s2,
            op: 'flipDie', n: Math.min(step.n, options.length), options, kind2: step.kind,
            any: !!step.any, multi: !!step.multi, strictDice: !!step.strictDice,
            text: 'Какие кубики перевернуть на ' + fsFaceName(step.to) + '?' } };
    }

    static rerollValue(effects, f) {
        const { step, combat, inCombat, side } = f;
        if (!inCombat) return null;
        const s2 = effects.diceSideOf(combat, side, step);
        // «Перебросьте все ваши кубики одного типа» («Огонь и
        // продвижение»): the choice is a FACE, not a die index.
        const options = CombatTurn.of(combat).faces(s2);
        if (!options.length) return null;
        return { question: { kind: 'face', who: effects.diceAsker(combat, side, step), diceSide: s2, op: 'rerollValue', options, text: 'Какое значение кубиков перебросить?' } };
    }

    static stealDie(effects, f) {
        const { combat, inCombat, side } = f;
        if (!inCombat) return null;
        const s2 = CombatSides.foe(side);
        const options = CombatTurn.of(combat).slots(s2);
        if (!options.length) return null;
        return { question: { kind: 'dice', who: effects.seatOf(combat, s2), diceSide: s2, op: 'stealDie', options, text: 'Какой кубик сбросить?' } };
    }

    static convertFoeDice(effects, f) {
        const { step, combat, inCombat, side } = f;
        if (!inCombat) return null;
        const s2 = CombatSides.foe(side);
        const faces = CombatTurn.of(combat).faces(s2);
        if (!faces.length) return null;
        return { question: { kind: 'face', who: effects.seatOf(combat, s2), diceSide: s2, op: 'convertFoeDice', options: faces, n: step.n || 2, text: 'Какие кубики сконвертировать?' } };
    }

    static setDie(effects, f) {
        const { R, state, seat, step, ctx, combat, inCombat, side } = f;
        if (!inCombat) return null;
        const s2 = effects.diceSideOf(combat, side, step);
        const options = CombatTurn.of(combat).slots(s2);
        if (!options.length) return null;
        // «за каждого недеморализованного воина или крейсер переверните
        // 1 ваш кубик» — one flip per unit, each to any side.
        if (step.left === undefined) {
            const total = step.per ? effects.count(R, state, seat, step, ctx) : (step.n || 1);
            step.left = Math.max(0, total);
        }
        if (!step.left) return null;
        return { question: { kind: 'diceFace', who: effects.diceAsker(combat, side, step), diceSide: s2, op: 'setDie', n: 1, left: step.left, options, text: 'Какой кубик перевернуть и на какую грань? (' + step.left + ')' } };
    }

    static loseDieIfMore(effects, f) {
        const { R, state, seat, step, combat, inCombat, side } = f;
        if (!inCombat) return null;
        const s2 = CombatSides.foe(side);
        const mine = effects.countCubes(R, state, seat, combat, 'morale');
        const theirs = effects.countCubes(R, state, effects.seatOf(combat, s2), combat, 'morale');
        if (theirs <= mine) return null;
        const turn = CombatTurn.of(combat);
        const at = turn.indexOf(s2, step.kind || 'morale');
        if (at < 0) return null;
        turn.take(s2, at);
        R.log(state, seat, 'Противник теряет кубик морали.');
        return null;
    }

    static rerollAll(effects, f) {
        const { R, state, seat, combat, inCombat } = f;
        if (!inCombat) return null;
        // Both sides roll all of their unspent dice again: the spent
        // stay spent, where they lie.
        const turn = CombatTurn.of(combat);
        for (const s2 of ['attacker', 'defender']) {
            turn.dice(s2).forEach((d, i) => { if (d !== null && d !== undefined) turn.put(s2, i, R.rollDice(state, 1)[0]); });
        }
        R.log(state, seat, 'Все кубики перебрасываются.');
        return null;
    }

    static moveUnitToCombatForDice(effects, f) {
        const { R, state, seat, combat, inCombat } = f;
        if (!inCombat) return null;
        const field = BattleField.of(combat);
        const around = (R.areasAround ? R.areasAround(state, field.system, field.pos) : []) || [];
        const ids = new Set(around.map(a => a.system + ':' + a.pos));
        // The unit comes «в эту область»: a ground unit joins a fight on a
        // world, a ship a fight in the void — the other kind has no place there.
        const world = effects.areaWorld(state, field.system, field.pos);
        /** @type {any[]} */
        const list = state.units.filter(u => u.seat === seat && !u.routed
            && ids.has(u.system + ':' + u.area)
            && ((R.unitOf(state, u) || {}).type !== 'ship') === world).map(u => u.id);
        if (!list.length) return null;
        return { question: {
            kind: 'units', who: seat, op: 'moveUnitToCombatForDice', n: 1,
            options: list, text: 'Какой отряд переместить в эту область?',
        } };
    }
}
