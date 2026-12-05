# Solo & Bot Rules — setup, sequence and choices

**Источник:** `EU4/5389EBB68D1FB5F9F5E5C9F0268764067BBC79E1_Europa_Universalis-Solo_and_Bot_Rules-2.0-single_pages.pdf`, второе печатное издание 2023, физические и напечатанные страницы 1–3. Текст оригинала сохранён на английском; значки переданы в квадратных скобках. Ссылки на страницы относятся к исходным книгам. Следующие разделы и схемы действий бота в эту партию не входят.

## Table of Contents

| Раздел | Стр. | Раздел | Стр. |
|---|---:|---|---:|
| Solo Games | 1 | Bot Warfare | 4 |
| Multiplayer Games | 1 | Substitute Bots | 6 |
| Bot Basics | 1 | Bot Realms | 6 |
| Difficulty Level | 2 | Main Turn Structure | 7 |
| Sequence of Play | 2 | Defend Action | 8 |
| Choice Processes | 3 | Siege Action | 8 |
| Bots & Ideas | 3 | Colonize Action | 9 |
| Token Limitations | 4 | Event Action | 9 |
| Rebel Dice Rolls | 4 | Military Action | 10 |
| Bot Trade | 4 | Diplomacy Action | 11 |
| Bots & Alliances | 4 | Naval Action | 12 |
| Covert Actions | 4 | Papal Curia Action | 12 |
| Explore Action | 13 | Spy Action | 13 |
| Unrest Action | 14 | Convert Action | 14 |
| Focus Action | 14 | Idea Action | 14 |
| Bot Peace Resolution | 15 | Land Battle Resolution | 16 |
| Naval Battle Resolution | 16 | | |

## Solo Games

Most solo games are set up in the same manner as a 3-player game. The difference is that your two Opponents, rather than being human players, will be PRs run by Bots.

All of your actions as a player will be governed by the normal rules, and you play to score the most [Prestige] as normal. Bots will also score [Prestige] during the course of the game.

## Multiplayer Games

If you would like to play a multiplayer game that includes Bots, simply fill any PR slot in a scenario with a Bot (e.g., playing a 4-player scenario with 2 human players and 2 Bots).

For instructions on how to replace a human player with a Bot in an ongoing game, see page 6.

## Bot Basics

Bots are PRs whose behavior is dictated by a series of flowcharts and a deck of cards called the Bot Deck. Each Bot Realm has a different Bot Deck composition and individual targeting charts for diplomatic and military Actions.

These flowcharts consider the current game situation when determining a Bot's course of action, but Bots are of course not as flexible as human Opponents. Therefore the Bots do take some short-cuts here and there, and do not always adhere to the same rules as human players. To make them unpredictable, a fair bit of randomness has been built into their decision making.

### Bot Setup

Set the game up as described in the 'Game Setup' section on page 6 of the main rules. For each Bot, use the Setup Card, or setup described in the chosen scenario, for the appropriate Realm, with these amendments:

Bots use the **Bot Mat** on the reverse side of the regular Player Mats. Set up [Towns] and **Bot Power** ([Bot Power]) cubes (9 [cubes] is the default), of the appropriate color on each Bot Mat, and keep the Bot's Army 1 miniature, Land Units, and Ships nearby.

Bots are set up as normal on the board, with a few exceptions: first, all [Vassal tokens] are replaced by [Towns] of the appropriate size. Second, place a Merchant only in the first Trade Node listed in the setup.

No Bot Army or Land Units are initially placed on the board. Instead, place any deployed Land Units in the Army area of the Bot Mat. In each Sea Zone with 1+ Ships or the Fleet, place only 1 of the Bot's Ships.

Manpower ([Manpower]) is calculated as normal from the Town tracks (and [Imperial Authority]), except that Bots always have a minimum of 3 [Manpower], no matter how few Towns they have.

Finally, compose a Bot Deck for each Bot Realm in use, removing the Bot Cards listed below its Targeting Charts. Place each Bot Deck next to its corresponding Bot Mat.

### Bot Power

Instead of Monarch Power, Bots pay for their Actions with Bot Power. [Bot Power] is not divided into different types of power, and **Available [Bot Power]** may be used for any type of Action a Bot takes. The spent [Bot Power] is then moved to the **Spent [Bot Power]** area on the Bot Mat. All [cubes] in Spent [Bot Power] are discarded in Phase 4.

Bots gain [Bot Power] according to the chosen difficulty level at the end of a Round. Gained [Bot Power] is taken from Supply and placed in the Available [Bot Power] area on the Bot Mat (if no [cubes] remaining in Supply, see p. 4).

**Discarded [Bot Power]** is returned to Supply.

### Bot Cards

Each Bot Deck initially has the same 24 cards, but individual Bots will have certain cards removed from their decks during game setup and at the start of a new Age.

Each card has one or more Actions named on it, and a [Bot Power] value. Whenever the Main Turn Structure (see p. 7) indicates, the Bot will draw a Bot Card, spend the indicated [Bot Power], and perform one of the Actions named on it (most often the top one).

Each of these Actions and how they are executed are described on pages 8–14.

The **War Action** replaces the Action(s) named at the top if the Bot is at War.

Some of the Bot Cards display an icon signifying that the top Action Card from one of the Action decks should be discarded when this Bot Card is drawn ([Administrative Action Card] = Administrative, [Diplomatic Action Card] = Diplomatic, [Military Action Card] = Military).

**The Anatomy of a Bot Card — подписи схемы:** First Action; Second Action; Action image; War Action; Action cost in [Bot Power]; Action Card to discard; Bot Card ID number. На примере показана карта 15: Convert, Papal Curia, War: Military, стоимость 2 [Bot Power], сброс Administrative Action Card.

### Bot Mat

Bot Mats share many features with regular Player Mats, but Bot Mats do not have Treasury or Stability tracks, since Bots do not deal with Ducats or Stability.

Bot Mats also lack Monarch Power pools. Instead, they have an area for available and spent Bot Power ([Bot Power]) **1**, as well as four Focus areas **2**. The Focus areas are used for placing [Bot Power] that are spent when the Bot takes a FOCUS Action (see p. 14). The four Focus areas correspond with the four types of Milestones in the game.

All of a Bot’s [Manpower] is always either Available or Deployed in its Army. Units available for recruitment are kept in the Manpower Reserve **3**, and Deployed Units are placed in the Army area **4**. These are represented on the board by the Bot’s Army 1 miniature.

The Bot's State Religion is indicated by placing the appropriate Religion token in the State Religion slot **5**.

The bottom right is where a Bot's progress in Researched Ideas is tracked **6**. Once a Bot has Researched its first Idea of a Monarch Power type, place a Tag chit on the first space of the appropriate mini track. When another Idea of the same type is Researched, indicate this by moving the chit one space to the right along the mini track. Doing so gives the Bot access to certain bonuses (see 'Bots & Ideas', p. 3).

Bots have no Rulers, Generals, or Advisors.

### Difficulty Level

Before starting a game, you should decide what difficulty level you want to play at. Each Bot can be set to a different difficulty level, but the simplest solution is to choose the same level for all the Bots in your game. Try the "Easy" level for your very first Bot game.

The difficulty level can be altered by adjusting the strength of the Bots as follows:

| Level | [Bot Power] gained in Phase 4 each Round | [Bot Power] in Focus to score Milestone | Minimum [Bot Power] upon DoW on Bot | Units per recruit on DEF + MIL Actions |
|---|---:|---:|---:|---:|
| Easy | 6 | 3 | 5 | 7 |
| Normal | 7 | 2 | 5 | 9 |
| Hard | 8 | 2 | 6 | 9 |
| Very Hard | 9 | 2 | 7 | 11 |

## Sequence of Play

The sequence of play of the game is followed as normal, but Bots will not perform all the steps that human players do.

**1. Draw Cards Phase.** Bots do not draw Action Cards or Missions, and therefore ignore this phase. Events are placed on display as normal.

**2. Action Phase.** Bots, in the same manner as human players, take Turns in order.

**3. Peace & Rebels Phase.** Bots are affected by most of the steps in this phase. However, some of these steps are treated a little bit differently (see below).

**4. Income & Upkeep Phase.** In this phase all Bots will gain [Bot Power] according to the chosen difficulty level.

**5. Cleanup Phase.** This is performed as in a normal game. Bots update [Manpower], [Colonists], [Imperial Authority], and Imperial [Influence]. All Bot decks are reshuffled.

### Action Phase

When a Bot takes its Turn, refer to the Main Turn Structure chart (see p. 7) to determine the Action it will take.

**Action charts.** The charts for all Bot Actions are found on pages 7–14. Listed at the top of each Action chart is each path that leads to that chart (typically a Bot Card or another chart).

**Event Resolution.** Bots resolve Events using the EVENT Action (see p. 9). The General Event Rules and rules for Secondary Effects provided on this Bot Action are also used when applying effects to Bots from Events taken by other PRs.

**Passing.** Just like human players, Bots will eventually Pass. If a Bot Passes first, it gains 2 [Bot Power], and if it Passes second it gains 1 [Bot Power].

### Peace & Rebels Phase

Bots resolve each step as described below.

**A. Remove Casus Belli and Truces.** Bots remove Truces as normal. Bots never have any CB tokens.

**B. NPR Invasions.** Bots may suffer a maximum of 1 NPR Invasion. Resolve the NPR Invasion that will invade with the most NPR Units (resolve any ties alphabetically), then place the Bot's Army in the target Area and resolve the Battle.

**C. Rebels Siege or Move.** Resolved as normal.

**D. Peace Resolution.** Performed in Turn order as normal. Human players can resolve Peace with Bot Enemies as described in the main rules. When it is a Bot's turn to resolve Peace, it uses the flowchart on page 15.

If a Bot is now at Peace, remove the Bot’s Army from the map, unless the Bot has any [Towns] with [Unrest] or [Rebel Towns] on them in the Area where their Army is located.

If a Bot is Fully Annexed by a PR, see 'Replacing Bot Realms' on page 6.

**E. Prestige Penalties.** Resolved as normal.

**F. Interregnums.** Bots are not affected by this.

**G. Religious Dissent.** Bots gain a maximum of 1 [Unrest] in this step.

**H. Gain/Remove Unrest.** Bots gain 2 [Unrest] for being at War. Then, if a Bot has any Administrative Ideas it will remove 1–2 [Unrest] accordingly.

**I. Roll Rebel Dice.** Bots resolve this as described under 'Rebel Dice Rolls', on page 4.

### Income & Upkeep Phase

Bots only perform the steps below. Score Power Struggles and Crusades as normal.

**Refresh Bot Power.** Discard all spent [Bot Power] and replenish Available [Bot Power] according to chosen difficulty level.

Bots gain +1 [Bot Power] if they have 20+ Small [Towns] or 8 Large [Towns] in play (+2 [Bot Power] if both).

**Bot Emperor – Imperial Authority and Bot Power.** If the Emperor is a Bot, roll a die to see if [Imperial Authority] increases or decreases, as described for NPR Emperors on page 45 of the main rules.

A Bot Emperor then gains extra [Bot Power] equal to the [Diplomatic Power] + [Military Power] provided by the current [Imperial Authority] level. A Bot Emperor gains 1 [Prestige] if at +6 [Imperial Authority].

**Papal Controller bonuses.** If a Bot is the Papal Controller, it gains 1 [Bot Power]. If it has Uncontested Control of the Curia, it also scores [Prestige] equal to the number of Catholic PRs minus one (max. 3 [Prestige]).

### Cleanup Phase

Bots only perform the steps below. The Status Mat is updated as normal.

**Update Manpower Reserve.** Update Bots' [Manpower] to match their Town Track (and [Imperial Authority]) as normal (min. [Manpower] is 3). Always return Units from the Manpower Reserve to Supply first if [Manpower] has been reduced.

**Colonists.** Bots gain [Colonists] for Colonial [Claims] as normal. Discard a Bot's [Colonists] if they have no Colonial [Claims], and there are no vacant Territories.

**All Bot-to-PR Alliances end.** All Alliances between Bots and PRs (if any) expire and these [Alliances] are removed. This has no further consequences for either party.

**Bot Emperor – Imperial Influence.** If the Emperor is a Bot, Imperial [Influence] is adjusted to match the current [Imperial Authority], and redistributed according to the prioritized list below. Repeat each step until there is no valid Area for that step, or there are no Imperial [Influence] left, before moving to the next step (tie breakers: Areas with Bot's [Alliance], then alphabetically):

1. The Elector Area where it would require the least [Influence] for the Bot to get the most [Influence] (more than any other PR).
2. Any Elector Area with available space.
3. Any HRE Area with available space.

**Reshuffle Bot Deck.** Used Bot cards are reshuffled into the deck according to the following rules:

- EVENTs are always reshuffled
- IDEAs are always reshuffled
- Set aside Bot Cards that were used for the FOCUS Action. These are not reshuffled.
- Reshuffle half of the remaining used Bot Cards (round up).

Any cards that are not reshuffled are removed for the remainder of the current Age.

### End of Age Routine

At the end of each Age, all Bot Cards are reset (according to the deck composition listed for that Bot Realm) and shuffled.

Bots do not remove any of their [Royal Marriages].

### Final Scoring

Bots score [Prestige] during Final Scoring in the exact same way as human players.

## Choice Processes

These general rules for Bot choice processes are used for all choices where no other criteria are given. They are also used when there is a need to break ties for other criteria.

### At War?

If the only active Wars are with Realms with no remaining Provinces (i.e., all Occupied), then treat a Bot as "not at War" for the purposes of all choices (except Peace Resolution).

### Realm Selection

Roll on the relevant Targeting Chart (Military or Diplomatic) for the Bot in question. See the 'Bot Realms' section for how to use these charts (p. 6).

When asked to pick a Realm within a certain Area (e.g., on a result on a Targeting Chart), prioritize Realms with a Capital in this Area, then by highest Tax Value of Provinces Owned in this Area, then random.

### Province, Area, & Sea Zone Selection

When given the option to select a Province, Area, or Sea Zone (to add [Unrest], to Siege, to invade, etc.), always do it in alphabetical order if no other preference is given.

When applying an effect that directly benefits the Bot, or hurts an Opponent, prioritize Provinces/Areas of the highest possible Tax Value (before alphabetic priority).

When applying an effect that directly hurts the Bot, or benefits an Opponent, prioritize Provinces/Areas of the lowest possible Tax Value (before alphabetic priority).

### Opponent selection

When applicable, always prioritize Opponents at War with the Bot. If no such candidate or more than one candidate, roll a die:

| Die roll | Select valid Opponent with … |
|---|---|
| 1–3 | highest [Prestige] |
| 4–6 | highest Tax Income |

In case of a tie, prefer human players before other Bots, then decide randomly.

## Bots & Ideas

Bots Research Ideas by taking the IDEA Action (see p. 14), and tagging chosen Ideas as normal. However, Bots do not take any Idea effects into account. Instead, Bots use their Bot Mats to track how many Ideas they have Researched of each Monarch Power type, receiving bonuses as follows:

| | 1–2 Ideas | 3+ Ideas |
|---|---|---|
| Admin. Ideas | Remove 1 [Unrest] in Phase 3H | Remove 2 [Unrest] in Phase 3H |
| Diplo. Ideas | Naval Battles: +1 Artillery Die; place +1 [Influence] when taking a DIPLOMACY Action | Naval Battles: +1 Artillery Die; place +2 [Influence] when taking a DIPLOMACY Action |
| Military Ideas | Land Battles: +1 Infantry Die | Land Battles: +1 Infantry Die; Siege 2 Tax Value per [Bot Power] spent during SIEGE Action |
