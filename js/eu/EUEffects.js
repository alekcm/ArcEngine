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
        'Influence': { field: 'influence', kind: 'area' },
        'Claim': { field: 'claim', kind: 'area' },
        'Alliance': { field: 'alliance', kind: 'realm' },
        'Royal Marriage': { field: 'marriage', kind: 'realm' },
        // V16 (§14): Unrest sits on a Town of the printed Area, and Rebel Units
        // stand in it. Both need an Area, and a sentence that names none is
        // refused — the same rule as Influence.
        'Unrest': { field: 'unrest', kind: 'area' },
        'Rebel Units': { field: 'rebelUnits', kind: 'area' },
        // V17 (§18.1, §19.1): the Emperor's Authority, a Cardinal of the Curia.
        'Imperial Authority': { field: 'authority', kind: 'empire' },
        'Cardinal': { field: 'cardinal', kind: 'curia' },
        'Cardinals': { field: 'cardinal', kind: 'curia' },
    },

    /**
     * Printed symbols that this reader will NOT move, and why. Influence needs an
     * Area the sentence often does not name; a token is placed, not counted, and a
     * made-up Area would be a guess. It is refused with this reason, in the open.
     */
    EXCLUDED: {},

    /** Verbs of a sentence that this reader knows, and the sign they carry. */
    VERBS: {
        gain: 1, gains: 1, gaining: 1,
        add: 1, adds: 1, adding: 1,
        pay: -1, pays: -1,
        lose: -1, loses: -1, losing: -1,
        remove: -1, removes: -1,
        // §18.1 prints its own verbs: "Increase [Imperial Authority] by 1".
        increase: 1, increases: 1, raise: 1, raises: 1,
        reduce: -1, reduces: -1, decrease: -1, decreases: -1,
    },

    /** Words that make a sentence conditional, a choice or a repeat. */
    NOT_SIMPLE: /\b(may|might|choose|either|or|instead|unless|for each|per |equal|all other|every|other PR|other PRs|the PR with|in order to|to recruit|to develop|then)\b/i,

    /**
     * A printed fact about two Realms that is not a number: "›Poland Declares War on
     * ›Teutonic Order", "›Bohemia enters a [Royal Marriage] with ›Hungary". These are
     * the card's own words about the table, so they are read as steps of their own —
     * never guessed from "or", "may" or a list of Realms.
     * @returns {{steps:Array<any>, error?:string}|null} null when it is not such a fact
     */
    fact(sentence) {
        const raw = String(sentence).replace(/\*\*/g, '').trim();
        // A card may print the consequence of the War in brackets — "(any Truce or
        // [Alliance] is removed)". That is not a condition on the War, it is what
        // happens to a Truce and an Alliance, so it is read as part of the fact.
        const brackets = /\(([^)]*)\)/g;
        let note = '';
        const bare = raw.replace(brackets, (all, inner) => { note += ' ' + inner; return ' '; }).trim();
        // "then" and "must" in front of the verb are the card's sequence, not a
        // condition: they are dropped before the conditional words are looked for.
        const flat = bare.replace(/\b(?:then|must|also|first|thereafter|immediately)\b/gi, ' ').trim();
        if (EUEffects.NOT_SIMPLE.exec(flat)) return null;     // a condition, not a fact
        const pair = (a, b) => {
            const first = EUEffects.realmKey(a);
            const second = EUEffects.realmKey(b);
            if (!first || !second || first === second) return null;
            return { first, second };
        };
        // "›Poland Declares War on ›Teutonic Order." — the name is whatever precedes
        // the printed verb, and the card ends the sentence with a full stop.
        // "… then Declares War on ›Norway" and "must Declare War on ›Austria" carry a
        // word in front of the verb that is not part of the Realm's name ("then",
        // "must", "also", "first"). The verb is what marks the War, so whatever
        // stands in front of it is dropped from the name — never used as one.
        const lead = /^(?:then|and|also|first|thereafter|immediately|must|may|now|is to)\b[\s,]*/i;
        // /i makes "Declares" match "declare" as well, so "must Declare War on" needs
        // no second pattern — only the name in front of it has to lose its verbs.
        const war = /^›?([^\[\]]+?)\s+(?:(?:then|must|also|first)\s+)?Declares?\s+War\s+on\s+›?([^\[\]().]+?)\s*(?:[.(]|$)/i.exec(bare);
        if (war) {
            // "›Bohemia rejects Leopold I and must Declare War on ›Austria" — the
            // actor is the first Realm of the clause, not the whole clause.
            const actorName = war[1].replace(lead, '')
                .replace(/\s+\b(rejects?|accepts?|may|must|gains?|loses?|then|and)\b.*$/i, '');
            const names = pair(actorName, war[2]);
            if (!names) return null;
            const step = { who: names.first, target: names.second, field: 'war',
                amount: 1, printed: raw, fact: true };
            if (/\bTruce\b/i.test(note)) step.unTruce = true;
            if (/\[Alliance\]/i.test(note)) step.unAlliance = true;
            return { steps: [step] };
        }
        const marriage = /^›?([^\[\]]+?)\s+(?:(?:then|must|also)\s+)?enters?\s+an?\s+\[Royal Marriage\]\s+with\s+›?([^\[\]().]+?)\s*(?:\.|$)/i.exec(bare);
        if (marriage) {
            const names = pair(marriage[1].replace(lead, ''), marriage[2]);
            if (!names) return null;
            return { steps: [{ who: names.first, field: 'marriage', realm: names.second,
                amount: 1, printed: raw, fact: true }] };
        }
        return null;
    },

    /**
     * The last clause of a sentence when it names a Realm of its own: "›Aragon gains
     * 1 [Prestige], and 2 [Diplomatic Power] or 3 [Influence] in CASTILE, and enters a
     * [Royal Marriage] with ›Castile". The printed clause after the final comma is
     * read as its own sentence — the reader never guesses what the earlier half
     * meant, it just stops letting one half hide the other.
     * @returns {string} the clause, or the whole sentence when there is none
     */
    tailClause(sentence) {
        const raw = String(sentence).replace(/\*\*/g, '').trim();
        const parts = raw.split(/,\s+(?=(?:and|then)\s+›?[A-Z])/);
        return parts.length > 1 ? parts[parts.length - 1] : raw;
    },

    /** The sentences of one Event, both its top text and the option it took. */
    sentences(text) {
        // A dot is not always the end of a sentence: "C. ITALY", "N. MOROCCO" and
        // "St. Gallen" are printed with one. Those dots are protected before the
        // split and restored after it, so a sentence keeps its Area's name.
        const marks = [];
        const guarded = String(text || '').replace(/\b([A-Z]|St|Mt|Ft)\.(?=\s[A-Z])/g, (all) => {
            marks.push(all);
            return '\u0000' + (marks.length - 1) + '\u0001';
        });
        const parts = guarded
            .split(/(?<=[.!?])\s+/)
            .map(s => s.replace(/\u0000(\d+)\u0001/g, (all, i) => marks[Number(i)]).trim())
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
        // An order with no subject is the card actor's order (§16.3). §18.1 prints
        // its own verbs ("Increase/Reduce [Imperial Authority] by 1"), so they count
        // as orders too — the step itself decides whose counter it moves.
        if (/^(gain|gains|pay|pays|lose|loses|remove|removes|add|adds|increase|increases|reduce|reduces|decrease|decreases|raise|raises)\b/i.test(text)) {
            return { who: 'you' };
        }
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
        // "any" / "all" in front of a symbol is still one token: there is one
        // Alliance with a Realm, and losing it means losing that one. "Add" is a
        // verb without a subject ("Add 2 Unrest in LEON"), so it carries the same
        // sign as "gain" (§14.1: the token goes face-up).
        const re = /\b(gain|gains|gaining|add|adds|adding|pay|pays|lose|loses|losing|remove|removes)\s+(?:(\d+|a|an|one|any|all)\s+)?\[([^\]]+)\]/gi;
        // §18.1 prints the number AFTER the symbol: "Increase [Imperial Authority]
        // by 1". One more pattern, because the word order is the card's, not ours.
        const reBy = /\b(increase|increases|raise|raises|reduce|reduces|decrease|decreases)\s+\[([^\]]+)\]\s+by\s+(\d+)/gi;
        let m;
        while ((m = reBy.exec(text))) {
            const resource = EUEffects.resourceOf(m[2]);
            if (!resource) return { steps: [], error: 'значок [' + m[2] + '] этой игрой ещё не двигается' };
            if (resource.excluded) return { steps: [], error: resource.excluded };
            const sign = EUEffects.VERBS[m[1].toLowerCase()];
            if (!sign) return { steps: [], error: 'глагол «' + m[1] + '» не читается' };
            const step = { who: actor.who, field: resource.field, resource: resource.name,
                kind: resource.kind, amount: sign * Number(m[3]), printed: m[0] };
            steps.push(step);
        }
        while ((m = re.exec(text))) {
            const resource = EUEffects.resourceOf(m[3]);
            if (resource && resource.excluded) return { steps: [], error: resource.excluded };
            if (!resource) return { steps: [], error: 'значок [' + m[3] + '] этой игрой ещё не двигается' };
            const sign = EUEffects.VERBS[m[1].toLowerCase()];
            if (!sign) return { steps: [], error: 'глагол «' + m[1] + '» не читается' };
            const amount = EUEffects.amountOf(m[2]);
            if (amount === null) return { steps: [], error: 'число не читается: «' + (m[2] || '') + '»' };
            // A Claim is a token the event gives one of: "a [Claim]" is one Claim,
            // whatever the symbol says it is worth to a neighbour.
            if (resource.name === 'Claim' && m[2] === undefined) {
                const area = EUEffects.areaAfter(text, m.index + m[0].length);
                if (!area) return { steps: [], error: 'не сказано, в какую область' };
                steps.push({ who: actor.who, field: 'claim', resource: 'Claim', kind: 'area',
                    amount: sign * 1, printed: m[0], area });
                continue;
            }
            const step = { who: actor.who, field: resource.field, resource: resource.name,
                kind: resource.kind, amount: sign * amount, printed: m[0] };
            // A token is placed somewhere the sentence names: an Area for Influence
            // and a Claim, a Realm for an Alliance and a Royal Marriage. A sentence
            // that names none of them is refused, not guessed.
            if (resource.kind === 'area') {
                const area = EUEffects.areaAfter(text, m.index + m[0].length);
                if (!area) return { steps: [], error: 'не сказано, в какую область' };
                step.area = area;
            }
            if (resource.kind === 'realm') {
                // "an [Alliance] with ›France" names the partner right after the
                // symbol; "an [Alliance] and a [Royal Marriage] with ›France" names
                // it once, at the end, and the first token shares it.
                const realm = EUEffects.realmAfter(text, m.index + m[0].length)
                    || EUEffects.realmAfter(text, text.search(/\bwith\b/i));
                if (!realm) return { steps: [], error: 'не сказано, с какой державой' };
                step.realm = realm;
            }
            // One sentence may place several tokens ("… and a [Claim] in LOMBARD
            // and an [Alliance] with ›France"). After the first, look for the next
            // symbol of the same sentence and read its own place.
            if (resource.kind === 'area' || resource.kind === 'realm') {
                steps.push(step);
                let next = re.lastIndex;
                while (next < text.length) {
                    const more = /\[(Influence|Claims?|Alliances?|Royal Marriages?|Unrest|Rebel Units)\]\s*(?:in|on|to|into|with)\s+(?:a\s+|an\s+|the\s+)?(?:›)?([A-Z][A-Za-zÀ-Þ .&’'-]{1,40})/.exec(text.slice(next));
                    if (!more) break;
                    const field = EUEffects.resourceOf(more[1]);
                    const place = more[2].replace(/\s+(and|or|but|with|then)\b.*$/, '').replace(/[.,;:]$/, '').trim();
                    // The second symbol of a list carries its own count when the card
                    // prints one ("Add 2 [Unrest] and 3 [Rebel Units] in LEON").
                    const counted = /(\d+)\s+$/.exec(text.slice(0, next + more.index));
                    const extra = { who: actor.who, field: field.field, resource: field.name, kind: field.kind,
                        amount: (step.amount > 0 ? 1 : -1) * (counted ? Number(counted[1]) : 1),
                        printed: more[0] };
                    if (field.kind === 'area') {
                        // The Area is printed once, at the end of the list: read it
                        // from the sentence, the same way the first symbol did.
                        extra.area = place.match(/^[A-ZÀ-Þ][A-ZÀ-Þ0-9 .&’'-]*[A-ZÀ-Þ0-9]/)
                            ? place : EUEffects.areaAfter(text, next + more.index + more[0].length) || place;
                    } else extra.realm = place.replace(/^›/, '');
                    steps.push(extra);
                    next = next + more.index + more[0].length;
                    re.lastIndex = next;
                }
                continue;
            }
            steps.push(step);
            // "… and a [Claim] in PRUSSIA" — a token that shares the verb and the
            // sign of the step before it, joined by "and" or a comma. It is read
            // only when it prints its own place, so nothing is guessed.
            const rest = text.slice(m.index + m[0].length);
            const joined = /^\s*(?:,\s*)?and\s+(?:a|an|one|(\d+))\s*\[(Influence|Claims?|Alliances?|Royal Marriages?)\]/i.exec(rest);
            if (joined) {
                const field = EUEffects.resourceOf(joined[2]);
                const place = EUEffects.areaAfter(rest, joined[0].length)
                    || EUEffects.realmAfter(rest, joined[0].length);
                if (field && place && !steps.some(x => x.field === field.field)) {
                    const extra = { who: actor.who, field: field.field, resource: field.name,
                        kind: field.kind, amount: sign * (joined[1] ? Number(joined[1]) : 1),
                        printed: joined[0].trim() };
                    if (field.kind === 'area') extra.area = place; else extra.realm = place;
                    steps.push(extra);
                }
            }
        }
        if (!steps.length) return { steps: [], error: 'предложение не двигает ни одного числа' };
        // A token the sentence prints but the reader did not turn into a step is a
        // hidden gap: the panel would promise a part of the sentence only. The
        // verb may be one this reader does not know ("enters a [Royal Marriage]"),
        // and that is said out loud, not dropped.
        const token = /\[(Influence|Claims?|Alliances?|Royal Marriages?)\]/gi;
        let t;
        while ((t = token.exec(text))) {
            const field = EUEffects.resourceOf(t[1]);
            if (!field) continue;
            if (!steps.some(s => s.field === field.field)) {
                return { steps: [], error: 'не сказано, как двигать [' + t[1] + '] в этом предложении' };
            }
        }
        return { steps };
    },

    /**
     * The Area a token goes to, right after the symbol: "… [Influence] in NAPLES
     * or C. ITALY" -> "NAPLES". Only the first of a list is taken — "or" is a
     * choice, and a choice is not read here.
     * @returns {string|null} the Area as printed, without its note
     */
    areaAfter(text, from) {
        const rest = String(text).slice(from);
        // "in NAPLES or C. ITALY", "in a ›Hungarian Area", "in LOMBARDY." — a printed
        // Area name is in capitals, so the first capitalised run is the Area; a
        // lowercase one ("Hungarian Area") is a description, a refusal.
        const head = /^\s*(?:in|on|to|into)\s+(?:a\s+|an\s+|the\s+|any\s+|one\s+)?(?<area>[A-ZÀ-Þ][A-ZÀ-Þ0-9 .&’-]*[A-ZÀ-Þ0-9]|[A-ZÀ-Þ])/;
        let m = head.exec(rest);
        if (!m) {
            // "Add 2 [Unrest] and 3 [Rebel Units] in LEON": the Area stands after the
            // whole list, not right after the first symbol. Look for it once, in the
            // same sentence, and only in capitals — a lower-case "in an Area" is a
            // description, and stays a refusal.
            m = /\s(?:in|on|to|into)\s+(?:a\s+|an\s+|the\s+)?(?<area>[A-ZÀ-Þ][A-ZÀ-Þ0-9 .&’-]*[A-ZÀ-Þ0-9]|[A-ZÀ-Þ])/.exec(rest);
        }
        if (!m) return null;
        const area = m.groups.area.trim().replace(/\s+/g, ' ').replace(/[.,;:]$/, '');
        return area.length > 1 ? area : null;
    },

    /** The Realm a token goes with: "an [Alliance] with ›Castile" -> "Castile". */
    realmAfter(text, from) {
        const rest = String(text).slice(from);
        const m = /^\s*(?:with|to|and|of)\s+(?:a\s+|an\s+|the\s+)?(?:›)?(?<realm>[A-Z][A-Za-z’'-]+(?:\s+[A-Z][A-Za-z’'-]+)?(?:\s+[A-Z][A-Za-z’'-]+)?)/.exec(rest);
        return m ? m.groups.realm.trim() : null;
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
        // "lose any [Alliance] with ›France" — one token, the one there is.
        if (text === 'any' || text === 'all') return 1;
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
                // A printed fact about two Realms is read before the actor: the
                // sentence has two subjects, so "whose step is this" is the wrong
                // question and would refuse a sentence the card states plainly.
                const fact = EUEffects.fact(sentence)
                    || EUEffects.fact(EUEffects.tailClause(sentence));
                if (fact) {
                    // A War may be between two Realms with no seat (§13): the card
                    // states it, and both are in the game's own realm table.
                    const inGame = id => (realmNames && realmNames[id])
                        || (typeof EUNpr !== 'undefined' && !!EUNpr.realmById(String(id)));
                    const known = fact.steps.every(s => inGame(s.who)
                        && (s.field === 'war' ? inGame(s.target) : inGame(s.realm)));
                    if (!known) {
                        refused.push({ sentence, why: 'держава «' + fact.steps[0].who + '» или «'
                            + (fact.steps[0].target || fact.steps[0].realm) + '» не за столом' });
                        continue;
                    }
                    for (const step of fact.steps) steps.push(step);
                    continue;
                }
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
