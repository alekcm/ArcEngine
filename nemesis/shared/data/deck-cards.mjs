// deck-cards.mjs — which Event and Attack cards a table plays, and how any card id is looked up.
//
// Four Enemy sets ship their own printed Event and Attack decks, and two of them also exist in a
// Redux printing, so there are six decks in the box:
//
//   id                     rules      Event deck                    Attack deck
//   redux                  redux      EVENT_CARDS                   ATTACK_CARDS
//   redux                  original   ORIGINAL_EVENT_CARDS          ORIGINAL_ATTACK_CARDS
//   carnomorphs            original   CARNOMORPH_EVENT_CARDS        CARNOMORPH_ATTACK_CARDS
//   carnomorphs (Redux)    redux      RX_CARNOMORPH_EVENT_CARDS     RX_CARNOMORPH_ATTACK_CARDS
//   voidseeders            original   VOID_EVENT_CARDS              VOID_ATTACK_CARDS
//   chytrids               original   CHYTRID_EVENT_CARDS           CHYTRID_ATTACK_CARDS
//
// Nothing here takes a short cut across the two rulebooks: a ruleset sees its own cards and only
// them. The merged `*_CARD_BY_ID` maps exist for the places that hold a bare id (a peek at the top
// of a deck, a card face on screen) and have to print its name — they never choose a deck.

import { EVENT_CARDS, ATTACK_CARDS } from './cards.mjs';
import { ORIGINAL_EVENT_CARDS, ORIGINAL_ATTACK_CARDS } from './original-cards.mjs';
import { CARNOMORPH_ATTACK_CARDS } from './carnomorphs.mjs';
import { CARNOMORPH_EVENT_CARDS } from './carnomorph-events.mjs';
import { RX_CARNOMORPH_ATTACK_CARDS, RX_CARNOMORPH_EVENT_CARDS } from './carnomorphs-redux.mjs';
import { VOID_ATTACK_CARDS, VOID_EVENT_CARDS } from './voidseeders.mjs';
import { CHYTRID_ATTACK_CARDS, CHYTRID_EVENT_CARDS } from './chytrids.mjs';

/** Every Event card in the box, in deck order per set (base Redux, original, Carnomorph, Redux
 *  Carnomorph, Voidseeders, Chytrids). Ids are unique across the sets. */
export const ALL_EVENT_CARDS = Object.freeze([...EVENT_CARDS, ...ORIGINAL_EVENT_CARDS, ...CARNOMORPH_EVENT_CARDS,
    ...RX_CARNOMORPH_EVENT_CARDS, ...VOID_EVENT_CARDS, ...CHYTRID_EVENT_CARDS]);

/** Every Attack card in the box, copies included, in the same order of sets. */
export const ALL_ATTACK_CARDS = Object.freeze([...ATTACK_CARDS, ...ORIGINAL_ATTACK_CARDS, ...CARNOMORPH_ATTACK_CARDS,
    ...RX_CARNOMORPH_ATTACK_CARDS, ...VOID_ATTACK_CARDS, ...CHYTRID_ATTACK_CARDS]);

export const EVENT_CARD_BY_ID = Object.freeze(Object.fromEntries(ALL_EVENT_CARDS.map(c => [c.id, c])));
export const ATTACK_CARD_BY_ID = Object.freeze(Object.fromEntries(ALL_ATTACK_CARDS.map(c => [c.id, c])));

/** The Event cards of one printed deck: the ruleset picks between the two base printings, and each
 *  expansion keeps the deck printed for it. `carnomorphRedux` is the state marker of the Redux
 *  Carnomorph pack (the lobby id `carnomorphsRedux` stores `enemySet: 'carnomorphs'`). */
export function eventDeckFor(rules, enemySet, carnomorphRedux = false) {
    // The lobby id `carnomorphsRedux` is stored as `enemySet: 'carnomorphs'` + a marker, but a
    // caller may still hand the lobby id over: both spellings mean the Redux printing.
    if (enemySet === 'carnomorphsRedux') return RX_CARNOMORPH_EVENT_CARDS;
    if (enemySet === 'carnomorphs') return carnomorphRedux ? RX_CARNOMORPH_EVENT_CARDS : CARNOMORPH_EVENT_CARDS;
    if (enemySet === 'voidseeders') return VOID_EVENT_CARDS;
    if (enemySet === 'chytrids') return CHYTRID_EVENT_CARDS;
    return rules === 'original' ? ORIGINAL_EVENT_CARDS : EVENT_CARDS;
}

/** The Attack cards of one printed deck, under the same rules as `eventDeckFor`. */
export function attackDeckFor(rules, enemySet, carnomorphRedux = false) {
    if (enemySet === 'carnomorphsRedux') return RX_CARNOMORPH_ATTACK_CARDS;
    if (enemySet === 'carnomorphs') return carnomorphRedux ? RX_CARNOMORPH_ATTACK_CARDS : CARNOMORPH_ATTACK_CARDS;
    if (enemySet === 'voidseeders') return VOID_ATTACK_CARDS;
    if (enemySet === 'chytrids') return CHYTRID_ATTACK_CARDS;
    return rules === 'original' ? ORIGINAL_ATTACK_CARDS : ATTACK_CARDS;
}

/** The deck a state actually holds, read off the state itself. */
export const eventDeckOf = state => eventDeckFor(state.rules, state.enemySet, !!state.carnomorphRedux);
export const attackDeckOf = state => attackDeckFor(state.rules, state.enemySet, !!state.carnomorphRedux);
