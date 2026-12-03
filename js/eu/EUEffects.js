// EUEffects.js — what an Event's printed sentence does to the table (§16).
//
// Why a separate file: the sentences of 192 Event cards are PRINTED ENGLISH, and
// the game must not pretend they took effect when they did not. Here the text is
// read into small steps — "You gain 2 [Diplomatic Power]" -> +2 Diplomatic Power
// for the card's actor — and every sentence the reader cannot turn into a step is
// handed back with its reason, so the screen can print it as unplayed instead of
// silently dropping it.
//
// Two things make a sentence unreadable as a step, and both are kept, not hidden:
//   * a verb this reader does not know ("flip", "Develop", "reject");
//   * a condition or a choice inside the sentence ("may", "if", "for each").
// Such a sentence is not lost: the Event stays playable, the text stays on the
// card, and the log says how many of its sentences were left to the table.
//
// Pure: nothing is written here. The numbers are the ones printed on the card.
/** @satisfies {Record<string, any>} */
const EUEffects = {
    /**
     * The resources an Event sentence may move and the field each lives in.
     * A step is `{ who, field, amount, printed }`; `who` is 'you' or a Realm id.
     */
    RESOURCES: {
        'Ducats': { field: 'ducats', kind: 'money' },
        'Administrative Power': { field: 'adm', kind: 'power' },
        'Diplomatic Power': { field: 'dip', kind: 'power' },
        'Military Power': { field: 'mil', kind: 'power' },
        'Prestige': { field: 'prestige', kind: 'track' },
        'Stability': { field: 'stability', kind: 'track' },
        'Manpower': { field: 'manpower', kind: 'pool' },
    },

    /**
     * Printed symbols that this reader will NOT move, and why. Influence needs an
     * Area the sentence often does not name; a token is placed, not counted, and a
     * made-up Area would be a guess. It is refused with this reason, in the open.
     */
    EXCLUDED: {
        'Influence': 'влияние ставится в напечатанную область, а предложение её не называет',
        'Unrest': 'беспокойство ставится в провинцию, а предложение её не называет',
        'Rebel Units': 'повстанцы ставятся в область, а предложение её не называет',
    },

    /** Verbs of a sentence that this reader knows, and the sign they carry. */
    VERBS: {
        gain: 1, gains: 1, gaining: 1,
        pay: -1, pays: -1,
        lose: -1, loses: -1, losing: -1,
        remove: -1, removes: -1,
    },

    /** Words that make a sentence conditional, a choice or a repeat. */
    NOT_SIMPLE: /\b(may|might|choose|either|instead|unless|for each|per |equal|all other|every|other PR|other PRs|the PR with|in order to|to research|to recruit|to develop|then)\b/i,

    /** The sentences of one Event, both its top text and the option it took. */
    sentences(text) {
        const parts = String(text || '')
            .split(/(?<=[.!?])\s+/)
            .map(s => s.trim())
            .filter(Boolean);
        // "… 2 [Influence] in NAPLES or C. ITALY." — a full stop inside a printed
        // Area name splits a sentence in two. A fragment in capitals with no verb is
        // the rest of the sentence before it, not a sentence of its own.
        const out = [];
        for (const part of parts) {
            const bare = part.replace(/[^A-Za-z ]/g, '');
            const capsOnly = bare.replace(/\s/g, '') === bare.replace(/\s/g, '').toUpperCase();
            const noVerb = !/\b(gain|gains|pay|pays|lose|loses|remove|removes|add)\b/i.test(part);
            if (out.length && capsOnly && noVerb && part.split(/\s+/).length <= 3) {
                out[out.length - 1] = out[out.length - 1] + ' ' + part;
            } else out.push(part);
        }
        return out;
    },

    /**
     * Whose numbers a sentence moves. "You" is the card's actor; a sentence that
     * names a Realm ("›Aragon loses …") is about that Realm; a sentence about
     * "All Opponents" is about somebody this reader does not know — a refusal,
     * not a guess.
     * @returns {{who?:string, error?:string}}
     */
    actorOf(sentence, realmNames) {
        const text = String(sentence).replace(/\*\*/g, '');
        // "›Aragon loses …", "Scotland may …", "›Aragonese [Towns] …" — the name of a
        // Realm in front of a verb; the verb itself only picks the actor, it is
        // read again below.
        const named = /›([A-Z][^,.;:]*?)\s+(?:gains?|loses?|pays?|may|must|is|are|has|have|adds?)\b/.exec(text)
            || /^([A-Z][A-Za-z' .]{2,}?)\s+(?:gains?|loses?|pays?|may|must)\b/.exec(text);
        // "You gain …" looks like a named Realm; it is the pronoun, not a name.
        if (named && /^(you|they|it|he|she|we|each|all|every|any|opponents?|players?)$/i.test(named[1].trim())) {
            if (/\b(you|your)\b/i.test(text)) return { who: 'you' };
        } else if (named) {
            const key = EUEffects.realmKey(named[1]);
            if (!realmNames || !realmNames[key]) return { error: 'держава «' + named[1].trim() + '» не за столом' };
            return { who: key };
        }
        if (/\b(you|your)\b/i.test(text)) return { who: 'you' };
        if (/\b(all|each|any|every|opponents?|players?)\b/i.test(text)) return { error: 'эффект касается не одной державы' };
        // "Pay 3 [Ducats].", "Gain 1 [Stability].": an order without a subject is
        // the card's actor's order — §16.3, "the word you refers to the Active
        // Player or to the player required to make an A/B-choice".
        if (/^(gain|gains|pay|pays|lose|loses|remove|removes|add)\b/i.test(text)) return { who: 'you' };
        return { error: 'в предложении не сказано, к кому оно относится' };
    },

    /**
     * A Realm name as printed ("Aragon", "›Aragon", "Teutonic Order") -> the id
     * the mats use.
     */
    realmKey(name) {
        return String(name).toLowerCase()
            .replace(/^›/, '')
            .replace(/\*+/g, '')
            .replace(/[’']/g, '')
            .trim()
            .replace(/\s+/g, '-')
            .replace(/[^a-z0-9-]/g, '');
    },

    /**
     * Read one sentence into steps; a sentence that cannot become steps is
     * refused with its reason.
     * @returns {{steps:Array<{who:string, field:string, resource:string, kind:string, amount:number, printed:string}>, error?:string}}
     */
    steps(sentence, actor) {
        const text = String(sentence).replace(/\*\*/g, '').trim();
        const conditional = EUEffects.NOT_SIMPLE.exec(text);
        if (conditional) return { steps: [], error: 'условие или выбор в предложении: «' + conditional[1].trim() + '»' };
        const steps = [];
        // "You gain 2 [Diplomatic Power]", "lose 1 [Stability]", "pay 5 [Ducats]".
        const re = /\b(gain|gains|gaining|pay|pays|lose|loses|losing|remove|removes)\s+(?:(\d+|a|an|one)\s+)?\[([^\]]+)\]/gi;
        let m;
        while ((m = re.exec(text))) {
            const resource = EUEffects.resourceOf(m[3]);
            if (resource && resource.excluded) return { steps: [], error: resource.excluded };
            if (!resource) return { steps: [], error: 'значок [' + m[3] + '] этой игрой ещё не двигается' };
            const sign = EUEffects.VERBS[m[1].toLowerCase()];
            if (!sign) return { steps: [], error: 'глагол «' + m[1] + '» не читается' };
            const amount = EUEffects.amountOf(m[2]);
            if (amount === null) return { steps: [], error: 'число не читается: «' + (m[2] || '') + '»' };
            steps.push({ who: actor.who, field: resource.field, resource: resource.name,
                kind: resource.kind, amount: sign * amount, printed: m[0] });
        }
        if (!steps.length) return { steps: [], error: 'предложение не двигает ни одного числа' };
        return { steps };
    },

    /** "Ducats" / "[Ducats]" / "Ducat" -> the resource record. */
    resourceOf(raw) {
        const name = String(raw).replace(/[[\]]/g, '').trim().replace(/s$/, '').toLowerCase();
        for (const [key, value] of Object.entries(EUEffects.RESOURCES)) {
            if (key.toLowerCase().replace(/s$/, '') === name) {
                return { name: key, field: value.field, kind: value.kind };
            }
        }
        for (const [key, why] of Object.entries(EUEffects.EXCLUDED)) {
            if (key.toLowerCase().replace(/s$/, '') === name) return { excluded: why, name: key };
        }
        return null;
    },

    /** "2", "a", "one" -> 2, 1, 1; anything else -> null (a refusal). */
    amountOf(raw) {
        const text = String(raw || '').trim().toLowerCase();
        if (!text) return 1;
        if (text === 'a' || text === 'an' || text === 'one') return 1;
        const n = Number(text);
        return Number.isFinite(n) ? n : null;
    },

    /**
     * The whole text of one played Event -> steps and refusals.
     * @param {any} card the Event as the data prints it
     * @param {string} option the A/B key the player took, '' for a card without one
     * @param {Record<string, boolean>} realmNames the Realms of the table, by id
     */
    read(card, option, realmNames) {
        const parts = [];
        if (card && card.text) parts.push(card.text);
        const taken = card && (card.options || []).find(o => (o.key || o.choice) === option || o.choice === option);
        if (taken && taken.text) parts.push(taken.text);
        const steps = [];
        const refused = [];
        for (const part of parts) {
            for (const sentence of EUEffects.sentences(part)) {
                const actor = EUEffects.actorOf(sentence, realmNames);
                if (actor.error) { refused.push({ sentence, why: actor.error }); continue; }
                const read = EUEffects.steps(sentence, actor);
                if (read.error) { refused.push({ sentence, why: read.error }); continue; }
                for (const step of read.steps) {
                    if (!steps.some(s => s.who === step.who && s.field === step.field
                        && s.amount === step.amount && s.printed === step.printed)) steps.push(step);
                }
            }
        }
        return { steps, refused };
    },
};
