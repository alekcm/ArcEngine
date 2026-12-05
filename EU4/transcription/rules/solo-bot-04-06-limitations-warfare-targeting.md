# Solo & Bot Rules — limitations, warfare and Bot Realms

**Источник:** `EU4/5389EBB68D1FB5F9F5E5C9F0268764067BBC79E1_Europa_Universalis-Solo_and_Bot_Rules-2.0-single_pages.pdf`, второе печатное издание 2023, физические и напечатанные страницы 4–6. Значки переданы в квадратных скобках; страницы в ссылках — страницы оригинальных книг. Текст стр. 5 продолжается в начале стр. 6. Блок-схемы стр. 7–16 и отдельные таблицы целей в эту партию не входят.

## Token Limitations

### Cubes

If a Bot has no more [cubes] in its Supply when it should gain [Bot Power] or place [Influence] on the map, first retrieve [cubes] from Spent [Bot Power]. Then, take [Influence] from Areas where it has neither an [Alliance] nor a [Royal Marriage], prioritizing Areas furthest from the Bot's Capital Area. If there are no such Areas, take [Influence] from Areas of the Ally with the lowest Base Tax, and then from Available [Bot Power].

### Towns

If all 20 Small [Towns] on a Bot mat have been placed on the Map board, give that Bot a +20 Income tile (with its Bot side face-up) and place the remaining 20 [Towns] from the Bot's Supply onto its Town Track. A Bot with a +20 Income tile receives an additional [Bot Power] in Phase 4. The +20 Income tile must be returned to the Supply if the Bot later falls below 20 Small [Towns].

If a Bot runs out of [Towns] they will not Siege any new Provinces or Colonize any Territories. If this is still the situation in Phase 5, it triggers Final Scoring.

### Claims & Core Tokens

The Bot will only use the [Claim tokens] numbered from 1–6 as [Claims], while those numbered 7–8 will only be used for the [Cores] on their reverse side.

When a Bot needs to place a [Claim] but all tokens are in play, they will first take a non-Colonial Distant [Claim], then the [Claim] on the Main Map Area with lowest total Tax Value. Ties are solved by picking the [Claim] furthest away from Bot's Capital Area, then alphabetically (by Area name).

### Other Limited Tokens

If required to remove another type of token (e.g., to perform an Action or resolve an Event), Bots will pick alphabetically but prefer to remove tokens that hurt them directly; they avoid removing directly beneficial tokens.

## Rebel Dice Rolls

| Грань Rebel Die | Результат для бота |
|---|---|
| Rebellion (флаг) | Rebellion |
| Lose 1 Monarch Power (куб) | Lose 1 [Bot Power] |
| Exhaust 1 Manpower (фигура) | Lose 1 [Bot Power] |
| Lose 2 Ducats (монета «2») | Lose 1 [Bot Power] |
| Пустая грань | No effect |
| Remove 1 Unrest | Remove 1 [Unrest] |

Bots roll Rebel Dice for all of their [Unrest] at once, not Area by Area, and they roll a maximum of 5 Rebel Dice.

A Bot can lose a maximum of 1 [Bot Power] each time it has to roll Rebel Dice, regardless of the number of dice rolled.

Use standard Bot choice processes (see p. 3) for applying Rebellions and removing [Unrest], except that they will always apply Rebellions in the Area where their Army is located (if possible).

Bots place a [Claim] in the Area if one of their Provinces are Liberated by Rebels.

## Bot Trade

The Bot uses only one Merchant. The Bot's Merchant is only used as a marker to indicate where it traded last, and to determine the removal and auto-resolution placement of Pirates.

Each Pirate reduces Bot Trade Income by 1 [Bot Power] in the Trade Node in question.

Bots have no Trade Power ([Trade Power]) and their Ships do not occupy Trade Protection Slots.

### Bots Trading

Bots Trade as a part of their NAVAL Action (see p. 12). That Action's chart also covers passive Trade Income for other Bots that are eligible to collect Trade Income.

A Bot's Merchant is never exhausted.

### Humans Trading

When a human player takes a *Trade* Action, eligible Bot Realms (see main rules, p. 34) may collect passive Trade Income as follows:

- **In a maritime Trade Node:** All Bots gain 2 [Bot Power] for Main Map Nodes and 3 [Bot Power] for Distant Nodes.
- **In an inland Trade Node:** All Bots gain 2 [Bot Power] if they also have at least one [Town] adjacent to the selected Node.

A Bot is <u>not</u> required to have a Merchant present in a node in order to collect passive Trade Income from it, but will move its Merchant to that Trade Node once it collects Trade Income.

If the human player has the “Mercantilism” Idea, and has 3+ [Trade Power] from Key Provinces, reduce the Bot income by 1 [Bot Power].

## Bots & Alliances

Bots make Alliances with NPRs, but will never enter into an Alliances with an Opponent, unless through an Event (in which case the Alliance is terminated in Phase 5).

How Bots are affected by Alliances upon DoW is covered in the 'Bot Warfare' section and the MILITARY Action chart.

## Covert Actions

Bot Actions labeled Covert Action can be negated as normal with *Counterespionage*.

Bots will never counter Covert Actions directed at them.

## Bot Warfare

A human player waging War on a Bot will follow the normal rules of Warfare from the main rules. When determining how the Bot interacts with its Enemy, use these rules.

### Bot DoWs

Bots Declare War via the MILITARY Action (see p. 10). Resolve any Battles triggered alphabetically by Sea Zone and Area.

### DoW on a Bot

When a War is Declared upon a Bot or their Ally, handle steps 3 and 4 of the *Declare War* Action sequence (main rules p. 16) like so:

**3. Calls to Arms**

- A Bot will always refuse all Offensive CtAs.
- A Bot will always accept a Defensive CtA (see main rules, p. 32) unless already at War with an Opponent. A Bot Emperor will activate *Defending the HRE* if it can.
- A Bot will send Defensive CtAs to all valid Allies that are adjacent to the Aggressor. The Bot discards 1 [Influence] from its Ally's Realm, gains 2 [Bot Power] and flips their [Alliance] to the [Active Ally] side for each such NPR Ally.
- Bots do not have access to Allied Units.

**4. Gaining [Bot Power] and Recruiting**

- Targeted Bots, and Bots joining the War by accepting a CtA from an NPR, gain 1 [Bot Power].
- If, following this, the Bot has less than the “Min. [Bot Power] upon DoW on Bot” (see p. 2) in Available [Bot Power], it gains [Bot Power] until it reaches this minimum.
- Then, if it has any Available [Manpower], the Bot immediately spends 1 [Bot Power] to recruit 7/9/11 Units (see p. 2), and checks for MAC if the Army is on the map board.

### Recruiting Units

Bots always recruit Units to the Army area of their Bot Mat; placing the Bot's Army miniature on the map is handled in a separate step of the charts. A Bot's Manpower is calculated in the same way as for human players during setup and updated during Phase 5, except that Bots always have a minimum of 3 [Manpower]. All Units in a Bot's Manpower Reserve count as Available [Manpower]. Bots never have Exhausted [Manpower].

Bots recruit as many Units as indicated by the Action they are executing, up to the limit of their [Manpower]. If [Manpower] is lower than the number of Units they have paid to recruit, the Bot still spends the [Bot Power] in full but only gets the number of Units that remain in [Manpower].

### Army Movement

The Bot’s Army miniature is only placed on the map when it is required for a MILITARY or DEFEND Action, or to face an NPR Invasion. The DEFEND Action allows the Bot’s Army to ‘teleport’ inside its own Realm if necessary. For the MILITARY Action, the Army can be placed in any of the Bot's Areas on the map, if it is not already on the map.

When a Bot’s Army is placed in an Area on the map, the Bot's MAC for the Area in question is always checked.

#### Maximum Army Capacity (MAC)

While a Bot's Army may suddenly appear in various locations on the map (in ways that the Armies and Units of human players cannot), the number of Units that they can actually use in a Battle is determined by their MAC in the Area in question.

MAC simulates a Bot's ability to muster Units locally, and their ability to transport Units there from other parts of their Realm.

If Army size exceeds MAC when doing a MAC check, the excess Units are laid down on their side to signify their unavailability.

Conversely, if MAC exceeds the number of available (upright) Units when doing a MAC check, stand any laid down Units up until reaching MAC. Units are also stood up if the Army is removed from the board.

Unavailable (laid down) Units take no part in Battles fought by the Bot's Army. They cannot score hits on the Enemy, and they cannot be removed as Casualties.

| Area status | MAC |
|---|---|
| Area has land connection* to Bot’s Capital | Unlimited |
| Area has no land connection* to Bot’s Capital | Bot’s MC† for the Area + 3 (minimum 9 if a Naval Bridge closes the only gap in an otherwise valid land connection*) |

\* A continuous chain of Bot's [Towns], in all intermediate Areas, from Army to Capital.  
† See page 22 of the main rules.

#### Movement reach

For the MILITARY Action (not DEFEND), once the Bot Army is on the map, it can normally move 2 spaces (Areas) like any PR Army, must end movement when entering a Hostile Area (but not a Neutral Area).

A Bot’s Naval Bridges can always be crossed by up to 9 Units. If a Bot Army needs to cross a Naval Bridge during a MILITARY Action, any excess Units are laid down on their side to indicate that they are unavailable until the the next time the Bot checks for MAC. These Units will not take part in any Battles while laid down.

Bots ignore Mountain border limitations.

Bots must remove one [Influence] from Neutral Areas they move into (if any), and may not move into Neutral Areas where they have [Claims].

### Ship Placement

Bots place just one Ship token in each Sea Zone, and they never occupy Trade Protection Slots or actually move around. Each Ship token represents the presence of the Bot’s navy, and not a single Ship.

Whenever a Bot places a new Ship via a NAVAL, EXPLORE, DEFEND, or MILITARY Action, it must pick a Sea Zone adjacent to one of its Ships or Ports. If this is a Hostile Sea Zone, it triggers a Naval Battle.

### Land Battles

A Bot's Army triggers Land Battles in the same manner as human players' Units and Armies (see p. 27 of the main rules). On a Bot's Turn, this will frequently happen during a MILITARY or DEFEND Action.

When a Bot as the Active Player wins its first Battle of a Turn, it receives 1 [Bot Power].

For each Battle, follow the instructions below or use the chart on page 16.

#### Land Battles vs. Opponents

When Bots face Opponents (human or Bot) in Battle, follow the normal Battle Sequence (see p. 26 of the main rules).

Bots generally roll 5 Infantry Dice in every Battle Round. A Bot with at least one Military Idea gets to roll an extra Infantry Die. Bots never use Military cards or Generals. Count all of a Bot’s Units as Infantry. Bots never retreat.

#### Land Battles vs. Rebels/NPRs

When a Bot fights an NPR or Rebel force, always roll a number of Infantry Dice equal to the number of [Rebel Units]/NPR Units present. Every [single Infantry] or [double Infantry] result rolled counts as a Casualty for the Bot’s Army.

If the Bot has any remaining Units after this, it wins the Battle. Any [Rebel Units] are removed.

If all of the Bot’s Units were eliminated, the Bot loses. If a Bot loses against Rebels, a number of [Rebel Units] equal to half of the initial strength of the Bot’s Army are removed.

#### Bot fighting alongside NPR/PR

A Bot rolls Battle Dice as normal when fighting alongside an NPR; assign casualties in the manner described under 'Fighting Multiple Enemies' in the main rules (p. 27).

When defending alongside another Bot, treat the Bot with the biggest Army as the Main Defender and apply their Military Ideas bonus (if they have any).

When a Bot fighting alongside a human player, the human player is always treated as the Main Defender.

### Naval Battles

A Bot's Ships trigger Naval Battles under the same conditions as those of human players (see p. 28 of the main rules). On a Bot's Turn, this may happen during a NAVAL, EXPLORE, MILITARY, or DEFEND Action.

When a Bot as the Active Player wins its first Battle of a Turn, it receives 1 [Bot Power].

For each Battle, follow the instructions below or use the chart on page 16.

#### Naval Battles vs. Opponents

When a Naval Battle occurs between a Bot and an Opponent, only the Bot rolls dice.

Roll 1 Artillery Die, plus an Artillery Die for each Ship the Bot has in adjacent Sea Zones. If the Bot has at least one Diplomatic Idea, it rolls an extra Artillery Die. If a human player has an Admiral or plays an applicable Battle Action when facing a Bot in a Naval Battle, the Bot rolls one fewer Artillery Die.

The Bot scores one automatic hit for every 2 Ports it Owns facing the Battle's Sea Zone, plus 1 hit for every [Artillery result] rolled.

If a human Enemy’s Ships are all sunk, the Bot wins and its Ship stays on the map. Otherwise, the Bot loses and must remove its Ship. If a human player who wins has an Admiral, or has used a Battle Action, they capture a Light Ship.

If two Bots fight each other, the Bot scoring the most hits wins. Re-roll if tied.

#### Naval Battles vs. NPRs

When a Bot fights a Naval Battle versus an NPR, always roll a number of Artillery Dice equal to the number of NPR Ships.

If the number of [Artillery results] rolled ≥ 2 + Bot's adjacent Ports, the Bot loses and must remove its Ship. If less than this, the Bot wins, and its Ship stays on the map.

#### Bot fighting alongside NPR/PR

When a Bot Ship fights alongside NPR Ships, roll dice in the same way as you normally would for a Bot vs. Opponent Naval Battle, treating every second NPR Ship fighting on a Bot's side as if they rolled an extra [Artillery result].

If a Bot fights alongside another PR (human or Bot), determine the Main Defender as in a Land Battle and treat the Main Defender as if it has 3 NPR Ships fighting on its side. Remove Bots' Ships if their side loses.

## Substitute Bots

### Replacing Bot Realms

Bot Realms can be eliminated via Full Annexation or scenario-specific rules.

Remove all of the eliminated Bot's tokens from play (unless a scenario says otherwise).

Select a new NPR/DNPR to turn into a Bot. If undefined by scenario rules, players should try to pick the NPR most capable of competing on level terms with the other PRs.

If the eliminated Bot Realm has native Events in the Event deck, try to pick a featured Realm with Events that can replace the eliminated Bot's Events. If this is not possible, replace them with B-Events instead. If there are no B-Events remaining, keep Events as they are and only execute effects that still apply when resolving these Events.

Place 3 Units in the Bot's Army and put the Bot's [Towns] on all Provinces currently Owned by the chosen NPR. The new Bot inherits the [Prestige] score, Ideas, and completed Milestones from the Bot it replaces. Otherwise, set the Bot up as normal (see p. 1).

### Replacing Humans

To replace a human player with a Bot between Rounds, flip their Player Mat to its Bot Mat side and convert their resources as follows:

**Calculating Bot Power:**

- Each [Monarch Power] ([Administrative Power], [Diplomatic Power], or [Military Power]) = 1 [Bot Power]
- Every 5 [Ducats] = 1 [Bot Power] (max. 5)
- Each positive [Stability] = 1 [Bot Power]
- Each negative [Stability] = −1 [Bot Power]
- Each [Interest token] = −1 [Bot Power]
- Minimum is “Min. [Bot Power] upon DoW on Bot” (see p. 2) and maximum is 15 [Bot Power]

**Other Resources:**

- Replace every [Vassal token] with a [Town] matching the Province size.
- In each Sea Zone with any Ships (incl. the Fleet), remove all except 1 Ship.
- Remove all Armies from the Map Board
- Put all Deployed Units into the Army, and the rest into the Manpower Reserve.
- Remove all cards from the Bot Deck that have a FOCUS Action matching Milestones achieved by the player.
- On the Bot Mat, mark the number of Ideas of each type that the player Researched (max. 3 each).

## Bot Realms

Each Bot Realm consists of:

1. A list with the IDs of the Bot cards that should be <u>removed</u> from their Bot deck in each Age of the game.
2. Two Targeting Charts that are specific to that Realm.

The Bots are otherwise set up according to the chosen scenario and the rules on the first page of this booklet.

### Targeting Charts

Each Bot Realm has a Military and a Diplomatic Targeting Chart. When indicated by a Bot's action flowchart, roll a standard die to determine the Realm targeted by the Action.

These charts can be found in the scenario booklet(s).

#### Target types

There are three types of targets in the charts:

- Realms (e.g., ›Venice or ›Bohemia)
- “Owner of [Province]”, e.g., Alexandria (read as “Lawful Owner of” if Occupied)
- “Realm in [Area]”, e.g., RHINELAND
  - Prefer valid Realms with their Capital located in this Area
  - Then select valid Realm by highest Tax Value of Provinces Owned in this Area
  - Then pick alphabetically

#### Placing Claims on NPRs

When rolling on a Military Targeting Chart, if the target is an NPR, place a [Claim] as soon as a valid target has been rolled. Normally the [Claim] is placed in the NPR’s Capital Area, but for all “Owner of [Province]” and “Realm in [Area]” results, the [Claim] is placed in the named Area or where the named Province is.

#### Vacant Territories as targets

If the Bot's rolled target is a vacant Territory, the Bot places a [Claim] here and ends its Turn if it has “QftNW”, and treats it as an invalid target if it does not have “QftNW”.

#### Invalid Targets

If a target Realm is not valid (see below), roll between children nodes unless a preferred substitute is listed. If no (valid) descendant nodes, backtrack to sibling nodes, increasing the die value to the next branch with a valid target (wrap around if necessary). If no valid sibling nodes, backtrack to cousin nodes (increasing the die value as described above).

If a substitute target is invalid, roll between children nodes of the original target.

**Invalid Military Targets:**

- Target is a Vassal of another Realm → **Substitute:** Select Overlord instead
- All of target’s Provinces are Owned by PRs or DNPRs → **Substitute:** Select Owner of target’s Capital instead.
- Target is Allied with the Bot
- Target has a Truce with the Bot
- Target is an Opponent who has Passed, or an NPR Ally or HRE Subject of such
- Bot has 4+ [Influence] in NPR target's Areas
- All of target’s Provinces are already Owned by the Bot

**Invalid Diplomatic Targets:**

- Target is an Opponent
- Target is at War with the Bot
- Target is a DNPR with 10+ Base Tax
- All of target’s Provinces are already Owned by other Realms (PRs or DNPRs)

### Bot Emperor

If a Bot Realm holds the Emperor of the HRE, treat the increase and decrease of Imperial Authority ([Imperial Authority]) as you would for NPR Emperors (see main rules, p. 45).

Any additional [Diplomatic Power] or [Military Power] provided by the current [Imperial Authority] value, will be added to the [Bot Power] that the Bot gains at the end of the Round. [Imperial Authority] is also added to the Bot’s [Manpower].

A Bot Emperor will always come to the defense of its Imperial Subjects if they are attacked by a Realm outside the HRE, unless they are already at War with an Opponent or the Imperial Subject under attack. When activating the *Defending the HRE* ability by accepting such a CtA, the Emperor will gain [Bot Power] equal to [Imperial Authority]. Treat all HRE Areas as if connected to Emperor’s Capital by land for MAC purposes when *Defending the HRE*.

A Bot Emperor will also defend member states that are attacked by other HRE members, if the attacker has no CB.

Imperial [Manpower] is <u>not</u> in use when the Emperor is a Bot ([Imperial Authority] is still added to their regular [Manpower]).

Imperial Election rules are <u>not</u> in play if the Emperor is a Bot.

### Bot HRE Members

Bot Realms that are members of the HRE (but not Emperor) lose 1 [Bot Power] when *Defending the HRE* gets activated. This does not apply if they are already at War (incl. through the DoW triggering *Defending the HRE*).
