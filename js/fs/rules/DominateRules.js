// FSRulesDominate.js — the dominate order: the assets of the friendly worlds,
// the prosperity tokens and the ability of the faction.

class DominateRules {
    /** @param {any} engine the rules facade (FSRules.js) */
    constructor(engine) {
        this.engine = engine;
    }

    dominate(state, seat, systemId) {
        const p = state.players[seat];
        const tally = OrderTally.of(state.order);
        const sys = this.engine.system(state, systemId);
        // «Развертывание (в 1 области), Продвижение (перемещение из 1 области)
        // или Доминирование (сбор активов из 1 мира …)» («Департаменто
        // муниторум»): the nested order is limited to one world.
        if (OrderContext.of(state.order).nested) {
            PhasePlan.of(state.order).set('dominate');
            tally.setAbility(this.engine.factionAbilityText(state, seat));
            /** @type {any} */
            const res = this.dominateOneWorld(state, seat, systemId);
            if (res && res.pending) return res;
            return { ok: true };
        }
        const gained = [];
        // A coalition gathers once for the whole team: the worlds of both players of it, each
        // world one time, into the common stock.
        const worlds = this.engine.board(state).teamWorlds(seat).filter(w => w.system === systemId);
        for (const area of sys.areas) {
            if (!area.world) continue;
            if (!worlds.some(w => w.pos === area.pos)) continue;
            for (const asset of area.world.assets) {
                if (asset === 'prosperity') {
                    // The player chooses the token.
                    gained.push('prosperity');
                    tally.addProsperity(1);
                } else if (this.engine.player(state, seat).addAsset(asset, 1)) {
                    gained.push(asset);
                }
            }
        }
        tally.setGained(gained);
        if (gained.length) {
            this.engine.log(state, seat, p.name + ' получил ресурсы: ' + gained.join(', ') + '.');
        }
        // The faction ability is resolved by the player (it is a card-like text).
        PhasePlan.of(state.order).set('dominate');
        tally.setAbility(this.engine.factionAbilityText(state, seat));
    }

    /**
     * «Доминирование (сбор активов из 1 мира …)» — «Департаменто муниторум»:
     * вложенный приказ собирает активы ровно одного мира активной системы.
     * Мир называет игрок: миров с ресурсами может быть несколько, и «сбор со
     * всех» — это уже другой приказ.
     */
    dominateOneWorld(state, seat, systemId) {
        const worlds = this.engine.board(state).teamWorlds(seat)
            .filter(a => a.system === systemId);
        if (!worlds.length) return null;
        if (worlds.length === 1) return this.gatherWorld(state, seat, worlds[0]);
        // The question belongs to the order that asked it: an answer after the
        // order is over has nothing to apply (Question).
        Question.of(state).ask({
            seat, kind: 'order',
            question: {
                kind: 'areas', who: seat, op: 'dominateWorld',
                options: worlds.map(a => ({ system: a.system, pos: a.pos })),
                text: 'С какого мира собрать активы?',
            },
            ctx: { dominateWorld: { seat, systemId } },
        });
        return { pending: true };
    }

    /** The assets of one world: the same counts the full order uses. */
    gatherWorld(state, seat, area) {
        const tally = OrderTally.of(state.order);
        const gained = [];
        const sys = this.engine.system(state, area.system);
        const a = sys && sys.areas.find(x => x.pos === area.pos);
        if (!a || !a.world) return null;
        for (const asset of a.world.assets || []) {
            if (asset === 'prosperity') {
                gained.push('prosperity');
                tally.addProsperity(1);
            } else if (this.engine.player(state, seat).addAsset(asset, 1)) {
                gained.push(asset);
            }
        }
        tally.setGained(gained);
        if (gained.length) {
            this.engine.log(state, seat, state.players[seat].name
                + ' собирает активы мира ' + a.world.name + ': ' + gained.join(', ') + '.');
        }
        return gained;
    }

    cmdTakeProsperity(state, seat, cmd) {
        const order = this.engine.orderFor(state, seat, 'dominate');
        if (!order) return { ok: false, error: 'Сейчас не приказ доминирования.' };
        const tally = OrderTally.of(order);
        if (!tally.prosperity) return { ok: false, error: 'Нет жетонов процветания.' };
        const asset = cmd.asset;
        if (!['forge', 'cache', 'reinforcement'].includes(asset)) return { ok: false, error: 'Неизвестный ресурс.' };
        const p = state.players[seat];
        const player = this.engine.player(state, seat);
        if (!player.hasRoomFor(asset)) return { ok: false, error: 'У вас уже ' + player.assetLimit(asset) + ' таких жетонов.' };
        player.addAsset(asset, 1);
        tally.spendProsperity();
        this.engine.log(state, seat, p.name + ' взял жетон процветания: ' + this.engine.assetName(asset) + '.');
        return { ok: true };
    }

    takeProsperityLeft(state, seat) {
        const order = state.order;
        const tally = OrderTally.of(order);
        if (!tally || !tally.prosperity) return;
        const p = state.players[seat];
        while (tally.prosperity > 0) {
            const player = this.engine.player(state, seat);
            const free = player.freeAssetKinds();
            if (!free.length) break;    // every asset is at its limit
            player.addAsset(free[0], 1);
            tally.spendProsperity();
            this.engine.log(state, seat, p.name + ' берёт за жетон процветания: ' + this.engine.assetName(free[0]) + '.');
        }
        tally.clearProsperity();
    }

    cmdFinishDominate(state, seat, cmd = {}) {
        const order = this.engine.orderFor(state, seat, 'dominate');
        if (!order) return { ok: false, error: 'Нечего заканчивать.' };
        if (Question.of(state).waiting) return { ok: false, error: 'Сначала ответьте на вопрос способности.' };
        // Both players of a coalition team press «finish»: the ability (or the end of the
        // order) happens only when both have pressed. The ability is used only when both
        // chose it — a single «skip» press leaves it unused. The answer to «whose ability»
        // resumes the order through here with `resumed: true`: the presses are already in.
        const resumed = !!cmd.resumed;
        let skip = !!cmd.skip;
        if (!resumed) {
            const skipBy = order.skipBy = Array.isArray(order.skipBy) ? order.skipBy : [];
            if (cmd.skip) { if (!skipBy.includes(seat)) skipBy.push(seat); }
            else { const at = skipBy.indexOf(seat); if (at >= 0) skipBy.splice(at, 1); }
            if (!this.engine.pressFinished(state, seat, order)) {
                this.engine.log(state, seat, state.players[seat].name + ' завершает приказ: ждём союзника.');
                return { ok: true, waiting: true };
            }
            skip = order.skipBy.length > 0;
            order.skipBy = [];
            OrderContext.of(order).clearFinished();
        }
        // A moved factory has already used the ability. The player may play its
        // follow-up upgrade before closing the order, but cannot move it again.
        if (OrderTally.of(order).abilityResolved) {
            this.engine.finishOrder(state, seat);
            return { ok: true };
        }
        // «способность фракции играет тот из двоих, кого назовёт первый игрок команды»:
        // a coalition team has two abilities to choose from.
        let player = seat;
        const teams = Teams.of(state);
        if (teams.coalition && !skip) {
            const tally = OrderTally.of(order);
            if (tally.abilitySeat === null) {
                const able = teams.members(seat).filter(s => this.abilitySteps(state, s).length);
                if (able.length > 1) {
                    const first = teams.firstOf(seat);
                    Question.of(state).ask({
                        seat, answerSeat: first, kind: 'order',
                        question: {
                            kind: 'choice', who: first, op: 'dominateAbility',
                            options: able.map(s => state.players[s].name + ': ' + this.engine.factionAbilityText(state, s)),
                            text: 'Чью способность фракции играем? Решает первый игрок команды.',
                        },
                        ctx: { dominateAbility: { seats: able } },
                    });
                    return { ok: true, pending: true };
                }
                if (able.length === 1) tally.setAbilitySeat(able[0]);
            }
            if (tally.abilitySeat !== null) player = tally.abilitySeat;
        }
        // The ability of the faction: the text is the rule.
        const steps = this.abilitySteps(state, player);
        // A faction ability is a permission, not a duty: the player may leave
        // it alone («you may ...»).
        if (steps.length && !skip) {
            // The order is over when the effect of the ability is done.
            OrderTally.of(order).setFinishesAfterEffect();
            this.engine.runEffects(state, player, steps, { kind: 'ability', ctx: null });
            return { ok: true, pending: true };
        }
        this.engine.finishOrder(state, seat);
        return { ok: true };
    }

    /** The steps of the dominate ability of the faction this seat plays. */
    abilitySteps(state, seat) {
        const faction = this.engine.faction(state, seat);
        const text = faction && faction.ability ? faction.ability.text : '';
        return typeof FS_EFFECTS.abilityFor === 'function'
            ? FS_EFFECTS.abilityFor(faction)
            : FS_EFFECTS.parse(text || '', { kind: 'ability', faction: state.players[seat].faction });
    }

}
