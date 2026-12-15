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
// The longest printed NAME a pattern may read: a layout bound, not a rule of the
// game — it keeps a name from swallowing the rest of a sentence.
const NAME_LEN = '30';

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
        // "place 2 [Influence] in an Area adjacent to your Realm" — a token, not a
        // count: the same sign as gain.
        place: 1, places: 1, placing: 1,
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
        // "may discard up to 3 Milestones …": an arithmetic order, not a fact about
        // two Realms — read here so its own line is not turned into a refusal.
        const paper = /^(?:and\s+)?(?:may\s+)?discard\s+up\s+to\s+(\d+)\s+Milestones\s+and(?:\/or)?\s+unpicked\s+non-Basic\s+Ideas\b/i.exec(flat);
        if (paper) {
            return { steps: [{ who: 'you', field: 'deadPaper', kind: 'choice',
                amount: Number(paper[1]), printed: raw }] };
        }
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
        const marriage = /^›?([^\[\]]+?)\s+(?:(?:then|must|also)\s+)?(?:enters?|gets?|gains?)\s+an?\s+\[Royal Marriage\]\s+with\s+›?([^\[\]().]+?)\s*(?:\.|$)/i.exec(bare);
        if (marriage) {
            const names = pair(marriage[1].replace(lead, ''), marriage[2]);
            if (!names) return null;
            return { steps: [{ who: names.first, field: 'marriage', realm: names.second,
                amount: 1, printed: raw, fact: true }] };
        }
        // "›France gets a [Claim] in LOMBARDY and an [Alliance] with ›Florence." — the
        // "gets" is the same verb as "gains", and each token prints its own place.
        if (/\bgets?\b/i.test(bare)) {
            const who = /^›?([^\[\]]+?)\s+(?:then\s+|also\s+)?gets?\b/i.exec(bare);
            const key = who ? EUEffects.realmKey(who[1].replace(lead, '')) : null;
            if (key) {
                const out = [];
                const tokens = /\[[^\]]+\]/g;
                let t;
                while ((t = tokens.exec(bare))) {
                    const res = EUEffects.resourceOf(t[0].replace(/[[\]]/g, ''));
                    if (!res) continue;
                    const after = bare.slice(t.index + t[0].length);
                    const step = { who: key, field: res.field, resource: res.name, kind: res.kind,
                        amount: 1, printed: t[0], fact: true };
                    if (res.kind === 'area') {
                        const area = /^\s+in\s+([A-ZÀ-Þ][A-ZÀ-Þ0-9 .&’'-]+)/.exec(after);
                        if (!area) return null;
                        step.area = area[1].replace(/\s+and\b.*$/, '').replace(/[.,;:]$/, '').trim();
                    } else if (res.kind === 'realm') {
                        const realm = new RegExp('^\\s+with\\s+›?([A-Z][A-Za-zÀ-Þ .&’\'-]{1,' + NAME_LEN + '})').exec(after);
                        if (!realm) return null;
                        step.realm = EUEffects.realmKey(realm[1].replace(/\s+and\b.*$/, '').replace(/[.,;:]$/, '').trim());
                    } else continue;
                    out.push(step);
                }
                if (out.length) return { steps: out };
            }
        }
        // "Existing [Alliances]/[Royal Marriages] in NAPLES remain." — a card note
        // that nothing is removed; it moves no number and is not a step.
        if (/^(?:existing|any)\b.*\bremain\b/i.test(bare)) return { steps: [] };
        // "One of these [Towns] must be your own." — a bound on the Towns the sentence
        // before it marked, not a number of its own.
        if (/^one\s+of\s+these\s+\[Towns\]\s+must\s+be\s+your\s+own\b/i.test(bare)) return { steps: [] };
        // "Then all players must choose:" is the card's lead-in to its own A/B
        // options: the choice is the option the player takes, not a step.
        if (/^(?:then\s+)?all\s+players\s+must\s+choose\b/i.test(bare)) return { steps: [] };
        // "›Hungary, if an NPR, Declares War on the [Town]/[Vassal token] Owners" —
        // a War whose target is not a Realm but the Owners of the Towns the card has
        // just marked: the step keeps the words, and `EURules` finds the Owners.
        const ownersWar = /^(?:then\s+|also\s+|and\s+)?›?([A-Z][A-Za-zÀ-Þ’' -]{1,30}?)\s*,\s*if\s+an?\s+NPR,\s*Declares?\s+War\s+on\s+the\s+\[Town\]\/\[Vassal token\]\s+Owners/i.exec(bare);
        if (ownersWar) {
            const who = EUEffects.realmKey(ownersWar[1]);
            if (!who) return null;
            return { steps: [{ who, field: 'warOnOwners', amount: 1, printed: raw,
                onlyNpr: true, area: null }] };
        }
        // "›Poland Declares War on ›Venice." — the war fact without "then/must".
        const justWar = /^›?([A-Z][^\[\]]+?)\s+Declares?\s+War\s+on\s+›?([^\[\]().]+?)\s*(?:[.(]|$)/i.exec(bare);
        if (justWar) {
            const names = pair(justWar[1].replace(lead, ''), justWar[2]);
            if (names) return { steps: [{ who: names.first, target: names.second, field: 'war',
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
        }).replace(/\b(max|min|no|etc|vs|approx)\./gi, (all) => {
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
            // A transcription note is not printed on the card and moves nothing:
            // it is dropped here, not turned into an effect the table must refuse.
            if (/^Примечание транскрипции/i.test(part.trim())) continue;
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
     * @returns {{who?:string, error?:string, pair?:string[], missing?:string[]}}
     */
    actorOf(sentence, realmNames, before) {
        const text = String(sentence).replace(/\*\*/g, '');
        // "›England must Exhaust 2 [Manpower] … They then gain 1 [Military Power]."
        // The pronoun continues the Realm the card named in the sentence before;
        // the caller hands that Realm over as `before`.
        if (/^\s*(?:they\s+both|they)\b/i.test(text) && before) {
            if (/^\s*they\s+both\b/i.test(text) && Array.isArray(before)) {
                return { who: 'both', pair: before };
            }
            if (!Array.isArray(before)) return { who: before };
        }
        // "All players lose 1 [Stability]." — the card speaks of the whole table,
        // not of one Realm. 'all' is every seat, 'others' every seat but the one
        // that played the card; `EURules.eventPlay` writes the step for each.
        const collective = /^\s*(all|each|every)\s+(other\s+)?players?\b/i.exec(text);
        if (collective) {
            // "All players with [Town] in this Area" — the card has just said which
            // Area ("Choose an Area adjacent to your Realm"), so the table is the
            // seats that hold a Town there, and `eventPlay` resolves them.
            if (/\bwith\s+\[Town\]/i.test(text) && /\bin\s+this\s+Area\b/i.test(text)) {
                return { who: 'townsIn' };
            }
            // Any other narrowing ("All players with the Protestant faith") is a
            // condition on the table this reader does not answer.
            if (/\bwith\b[^.]*\b(in|of)\b/i.test(text)) {
                return { error: 'эффект касается держав с условием на карте: «' + text.trim().slice(0, 60) + '»' };
            }
            return { who: collective[2] ? 'others' : 'all' };
        }
        // "›France and ›England gain 1 [Military Power]." — a shared verb and a
        // shared number: the step is written for each Realm of the pair, and a
        // Realm of the pair that is not at the table is refused by the caller.
        const pair = /^(?:›)?([A-Z][a-z][^,.;:]*?)\s+and\s+(?:›)?([A-Z][a-z][^,.;:]*?)\s+(?:both\s+)?(?:gains?|loses?|gets?|pays?|enters?|takes?|is|are|do|does)\b/.exec(text.trim());
        if (pair && !/^(they|you|it|he|she|we|each|all|every)\b/i.test(pair[1].trim())) {
            const one = EUEffects.realmKey(pair[1]);
            const two = EUEffects.realmKey(pair[2].replace(/\b(?:both|then|must|also)\b.*$/i, '').trim());
            // A shared verb between two Realms is a step for each of them; the ones
            // not at this table are named back to the caller by `eventPlay`.
            if (one && two) {
                const here = realmNames || {};
                return { who: here[one] && here[two] ? 'both' : 'both', pair: [one, two],
                    missing: [one, two].filter(id => !here[id]) };
            }
        }
        // "›Aragon loses …", "Scotland may …", "›Aragonese [Towns] …" — the name of a
        // Realm in front of a verb; the verb itself only picks the actor, it is
        // read again below.
        // A NAME is a short run of words: "›Crimea", "the ›Great Horde", "›France
        // and ›England" is two names and is handled before this. A run that carries
        // "and", "or", "if" or a pronoun is not one name.
        const NAME = "[A-Z][A-Za-zÀ-Þ'’.&-]*(?:\\s+(?:of\\s+|the\\s+)?[A-Z][A-Za-zÀ-Þ'’.&-]*){0,2}";
        // "They both gain 1 [Military Power]" — the pair the previous sentence named.
        if (/^\s*they\s+both\b/i.test(text) && realmNames && realmNames.thenBoth) {
            return { who: 'both', pair: realmNames.thenBoth };
        }
        // A pronoun in front of a verb is never a name.
        const PRO = /^(you|they|it|he|she|we|each|all|every|any|opponents?|players?|this|these|those|then)\b/i;
        const named = PRO.test(text.trim()) ? null
            : new RegExp("›(" + NAME + ")\\s+(?:gains?|loses?|pays?|may|must|is|are|has|have|adds?|enters?)", '')
            .exec(text)
            || new RegExp("^(" + NAME + ")\\s+(?:gains?|loses?|pays?|may|must|enters?)", '').exec(text);
        // "›England, if at Peace, may cede Maine …" — the Realm stands before the
        // comma; what follows it is the card's condition and order.
        const lead = new RegExp("^(?:›)?(" + NAME + "),\\s").exec(text);
        if (lead) {
            const key = EUEffects.realmKey(lead[1]);
            if (key && realmNames && realmNames[key]) return { who: key };
            if (key) return { error: 'держава «' + lead[1].trim() + '» не за столом' };
        }
        // "You gain …" looks like a named Realm; it is the pronoun, not a name.
        if (named && /^(you|they|it|he|she|we|each|all|every|any|opponents?|players?)$/i.test(named[1].trim())) {
            if (/\b(you|your)\b/i.test(text)) return { who: 'you' };
        } else if (named) {
            const key = EUEffects.realmKey(named[1]);
            if (!realmNames || !realmNames[key]) return { error: 'держава «' + named[1].trim() + '» не за столом' };
            return { who: key };
        }
        // "They then gain 1 [Military Power]" — the pronoun continues the Realm the
        // card named in the sentence before, which the caller passes as `then`.
        if (/^\s*(?:they|they\s+both)\b/i.test(text) && realmNames && realmNames.then) {
            if (/^\s*they\s+both\b/i.test(text) && realmNames.thenBoth) {
                return { who: 'both', pair: realmNames.thenBoth };
            }
            return { who: realmNames.then };
        }
        if (/\b(you|your)\b/i.test(text)) return { who: 'you' };
        if (/\b(all|each|any|every|opponents?|players?)\b/i.test(text)) return { error: 'эффект касается не одной державы' };
        // "Pay 3 [Ducats].", "Gain 1 [Stability].": an order without a subject is
        // the card's actor's order — §16.3, "the word you refers to the Active
        // Player or to the player required to make an A/B-choice".
        // An order with no subject is the card actor's order (§16.3). §18.1 prints
        // its own verbs ("Increase/Reduce [Imperial Authority] by 1"), so they count
        // as orders too — the step itself decides whose counter it moves.
        if (/^(gain|gains|pay|pays|lose|loses|remove|removes|add|adds|increase|increases|reduce|reduces|decrease|decreases|raise|raises|declare|declares|place|places|cede|cedes)\b/i.test(text)) {
            return { who: 'you' };
        }
        return { error: 'в предложении не сказано, к кому оно относится' };
    },

    /**
     * The first Realm a clause names, as the table spells it, or null. The names
     * are the Realm table of the game; a name that is not at the table is null.
     * @param {string} sentence
     * @param {Record<string, boolean>} realmNames
     * @returns {string|null}
     */
    realmIn(sentence, realmNames) {
        const matches = String(sentence || '').match(/›([A-Z][A-Za-z' .-]+?)(?=\s|[,.;:]|$)/g) || [];
        for (const m of matches) {
            const key = EUEffects.realmKey(m);
            if (realmNames && realmNames[key]) return key;
        }
        return null;
    },

    /**
     * A Realm name as printed ("Aragon", "›Aragon", "Teutonic Order") -> the id
     * the mats use.
     */
    realmKey(name) {
        const key = String(name).toLowerCase()
            .replace(/›/g, '')
            .replace(/\*+/g, '')
            .replace(/[’']/g, '')
            .replace(/\(.*?\)/g, '')
            .trim()
            .replace(/^the\s+/, '')
            .replace(/\s+/g, '-')
            .replace(/[^a-z-]/g, '')
            .replace(/-+/g, '-')
            .replace(/^-|-$/g, '');
        // "The Papal Controller", "The Owner of Granada", "Both", "Then" — a word
        // that is not the name of a Realm. Only a name the game knows is a Realm.
        if (!key) return '';
        if (typeof EUNpr !== 'undefined' && EUNpr.realms) {
            const known = EUNpr.realms().some(r => r.id === key);
            if (known) return key;
            // "Papal States" prints as "papal-states" already; a spelling the game
            // does not know is not a Realm, and the caller refuses it in the open.
            return '';
        }
        return key;
    },

    /**
     * Split a sentence into its printed branches (§16.3). A card that prints
     * "either A or B", "If X, do Y", or "may pay N to do Z" is a card with a
     * CHOICE on it, and a choice is arithmetic the table can take: the player (or
     * the bot) answers it, and the branch taken is the branch applied. This reader
     * names the branches; `EURules` decides which one is taken and applies it.
     *
     * Recognised shapes, and nothing else:
     *   "… either X or Y"        -> two alternatives, the second one optional
     *   "… X or Y" with two symbols -> two alternatives
     *   "If X, Y"                -> one conditional branch with its condition
     *   "You may pay N [Ducats] to Y" -> one optional branch with its price
     * @returns {{plain:string[], branches:Array<{kind:string, text:string, condition?:string, cost?:{amount:number,resource:string}}>}}
     */
    branches(sentence) {
        const raw = String(sentence || '').replace(/\*\*/g, '').trim();
        const out = { plain: [], branches: [] };
        // The leading condition: "If at Peace with them, gain a Truce, or pay 5
        // [Ducats] to gain an [Alliance] with them."
        const comma = (() => {
            let depth = 0;
            for (let i = 0; i < raw.length; i++) {
                const ch = raw[i];
                if (ch === '[') depth += 1;
                else if (ch === ']') depth = Math.max(0, depth - 1);
                else if (ch === ',' && depth === 0 && i > 3) return i;
            }
            return -1;
        })();
        const lead = /^if\s+/i.test(raw) && comma > 0
            ? [raw.slice(0, comma), raw.slice(0, comma).replace(/^if\s+/i, ''), raw.slice(comma + 1)] : null;
        if (lead) {
            const rest = lead[2].trim();
            // A condition never swallows the whole sentence: what follows is read
            // again, because it may hold a choice of its own.
            const inner = EUEffects.branches(rest);
            for (const part of inner.plain) out.branches.push({ kind: 'if', condition: lead[1].trim(), text: part });
            for (const b of inner.branches) out.branches.push(Object.assign({}, b,
                { condition: b.condition || lead[1].trim() }));
            return out;
        }
        // "either X or Y" — the printer's word for a choice of two.
        const either = /\beither\s+(.+?)\s+or\s+(.+)$/i.exec(raw);
        if (either) {
            // "gain an [Alliance] with either ›Crimea or the ›Great Horde" — the
            // alternatives are NAMES, not effects: the card offers a target, and a
            // target is chosen, not applied as a branch. Only a pair of clauses that
            // each move something (a verb and a printed symbol) is a choice here.
            const moves = side => /\[[^\]]+\]/.test(side)
                && /\b(gain|gains|pay|pays|lose|loses|remove|removes|add|adds|place|flip|draw|discard)\b/i.test(side);
            if (!moves(either[1]) || !moves(either[2])) {
                out.plain.push(raw);
                return out;
            }
            const before = raw.slice(0, either.index).replace(/[,;]\s*(and\s+)?$/, '').trim();
            if (before) out.plain.push(before);
            out.branches.push({ kind: 'alt', text: either[1].trim() });
            out.branches.push({ kind: 'alt', text: either[2].trim() });
            return out;
        }
        // "2 [Diplomatic Power] or 3 [Influence] in CASTILE" — two symbols joined
        // by "or" is a choice as well; a lone "or" inside a name is not (the symbol
        // must stand on both sides of the word).
        const sym = /\b(\d+|a|an|one)\s+\[([^\]]+)\]\s+or\s+(?:(\d+|a|an|one)\s+)?\[([^\]]+)\]/.exec(raw);
        if (sym) {
            const at = sym.index;
            // The words in front of the choice are a clause of their own only when
            // they still hold a verb: "You gain" alone belongs to the choice, so
            // the first alternative keeps it ("You gain 1 [Prestige]").
            const head = raw.slice(0, at).replace(/[,;]\s*(and\s+)?$/, '').trim();
            // A clause of its own needs a verb AND something for that verb to take:
            // "You lose 1 [Stability]" stands alone, "You gain" does not.
            const verb = /\b(gain|gains|pay|pays|lose|loses|remove|removes|add|adds)\b/i.test(head)
                && /\[|\b(Stability|Prestige|Truce|Claim|Alliance|Cardinal)\b/i.test(head);
            const before = verb ? head : '';
            const lead = verb ? '' : head + ' ';
            const a = (lead + sym[1] + ' [' + sym[2] + ']').trim();
            const b = (lead + (sym[3] ? sym[3] + ' ' : '') + '[' + sym[4] + ']').trim();
            const after = raw.slice(at + sym[0].length);
            if (before) out.plain.push(before);
            out.branches.push({ kind: 'alt', text: (a + (after ? ' ' + after : '')).trim() });
            out.branches.push({ kind: 'alt', text: (b + (after ? ' ' + after : '')).trim() });
            return out;
        }
        // "You may pay N [Ducats] to Y" / "you may pay 1 [Military Power] to gain …"
        const pay = /\byou\s+may\s+pay\s+(\d+)\s+\[([^\]]+)\]\s+to\s+(.+)$/i.exec(raw);
        if (pay) {
            // The clause in front of the price is a clause of its own only when it
            // already holds a verb with something to act on ("You lose 1
            // [Stability], may pay …"); otherwise it is the subject of the choice
            // ("If at Peace with them, gain a Truce, or pay …") and rides along.
            const head = raw.slice(0, pay.index).replace(/[,;]\s*(and\s+)?$/, '').trim();
            const verb = /\b(gain|gains|pay|pays|lose|loses|remove|removes|add|adds)\b/i.test(head)
                && /\[|\b(Stability|Prestige|Truce|Claim|Alliance|Cardinal)\b/i.test(head);
            if (verb) out.plain.push(head);
            else if (head) out.branches.push({ kind: 'alt', text: head });
            const lead = verb ? '' : (head ? head + ' ' : '');
            out.branches.push({ kind: 'pay', cost: { amount: Number(pay[1]), resource: pay[2] },
                text: (lead + pay[3]).trim() });
            return out;
        }
        // "may" without a price: "›Bavaria may remove up to 2 Opponent [Claims]…"
        const may = /\bmay\s+(.+)$/i.exec(raw);
        if (may) {
            const before = raw.slice(0, may.index).replace(/[,;]\s*$/, '').trim();
            if (before) out.plain.push(before);
            // "… if you have [Influence] in an Area of the chosen Realm": what the
            // card asks for the permission is the branch's own condition.
            const body = may[1].trim();
            const when = /\s+(if\s+.+)$/i.exec(body);
            if (when && EUEffects.condition(when[1].replace(/^if\s+/i, ''))) {
                out.branches.push({ kind: 'if', condition: when[1].replace(/^if\s+/i, ''),
                    text: body.slice(0, when.index).trim() });
            } else if (when) {
                // A condition this reader does not answer: the branch keeps its words
                // and the refusal names the condition, not a broken step.
                out.branches.push({ kind: 'may', text: body });
            } else out.branches.push({ kind: 'may', text: body });
            return out;
        }
        out.plain.push(raw);
        return out;
    },

    /**
     * What a printed condition asks, as a fact this table can check (§16.3). The
     * reader names the question; `EURules.conditionHolds` answers it from the
     * board. A condition that is not one of these shapes is `null` — not guessed.
     * @returns {{kind:string, [k:string]:any}|null}
     */
    condition(text) {
        const raw = String(text || '').replace(/\*\*/g, '').trim();
        // "at Peace with them" / "you are at War with ›France" / "not at War"
        const war = /\b(at\s+peace|at\s+war)\b/i.exec(raw);
        if (war) {
            const negated = /\bnot\b|\bnever\b/i.test(raw.slice(0, war.index + 1));
            return { kind: 'war', peace: /peace/i.test(war[1]), negated, text: raw };
        }
        // "If ›Castile has already taken an Event this Round" — the Turn's own
        // record answers (§05 step 1), one per Round.
        if (/\bhas\s+already\s+taken\s+an?\s+Event\b/i.test(raw) || /\bhas\s+taken\s+an?\s+Event\b/i.test(raw)) {
            return { kind: 'eventTaken', text: raw };
        }
        // "you have any [Influence] in ›Burgundian Areas" — one cube anywhere in the
        // named Realm's Areas; the card says "any", so one is enough.
        const anyIn = new RegExp('\\bany\\s+\\[Influence\\]\\s+in\\s+›?([A-Z][A-Za-zÀ-Þ .&’\'-]{1,' + NAME_LEN + '})', 'i').exec(raw);
        if (anyIn) return { kind: 'influenceAny', realm: EUEffects.realmKey(anyIn[1].trim()), text: raw };
        // "you have [Town] or [Influence] in CRIMEA" — the printed disjunction: a Town
        // of your Realm in the Area, or Influence in it.
        const hold = /\b(?:have|has)\s+\[Town\]\s+or\s+\[Influence\]\s+in\s+([A-ZÀ-Þ][A-ZÀ-Þ0-9 .&’-]+)/i.exec(raw);
        if (hold) return { kind: 'holdOrInfluence', area: hold[1].trim().replace(/[.,;:]$/, ''), text: raw };
        // "If you are a Catholic Realm other than ›England" — the faith, and not that
        // Realm's.
        const other = new RegExp('\\b(?:a\\s+)?(Catholic|Protestant|Orthodox|Muslim|Counter-Reformed)\\s+Realm\\b(?:\\s+other\\s+than\\s+›?([A-Z][A-Za-zÀ-Þ .&’\'-]{1,' + NAME_LEN + '}))?', 'i').exec(raw);
        if (other) return { kind: 'faith', faith: other[1].toLowerCase(),
            not: other[2] ? EUEffects.realmKey(other[2].trim()) : null, text: raw };
        // "If ›Ottomans do not pay" — the card asks that Realm to pay; nobody paying
        // on its behalf is the state this table can answer (a bot pays from its
        // Power, a human is prompted, and the card's own branch records the answer).
        if (/\bdo(?:es)?\s+not\s+pay\b/i.test(raw)) return { kind: 'chain', negated: true, text: raw };
        // "If not" / "If they do" — the outcome of the branch just printed. The card
        // is a chain; the previous branch's own result is the condition.
        // The branch reader hands the condition over WITHOUT its "If": "they do",
        // "not", "they do not". Both spellings are the same chain question.
        if (/^\s*(?:if\s+)?(not|they\s+do(?:\s+not)?)\b/i.test(raw)) {
            const body = /^\s*(?:if\s+)?(not|they\s+do(?:\s+not)?)\b/i.exec(raw)[1].toLowerCase();
            return { kind: 'chain', negated: body !== 'they do', text: raw };
        }
        // "your Realm is adjacent to WALLACHIA & BULGARIA"
        const near = /\badjacent\s+to\s+(?:[a-z]+\s+)?([A-ZÀ-Þ][A-ZÀ-Þ0-9 .&’-]+)/.exec(raw);
        if (near) return { kind: 'adjacent', area: near[1].trim().replace(/[.,;:]$/, ''), text: raw };
        // "PRs Control all Provinces in ANDALUCIA" / "you Control ANDALUCIA"
        const control = /\bcontrol(?:s)?\s+(?:all\s+provinces\s+in\s+)?([A-ZÀ-Þ][A-ZÀ-Þ0-9 .&’-]+)/.exec(raw);
        if (control) return { kind: 'control', area: control[1].trim().replace(/[.,;:]$/, ''), text: raw };
        // "your PR is Catholic", "is Muslim"
        const faith = /\bis\s+(catholic|protestant|orthodox|muslim|counter-reformed)\b/i.exec(raw);
        if (faith) return { kind: 'faith', faith: faith[1].toLowerCase(), text: raw };
        // "you have [Influence] in …", "has 3+ [Influence]"
        const influence = /\b(?:have|has)\s+(\d+)\+?\s*\[Influence\]/i.exec(raw);
        if (influence) return { kind: 'influence', min: Number(influence[1]), text: raw };
        // "you Own …", "own all Provinces in AREA"
        const own = /\bown\s+(?:all\s+provinces\s+in\s+)?([A-ZÀ-Þ][A-ZÀ-Þ0-9 .&’-]+)/.exec(raw);
        if (own) return { kind: 'control', area: own[1].trim().replace(/[.,;:]$/, ''), text: raw };
        return null;
    },

    /**
     * The whole text of one Event as a CHOICE the table can take (§16.3): the
     * plain clauses, and every printed branch with what it asks and what it costs.
     * A branch is taken by the player, or, when the card belongs to a Realm that
     * does not answer for itself, by the printed preference of the bot pages —
     * but either way the table reads the same sentence.
     * @returns {{plain:string[], choices:Array<{id:string, kind:string, text:string,
     *   condition?:any, group?:string, sentence?:string, cost?:{amount:number, resource:string, field?:string}}>, refused:Array<any>}}
     */
    choices(card, option) {
        const parts = [];
        if (card && card.text) parts.push(card.text);
        const taken = card && (card.options || []).find(o => (o.key || o.choice) === option || o.choice === option);
        if (taken && taken.text) parts.push(taken.text);
        const plain = [];
        const choices = [];
        const refused = [];
        let which = 0;
        for (const part of parts) {
            for (const sentence of EUEffects.sentences(part)) {
                which += 1;
                const split = EUEffects.branches(sentence);
                for (const p of split.plain) plain.push(p);
                let index = 0;
                for (const branch of split.branches) {
                    index += 1;
                    // The id names the sentence AND the branch, so two "or"s in one
                    // card never group into one choice.
                    const id = 's' + which + '-' + branch.kind + index;
                    if (branch.kind === 'alt') {
                        // "either A or B": both alternatives are printed, and the
                        // first is the default the page keeps when nobody chooses.
                        choices.push({ id, sentence, kind: 'alt', group: 's' + which,
                            text: branch.text, condition: null, cost: null });
                    } else if (branch.kind === 'if') {
                        const when = EUEffects.condition(branch.condition || '');
                        if (!when) { refused.push({ sentence, why: 'условие не прочитано: «' + branch.condition + '»' }); continue; }
                        choices.push({ id, sentence, kind: 'if', group: 's' + which, text: branch.text,
                            condition: when, cost: null });
                    } else if (branch.kind === 'pay') {
                        const res = EUEffects.resourceOf(branch.cost.resource);
                        if (!res) { refused.push({ sentence, why: 'цена в [' + branch.cost.resource + '] не читается' }); continue; }
                        choices.push({ id, sentence, kind: 'pay', group: 's' + which, text: branch.text,
                            condition: null, cost: { amount: branch.cost.amount, resource: branch.cost.resource,
                                field: res.field } });
                    } else {
                        // "may": no price, no condition — the branch is just allowed.
                        choices.push({ id, sentence, kind: 'may', group: 's' + which, text: branch.text,
                            condition: null, cost: null });
                    }
                }
            }
        }
        return { plain, choices, refused };
    },

    /**
     * A place a sentence does not spell out because the ORDER names it: "add [Unrest]
     * to all [Towns] … on ›Hungarian Core Provinces", "gain 4 [Influence] in the
     * chosen Realm if it is an NPR", "in one Area adjacent by land to either CRIMEA
     * or SARATOV", "in an Area adjacent to your Realm", "in adjacent Areas".
     * These are not guesses: each one is a place the board can answer, in this
     * order of certainty — the Realm the clause names, an Area adjacent to the
     * actor's land, the Realm's own land.
     * @returns {{kind:string, of?:string, near?:string, own?:string, word?:string, list?:string[], all?:boolean, core?:boolean}|null}
     */
    placeOf(sentence) {
        const text = String(sentence || '').replace(/\*\*/g, '').trim();
        // "on ›Hungarian Core Provinces" / "in ›Lithuanian Areas" — the Realm whose
        // name the adjective prints.
        // "›Hungarian Core Provinces": the adjective is the Realm's name plus a
        // suffix, so the stem is kept whole ("hungar" + "ian") and `realmKey` of the
        // stem is tried as well as of the full word.
        const adj = /\b(?:on|in)\s+›?([A-Z][a-zà-þ]+?)\s+(?:Core\s+)?(?:Provinces|Areas)\b/i.exec(text);
        if (adj) {
            // The card prints the ADJECTIVE ("Hungarian"), the Realm is its stem: the
            // full word and the word without its suffix are both tried, and the
            // answer is whichever the game's Realm table knows.
            const word = adj[1];
            // The suffix list is plain: "Hungarian" -> "Hungar" -> the Realm whose id
            // starts with that stem ("hungary"). A name with no such Realm stays
            // unresolved, and the caller speaks the word the card printed.
            const stem = word.replace(/(?:i?an|ese|ish|ic|n)$/i, '');
            const known = id => typeof EUNpr !== 'undefined' && EUNpr.realms().some(r => r.id === id);
            let of = EUEffects.realmKey(word);
            if (of && !known(of)) of = '';
            if (!of) of = EUEffects.realmKey(stem);
            if (of && !known(of)) of = '';
            if (!of && typeof EUNpr !== 'undefined') {
                const hit = EUNpr.realms().find(r => stem.length > 2 && r.id.startsWith(stem.toLowerCase()));
                if (hit) of = hit.id;
            }
            // "all [Towns] and [Vassal tokens] on ›Hungarian Core Provinces": the
            // Realm's land is more than one Area, so the answer is EVERY Area it
            // holds — `all` tells the caller to write the token in each of them.
            const all = /\ball\s+(?:\[[^\]]+\]|\[Royal Marriage tokens\]|their)\b/i.test(text)
                || /\bCore Provinces\b/i.test(text);
            // "Core Provinces" narrows the Realm's land to the Areas its own name
            // prints (a Realm that holds a Vassal's Area does not print its name there).
            const core = /\bCore Provinces\b/i.test(text);
            return { kind: 'realm', of, word, all, core };
        }
        if (/\bthe chosen Realm\b/i.test(text) || /\bthe chosen Realm\b/i.test(text)) {
            const named = /\bwith either\s+(?:the\s+|›)?([A-Za-zÀ-Þ][A-Za-zÀ-Þ .'’-]+?)\s+or\s+/i.exec(text);
            return { kind: 'chosen', of: named ? EUEffects.realmKey(named[1].trim()) : null };
        }
        // "in any ›Hungarian Areas" — the same adjective, with the word "any" in
        // front of it and "Areas" after.
        const anyAdj = /\bin\s+(?:any|all)\s+›?([A-Z][a-zà-þ]+?)\s+(?:Core\s+)?(?:Provinces|Areas)\b/i.exec(text);
        if (anyAdj) {
            const word = anyAdj[1];
            const stem = word.replace(/(?:i?an|ese|ish|ic|n)$/i, '');
            const known = id => typeof EUNpr !== 'undefined' && EUNpr.realms().some(r => r.id === id);
            let of = EUEffects.realmKey(word);
            if (!known(of)) of = '';
            if (!of) {
                const hit = typeof EUNpr !== 'undefined'
                    ? EUNpr.realms().find(r => stem.length > 2 && r.id.startsWith(stem.toLowerCase())) : null;
                if (hit) of = hit.id;
            }
            return { kind: 'realm', of, word };
        }
        const above = /\bone of the Areas? above\b/i.exec(text);
        if (above) return { kind: 'above' };
        // "in one Area adjacent by land to either CRIMEA or SARATOV"
        const either = /\badjacent(?:\s+by\s+land)?\s+to\s+either\s+([A-ZÀ-Þ][A-ZÀ-Þ0-9 .&’-]+?)\s+or\s+([A-ZÀ-Þ][A-ZÀ-Þ0-9 .&’-]+?)\s*(?:[.,]|$)/.exec(text);
        if (either) {
            const a = EUEffects.areaKey(either[1]);
            const b = EUEffects.areaKey(either[2]);
            if (a || b) return { kind: 'near', of: a || b };
        }
        // "in one of BOHEMIA, AUSTRIA, or ROYAL HUNGARY" — the card hands the table a
        // list to choose from, and the default is the first that the map prints.
        const list = /\bin\s+one\s+of\s+([A-ZÀ-Þ][^.]*?)\s*\.?$/i.exec(text);
        if (list) {
            const names = list[1].split(/\s*,\s*(?:or\s+)?|\s+or\s+/)
                .map(n => n.replace(/[.,;:]$/, '').trim()).filter(Boolean);
            for (const name of names) {
                const area = EUEffects.areaKey(name);
                if (area) return { kind: 'oneOf', list: names, of: area };
            }
            return { kind: 'oneOf', list: names };
        }
        if (/\b(?:an?|any)\s+Area\s+adjacent\s+to\s+your\s+Realm\b/i.test(text)) return { kind: 'nearOwn' };
        if (/\bin\s+adjacent\s+Areas\b/i.test(text)) return { kind: 'nearOwn' };
        if (/\bCapital Area\b/i.test(text)) return { kind: 'capital' };
        return null;
    },

    /**
     * Does a sentence offer the table a name to pick — "the chosen Realm", "either
     * A or B", "the Areas above"? Those are answered by `placeOf`, and the answer
     * is written into the step as its place.
     */
    areaKey(name) {
        const want = String(name || '').trim().toUpperCase();
        if (!want) return null;
        return typeof EUGeography !== 'undefined' && EUGeography.areaName(want) ? EUGeography.areaName(want) : null;
    },

    /**
     * A sentence that flips Royal Marriage tokens to their Disputed Succession
     * side (§11.2): "Flip all [Royal Marriage tokens] in ›Hungary", "flip these
     * [Royal Marriage tokens] to the [Disputed Succession] side". The Realm whose
     * Marriage is disputed is named either as an Area ("in BOHEMIA") or as a Realm
     * ("on ›Hungary"); a sentence that names neither is read by the card's own
     * "Pick an independent Realm …" rule, which the caller supplies.
     * @returns {{who:string, field:string, realm?:string, area?:string, pick?:string, printed:string}|null}
     */
    flip(sentence, actor) {
        const text = String(sentence).replace(/\*\*/g, '').trim();
        if (!/\bflip\b/i.test(text)) return null;
        if (!/\[Royal Marriage/i.test(text)) return null;
        if (!/\[Disputed Succession\]/i.test(text)) return null;
        const step = { who: actor.who, field: 'dispute', amount: 1, printed: text };
        // "in BOHEMIA" (an Area, printed in capitals) or "on ›Hungary" (a Realm).
        // The name ends where the card's own words begin again: "… in BOHEMIA to the
        // [Disputed Succession] side" — the name is "BOHEMIA", not what follows it.
        const on = new RegExp('\\b(?:in|on)\\s+›?([A-Z][A-Za-zÀ-Þ .&’\'-]{1,' + NAME_LEN + '}?)(?=\\s+(?:to|that|and|is|are|which)\\s|[.,;:]|$)').exec(text);
        if (on) {
            const name = on[1].replace(/[.,;:]$/, '').trim();
            // An ALL-CAPS name is a map Area; a ›Name is a Realm. A name the map
            // prints as an Area wins: "in BOHEMIA" is the Area, not a Realm.
            const asArea = EUEffects.areaKey(name);
            if (/^[A-ZÀ-Þ0-9 .&’'-]+$/.test(name) && name.length > 3) step.area = asArea || name;
            else if (asArea) step.area = asArea;
            else step.realm = EUEffects.realmKey(name);
        }
        // "these [Royal Marriage tokens]" — the card has just said which ones; the
        // sentence alone cannot, so the reader asks the caller to pick (§16.3).
        if (!step.realm && !step.area) step.pick = 'independent';
        return step;
    },

    /**
     * Read one sentence into steps; a sentence that cannot become steps is
     * refused with its reason.
     * @returns {{steps:Array<{who:string, field:string, resource?:string, kind:string, amount:number, printed:string, eachChosen?:boolean, area?:string, realm?:string}>, error?:string}}
     */
    steps(sentence, actor) {
        const narrowed = EUEffects.narrowPick(String(sentence).replace(/\*\*/g, '').trim());
        // "Milestones and/or unpicked Ideas" is one conjunction, and the card says
        // what a player may do with either list — not a choice this reader refuses.
        // "All players with [Town] in this Area" is the card's own narrowing of WHO,
        // not a place the token goes: it is read by `actorOf`, not again here.
        const text = narrowed.text
            .replace(/\band\/or\b/gi, 'and')
            .replace(/\bwith\s+\[[^\]]+\]\s+in\s+this\s+Area\b/gi, ' ')
            .replace(/^(?:all|each|every)\s+(?:other\s+)?players?\b\s*/i,
                (m) => (/\bwith\b/i.test(m) ? m : ''));
        // Some printed "choices" are arithmetic this reader can do: a rate that
        // counts Things on the board ("for each Large [Town]"), and the dead paper
        // a card trades for fresh faces ("discard up to 3 Milestones and/or …").
        // Those are not refused; every other "may / if / for each" is.
        // The dead-paper order on its own line: "discard up to 3 Milestones and/or
        // unpicked non-Basic Ideas and draw random replacements of matching type".
        const paperOnly = /^(?:and\s+)?(?:may\s+)?discard\s+up\s+to\s+(\d+)\s+Milestones\s+and(?:\/or)?\s+unpicked\s+non-Basic\s+Ideas\b/i.exec(text);
        if (paperOnly) {
            return { steps: [{ who: actor.who, field: 'deadPaper', kind: 'choice',
                amount: Number(paperOnly[1]), printed: text }] };
        }
        const shapes = [
            // "and/or" is already folded to "and" above, so both spellings pass.
            /\b(?:may\s+)?discard\s+up\s+to\s+\d+\s+Milestones\s+and(?:\/or)?\s+unpicked\s+non-Basic\s+Ideas\b/i,
            /^\s*(?:add|place|remove)\s+\[Unrest\]\s+(?:to|on)\s+\d+\s+\[Towns\](?:\/\[Vassal tokens\])?\s+in\s+each\s+Area\b/i,
            /^\s*choose\s+an?\s+Area\s+where\s+you\s+have\s+a\s+\[Town\]\s+without\s+\[Unrest\]\s*,/i,
            // "… in one of BOHEMIA, AUSTRIA, or ROYAL HUNGARY" — the "or" is the
            // card's list of places, not a choice of effects.
            /\bin\s+one\s+of\s+[A-ZÀ-Þ]+\s*,/i,
        ].some(r => r.test(text));
        // "All players with [Town] in this Area": the predicate is the card's own
        // narrowing, and `actorOf` already resolved it to the seats that hold one —
        // the words "with … in this Area" are not a second condition to refuse.
        const townsHere = actor && actor.who === 'townsIn';
        const conditional = (shapes || townsHere) ? null : EUEffects.NOT_SIMPLE.exec(text);
        if (conditional) return { steps: [], error: 'условие или выбор в предложении: «' + conditional[1].trim() + '»' };
        const steps = [];
        // "Add [Unrest] to 2 [Towns] in each Area" — the Areas are the ones the card's
        // own "Choose …" sentence just named, and the count is per Area.
        const eachArea = /^\s*(add|place|remove)\s+\[Unrest\]\s+(?:to|on)\s+(\d+)\s+\[Towns\](?:\/\[Vassal tokens\])?\s+in\s+each\s+Area\b/i.exec(text);
        if (eachArea) {
            return { steps: [{ who: actor.who, field: 'unrest', resource: 'Unrest', kind: 'area',
                amount: (eachArea[1].toLowerCase() === 'remove' ? -1 : 1) * Number(eachArea[2]),
                eachChosen: true, printed: text }] };
        }
        // "You gain 2 [Diplomatic Power]", "lose 1 [Stability]", "pay 5 [Ducats]".
        // "any" / "all" in front of a symbol is still one token: there is one
        // Alliance with a Realm, and losing it means losing that one. "Add" is a
        // verb without a subject ("Add 2 Unrest in LEON"), so it carries the same
        // sign as "gain" (§14.1: the token goes face-up).
        const re = /\b(gain|gains|gaining|add|adds|adding|pay|pays|lose|loses|losing|remove|removes|place|places|placing)\s+(?:(\d+|a|an|one|any|all)\s+)?\[([^\]]+)\]/gi;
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
            // "add [Unrest] to 2 [Towns]/[Vassal tokens]" (§14.1): the count stands
            // between the verb and the Thing it lands on — one Unrest per Town, up to
            // that count. The printed number is the number of Towns, not of Unrest.
            const townsAfter = /^\s*(?:to|on)\s+(\d+)\s+\[Towns\]/i.exec(text.slice(m.index + m[0].length));
            if (resource.field === 'unrest' && townsAfter) {
                step.amount = sign * Number(townsAfter[1]);
                // "to 2 [Towns]" — the printed number counts TOWNS, not Unrest.
                step.townsCounted = true;
            }
            // "add [Unrest] to all [Towns] … in NAPLES" — the Towns of EVERY Realm in
            // that Area, not the actor's own: the card names the place, not the owner.
            // The same for "add [Unrest] to 2 [Towns]/[Vassal tokens]" — the Towns of
            // that Area are whoever's they are; the card does not say \"yours\".
            if (resource.field === 'unrest'
                && (/\ball\s+\[Towns\]/i.test(text) || /\b\d+\s+\[Towns\](?:\/|\s+and)/i.test(text))
                && !/\byour\s+\[Towns\]/i.test(text)) {
                step.everyOwner = true;
                // "all [Towns] and [Vassal tokens]" is every Town; "2 [Towns]" is two.
                step.allTowns = /\ball\s+\[Towns\]/i.test(text);
            }
            // A token is placed somewhere the sentence names: an Area for Influence
            // and a Claim, a Realm for an Alliance and a Royal Marriage. A sentence
            // that names none of them is refused, not guessed.
            if (resource.kind === 'area') {
                const area = EUEffects.areaAfter(text, m.index + m[0].length);
                if (area) step.area = area;
                else {
                    // The ORDER may name the place without spelling an Area: "on
                    // ›Hungarian Core Provinces", "the chosen Realm", "one Area
                    // adjacent by land to either CRIMEA or SARATOV". The place is
                    // recorded, and `EURules` answers it from the board.
                    const place = EUEffects.placeOf(text);
                    if (!place) return { steps: [], error: 'не сказано, в какую область' };
                    step.place = place;
                }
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
                    const more = new RegExp('\\[(Influence|Claims?|Alliances?|Royal Marriages?|Unrest|Rebel Units)\\]\\s*(?:in|on|to|into|with)\\s+(?:a\\s+|an\\s+|the\\s+)?(?:›)?([A-Z][A-Za-zÀ-Þ .&’\'-]{1,' + NAME_LEN + '})').exec(text.slice(next));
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
        // A narrowed target is kept on every step of the sentence, so the log can say
        // WHICH name the table took, and a replay takes the same one.
        if (narrowed.picked) for (const step of steps) step.picked = narrowed.picked;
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
     * The clauses of a sentence, split where the card itself joins two orders: a
     * comma with "and", "but" or "then", a semicolon, at bracket depth 0. A list of
     * Areas ("BOHEMIA, AUSTRIA, or ROYAL HUNGARY") is not a clause boundary, and
     * neither is a comma inside a printed name.
     * @returns {string[]}
     */
    clauses(sentence) {
        const raw = String(sentence || '').trim();
        const out = [];
        let depth = 0;
        let start = 0;
        for (let i = 0; i < raw.length; i++) {
            const ch = raw[i];
            if (ch === '[') depth += 1;
            else if (ch === ']') depth = Math.max(0, depth - 1);
            else if (depth === 0 && (ch === ';' || ch === ',')) {
                const rest = raw.slice(i + 1);
                const join = /^\s*(?:and|but|then|and\s+then)\s+/i.exec(rest);
                // A list in capitals ("BOHEMIA, AUSTRIA") is a list of names, and a
                // clause that ends in a list of Areas keeps them.
                const capsList = /^\s*(?:or\s+)?[A-ZÀ-Þ0-9][A-ZÀ-Þ0-9 .&’'-]*$/.test(rest.slice(0, 40))
                    && /[A-ZÀ-Þ]{3}/.test(rest.slice(0, 40));
                if (!join && !capsList && ch === ',') continue;
                if (!join && ch === ';') {
                    out.push(raw.slice(start, i).trim());
                    start = i + 1;
                    continue;
                }
                if (!join) continue;
                out.push(raw.slice(start, i).trim());
                start = i + 1 + join[0].length;
                i = start - 1;
            }
        }
        const last = raw.slice(start).trim();
        if (last) out.push(last);
        return out.filter(Boolean);
    },

    /**
     * Read a sentence clause by clause when its whole does not become steps: the
     * clauses that can be read are applied, and the ones that cannot are refused
     * with their own reason. A conditional clause is never applied on its own —
     * only the print of the condition goes back, as a refusal.
     * @returns {{steps:Array<any>, refused:Array<{sentence:string, why:string}>}}
     */
    readByClause(sentence, actor) {
        const steps = [];
        const refused = [];
        let verb = '';
        for (const clause of EUEffects.clauses(sentence)) {
            const read = EUEffects.steps(clause, actor);
            if (!read.error) {
                for (const step of read.steps) steps.push(step);
                // The verb of a clause that worked is what a later fragment needs:
                // "›England loses 1 [Prestige], their rightmost [Cardinal], and 4
                // [Influence] from Catholic Areas." — the last clause shares "loses".
                const found = /\b(gain|gains|pay|pays|lose|loses|remove|removes|add|adds|place|places|discard|discards)\b/i.exec(clause);
                if (found) verb = found[1].toLowerCase();
                continue;
            }
            // A fragment that names only a place ("and NAPLES.") belongs to the list
            // the clause before it printed, not to a step of its own: the list is a
            // place, and a place with no verb moves nothing.
            if (/^(?:and\s+|then\s+)?[A-ZÀ-Þ0-9][A-ZÀ-Þ0-9 .&’'-]*[.,;:]?$/.test(clause.trim())) continue;
            // A fragment with a number and a title but no verb shares the verb of the
            // clause before it — the card joins them with "and".
            if (verb && /^(?:and\s+|then\s+)?(?:\d+|a|an|one|their|his|her)\b/i.test(clause)) {
                const joined = EUEffects.steps(verb + ' ' + clause.replace(/^(?:and|then)\s+/i, ''), actor);
                if (!joined.error) {
                    for (const step of joined.steps) steps.push(step);
                    continue;
                }
            }
            if (!/предложение не двигает/.test(read.error)) refused.push({ sentence: clause, why: read.error });
        }
        return { steps, refused };
    },

    /**
     * The Area a token goes to, right after the symbol: \"… [Influence] in NAPLES
     * or C. ITALY" -> "NAPLES". Only the first of a list is taken — "or" is a
     * choice, and a choice is not read here.
     * @returns {string|null} the Area as printed, without its note
     */
    /**
     * "with either ›Crimea or the ›Great Horde", "to either CRIMEA or SARATOV" — the
     * card offers a choice of NAMES. The reader takes the first name and says so on
     * the step (`picked`), because a name is a target, not an effect: applying both
     * would move tokens onto two Realms the card said only one of.
     * @returns {{text:string, picked?:{a:string, b:string}}}
     */
    narrowPick(text) {
        // A name is printed with a capital and may carry lower case ("›Crimea");
        // an ALL-CAPS map Area ("CRIMEA") is the same shape with no lower case at all.
        const NAME = "(?:the\\s+|›)?[A-ZÀ-Þ0-9][A-Za-zÀ-Þ0-9’。.'-]*(?:\\s+(?:of\\s+)?(?:the\\s+)?[A-ZÀ-Þ0-9][A-Za-zÀ-Þ0-9’。.'-]*)*";
        const re = new RegExp("\\beither\\s+(" + NAME + ")\\s+or\\s+(" + NAME + ")", 'i');
        const raw = String(text || '');
        const m = re.exec(raw);
        if (!m) return { text: raw };
        // A name never carries a printed SYMBOL: when either side holds one, what the
        // card prints is a pair of effects, and the branch reader owns that sentence.
        if (/\[/.test(m[1]) || /\[/.test(m[2])) return { text: raw };
        // A name does not run into a full stop: "SARATOV." ends the pair, its dot is
        // the pair's own, and the name is the word before it.
        const bare = x => x.replace(/^the\s+/i, '').replace(/[.,;:]$/, '').trim();
        const one = bare(m[1]);
        const two = bare(m[2]);
        if (!one || !two || /^[a-z]/.test(one + two)) return { text: raw };
        return { text: raw.slice(0, m.index) + one + raw.slice(m.index + m[0].length - (m[2].length - two.length)),
            picked: { a: one, b: two } };
    },

    areaAfter(text, from) {
        const rest = String(text).slice(from);
        // "in one of BOHEMIA, AUSTRIA, or ROYAL HUNGARY" — the card offers the table
        // a list of Areas; the first one the map carries is taken, and the choice is
        // said in the log. A list that names no Area of the map is a refusal.
        const both = /^\s*(?:in|on)\s+both\s+([A-ZÀ-Þ0-9 .&’'-]+?)\s+and\s+([A-ZÀ-Þ0-9 .&’'-]+?)(?=[.,;]|$)/.exec(rest);
        if (both) {
            const a = EUGeography.areaName(both[1]);
            const b = EUGeography.areaName(both[2]);
            if (a && b) return a;
            return null;
        }
        const among = /^\s*(?:in|on)\s+one\s+of\s+([A-ZÀ-Þ0-9 .&’'-]+(?:,\s*[A-ZÀ-Þ0-9 .&’'-]+)*(?:,?\s+or\s+[A-ZÀ-Þ0-9 .&’'-]+)?)/.exec(rest);
        if (among) {
            const names = among[1].split(/,\s*|,?\s+or\s+/).map(n => n.trim()).filter(Boolean);
            for (const name of names) {
                if (EUGeography.areaName(name)) return EUGeography.areaName(name);
            }
            return null;
        }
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
        // The Realm of the sentence before, for a sentence that says "they": the
        // card names the Realm once and then keeps talking about it.
        let before = null;
        for (const part of parts) {
            for (const sentence of EUEffects.sentences(part)) {
                // A printed fact about two Realms is read before the actor: the
                // sentence has two subjects, so "whose step is this" is the wrong
                // question and would refuse a sentence the card states plainly.
                const fact = EUEffects.fact(sentence)
                    || EUEffects.fact(EUEffects.tailClause(sentence));
                if (fact) {
                    // A note that moves nothing ("Existing [Alliances] … remain.")
                    // states a fact the table already holds: nothing to apply.
                    if (!fact.steps.length) continue;
                    // "Declares War on the [Town]/[Vassal token] Owners": the target is
                    // not a Realm at all — it is read by `EURules` from the Areas the
                    // card marked, so the pair check below does not apply.
                    if (fact.steps.every(s => s.field === 'warOnOwners')) {
                        for (const step of fact.steps) steps.push(step);
                        continue;
                    }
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
                // An order with no subject is the card actor's order (§16.3). The
                // reader asks `actorOf`, which knows the pronoun; a sentence that
                // starts with a verb and names no Realm ("Place 3 [Rebel Units] …")
                // is such an order even when a passive clause follows it.
                const order = /^\s*(?:place|add|remove|put|take|flip|gain|pay|lose|draw|discard|score|resolve|choose|pick)\b/i
                    .exec(String(sentence).replace(/\*\*/g, ''));
                const actor = order
                    ? { who: 'you' }
                    : EUEffects.actorOf(sentence, realmNames, before);
                if (actor.error) { refused.push({ sentence, why: actor.error }); continue; }
                if (actor.who && actor.who !== 'you' && actor.who !== 'all'
                    && actor.who !== 'others' && actor.who !== 'townsIn') {
                    before = actor.who === 'both' ? actor.pair : actor.who;
                }
                // "Place a total of 4 [Rebel Units] in the affected Areas." — the
                // Areas this card already touched; the step remembers the count and
                // `EURules` puts the Units there (or says where they are not).
                const affected = /^\s*Place\s+(?:a\s+total\s+of\s+)?(\d+)\s+\[Rebel Units\]\s+in\s+the\s+affected\s+Areas/i.exec(sentence);
                if (affected) {
                    steps.push({ who: actor.who, field: 'rebelUnits', kind: 'area',
                        resource: 'Rebel Units', amount: Number(affected[1]),
                        affected: true, printed: sentence });
                    continue;
                }
                // "Take a free *Declare War* Action, targeting only that Realm." — the
                // card grants an Action, not a token; the Action is the table's next
                // move, and the step records the grant so the panel can offer it.
                const freeWar = /^\s*Take\s+a\s+free\s+\*?Declare War\*?\s+Action,\s+targeting\s+only\s+that\s+Realm/i.exec(sentence);
                if (freeWar) {
                    steps.push({ who: actor.who, field: 'freeAction', kind: 'action',
                        action: 'declareWar', amount: 1, printed: sentence });
                    continue;
                }
                // "Choose an Area adjacent to your Realm." — the card hands the
                // table a choice; the step records it, and `eventPlay` makes it
                // from the board (the caller may name the Area instead).
                // "Pick an independent Realm with 1+ [Royal Marriage tokens] on it":
                // the card names no Realm on purpose; the table picks one, and the
                // flip that follows uses it.
                const pick = /^\s*Pick\s+an\s+independent\s+Realm\s+with\s+1\+\s+\[Royal Marriage tokens\]/i.exec(sentence);
                if (pick) {
                    steps.push({ who: 'you', field: 'pickSuccession', kind: 'choice',
                        amount: 1, printed: sentence });
                    continue;
                }
                const choose = /^\s*choose\s+an?\s+Area\s+adjacent\s+to\s+your\s+Realm/i.exec(sentence);
                if (choose) {
                    steps.push({ who: actor.who, field: 'chooseArea', kind: 'choice',
                        amount: 1, adjacent: true, printed: sentence });
                    continue;
                }
                // "Choose an Area where you have a [Town] without [Unrest], and another
                // Area adjacent to it" (§16.3): two Areas, the first the actor's own
                // land, the second a neighbour of it. Both are kept for the sentences
                // after it ("in each Area").
                const chooseTwo = /^\s*choose\s+an?\s+Area\s+where\s+you\s+have\s+a\s+\[Town\]\s+without\s+\[Unrest\],\s+and\s+another\s+Area\s+adjacent\s+to\s+it/i.exec(sentence);
                if (chooseTwo) {
                    steps.push({ who: actor.who, field: 'chooseArea', kind: 'choice',
                        amount: 2, ownTown: true, andAdjacent: true, printed: sentence });
                    continue;
                }
                // §11.2: a Disputed Succession flips Marriage tokens; the reader
                // names the Realm when the card does, and the caller picks it when
                // the card says "Pick an independent Realm …".
                const flip = EUEffects.flip(sentence, actor);
                if (flip) { steps.push(flip); continue; }
                // "›France and ›England gain 1 [Military Power]": the verb and the
                // number are shared, so each Realm gets its own step — an NPR of the
                // pair keeps the token on its own list, the same as a lone step.
                if (actor.who === 'both' && actor.pair) {
                    const shifted = sentence.replace(/^(?:›)?[^,.;:]*?\s+and\s+(?:›)?[^,.;:]*?\s+(?:both\s+)?/, '');
                    const read = EUEffects.steps(shifted, { who: actor.pair[0], pair: null });
                    if (read.error) { refused.push({ sentence, why: read.error }); continue; }
                    for (const id of actor.pair) {
                        for (const step of read.steps) steps.push(Object.assign({}, step, { who: id }));
                    }
                    const gone = (actor.missing || []).filter(id => !(typeof EUNpr !== 'undefined' && EUNpr.realmById(String(id))));
                    if (gone.length) refused.push({ sentence, why: 'державы «' + gone.join('», «') + '» нет за столом' });
                    continue;
                }
                const read = EUEffects.steps(sentence, actor);
                if (read.error) {
                    // One sentence may join several orders with "and": the clauses
                    // that can be read are applied, the others are refused with
                    // their own words and reason — never dropped in silence.
                    const byClause = EUEffects.readByClause(sentence, actor);
                    if (byClause.steps.length) {
                        for (const step of byClause.steps) {
                            if (!steps.some(s => s.who === step.who && s.field === step.field
                                && s.amount === step.amount && s.printed === step.printed)) steps.push(step);
                        }
                        for (const why of byClause.refused) refused.push(why);
                        continue;
                    }
                    refused.push({ sentence, why: read.error });
                    continue;
                }
                for (const step of read.steps) {
                    if (!steps.some(s => s.who === step.who && s.field === step.field
                        && s.amount === step.amount && s.printed === step.printed)) steps.push(step);
                }
            }
        }
        return { steps, refused };
    },
};
