// FSCombatSides.js — who is who in a battle.
//
// A battle always has two sides, and the whole game speaks of them by name:
// «attacker» and «defender». The seat numbers behind those names live in
// `state.combat`, and every layer — the rules, the effect interpreter, the
// board view and the panel — has to translate one into the other. The same
// two lines (`seat === c.attacker ? 'attacker' : 'defender'` and its mirror)
// were written in more than fifty places; a battle that named its sides
// differently would have needed fifty fixes. They live here now.
//
// A side is the allies of a team: `combat.attacker` and `combat.defender` are the
// FIGHTERS — the seats that lay the cards and answer the questions — and
// `combat.allies` lists every seat of each fighter's team, so a unit of an ally
// belongs to the side of the fighter without any other change in the rules.

const CombatSides = {
    ATTACKER: 'attacker',
    DEFENDER: 'defender',

    /** Is this string one of the two sides? */
    isSide(value) {
        return value === CombatSides.ATTACKER || value === CombatSides.DEFENDER;
    },

    /** The side of a seat in the battle: attacker, defender, or null for a bystander. An ally fights on the side of his team. */
    sideOf(combat, seat) {
        if (!combat || seat === null || seat === undefined) return null;
        if (seat === combat.attacker) return CombatSides.ATTACKER;
        if (seat === combat.defender) return CombatSides.DEFENDER;
        const allies = combat.allies;
        if (allies) {
            if ((allies.attacker || []).includes(seat)) return CombatSides.ATTACKER;
            if ((allies.defender || []).includes(seat)) return CombatSides.DEFENDER;
        }
        return null;
    },

    /** Is this seat the fighter of its side: the one who lays the cards and answers? */
    isFighter(combat, seat) {
        return !!combat && seat !== null && seat !== undefined
            && (seat === combat.attacker || seat === combat.defender);
    },

    /**
     * The fighter of the side the seat stands on: the key of everything a card
     * of that side wrote down (health, no-route, retreat plans). The seat itself
     * when the battle does not name it.
     */
    fighterOf(combat, seat) {
        const side = CombatSides.sideOf(combat, seat);
        if (!side) return seat;
        return side === CombatSides.ATTACKER ? combat.attacker : combat.defender;
    },

    /** Every seat of a side: the fighter first, then his allies. */
    seatsOf(combat, side) {
        if (!combat) return [];
        const fighter = side === CombatSides.ATTACKER ? combat.attacker : combat.defender;
        const list = (combat.allies && combat.allies[side === CombatSides.ATTACKER ? 'attacker' : 'defender']) || [];
        return [fighter].concat(list.filter(s => s !== fighter));
    },

    /** The other side. Anything that is not the attacker is treated as the defender. */
    foe(side) {
        return side === CombatSides.ATTACKER ? CombatSides.DEFENDER : CombatSides.ATTACKER;
    },

    /** The seat that plays a side. */
    seatOf(combat, side) {
        if (!combat) return null;
        return side === CombatSides.ATTACKER ? combat.attacker : combat.defender;
    },

    /** The seat that plays the other side of `seat`. */
    foeSeat(combat, seat) {
        if (!combat) return null;
        return CombatSides.sideOf(combat, seat) === CombatSides.ATTACKER ? combat.defender : combat.attacker;
    },

    /**
     * The side a step belongs to: the steps are named after it
     * (reinforce-attacker, choose-defender, damage-attacker). A step without
     * a side in its name belongs to the defender.
     */
    sideFromStep(step) {
        // How a step names its side is the turn's question: one place answers it.
        return CombatTurn.sideOfStep(step);
    },

    /** The step of the damage of a side: the panel and the rules name them alike. */
    damageStep(side) {
        return 'damage-' + (side === CombatSides.ATTACKER ? CombatSides.ATTACKER : CombatSides.DEFENDER);
    },
};
