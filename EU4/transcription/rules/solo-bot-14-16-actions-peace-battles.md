# Solo & Bot Rules — Actions, Peace and Battle Resolution

**Источник:** `EU4/5389EBB68D1FB5F9F5E5C9F0268764067BBC79E1_Europa_Universalis-Solo_and_Bot_Rules-2.0-single_pages.pdf`, второе печатное издание 2023, страницы 14–16. Схемы записаны как направленные графы: зелёные стрелки — Yes, красные пунктирные — No, чёрные — следующий шаг. Значки обозначены словами в квадратных скобках. Для кубиков `[single Infantry]` — закрашенная пехота; `[double Infantry]` — закрашенная и контурная пехота; `[Artillery]` — результат с артиллерией.

## Стр. 14 — Unrest Action

**Вход:** Bot Cards: 13, 20, 21, 22, 23.

1. **UNREST → Owns any Provinces with [Unrest]?**
   - Yes → Remove [Unrest] from 2 Provinces Owned by Bot. (Prefer Capital, then Large [Town]) → **END TURN**.
   - No → узел 2.
2. **Has < 2 [Cores] in play, and can place a [Core]?**
   - Yes → узел 4.
   - No → узел 3.
3. **Owns all Provinces in eligible Area with higher total Tax Value than any current [Core] Area?**
   - Yes → Remove [Core] in play from Area with lowest total Tax Value → узел 4.
   - No → Perform second Action on card instead.
4. Place [Core] in eligible Area with highest total Tax Value.¹ → **END TURN**.

¹ Remove all other Bots' [Claims] from Areas where [Cores] are placed.

## Стр. 14 — Convert Action

**Вход:** Bot Cards: 15, 16, 17, 18, 19.

1. **CONVERT → Any Areas with Religious Dissent?**
   - Yes → узел 2.
   - No → Perform second Action on card instead.
2. **Is Catholic and all its Areas are Protestant, or vice versa?**
   - Yes → Change State Religion to majority Religion. Gain 1 [Bot Power]. (Lose 3 [Prestige] and one [Royal Marriage]. Move 5 [Influence]. Add [Unrest] and roll Rebel Dice.)² → **END TURN**.
   - No → узел 3.
3. **All Provinces in a dissenting Area Owned by Bot, or by Realms with same State Religion?**
   - Yes → Convert Area to State Religion. Score 2 [Prestige]. (Prefer Area with own [Towns] of most Tax Value) → **END TURN**.
   - No → Perform second Action on card instead.

² Same procedure as the **Change State Religion** Action on page 13 of the main rules.

## Стр. 14 — Focus Action

**Вход:** Bot Cards, 2nd Action: 16, 17, 18, 19, 20, 21, 22, 23.

1. **FOCUS → [Cube] in any Focus area already?**
   - Yes → Place the [Bot Power] spent in this Focus area → узел 2.
   - No → Place the [Bot Power] spent in the Focus area named on the card → узел 4.
2. **Now has 2/3 [Cubes] in this Focus area?³**
   - Yes → узел 3.
   - No → узел 4.
3. **Milestone matching Focus type is available?**
   - Yes → Score Milestone matching Focus type. Gain 2 [Bot Power] and score [Prestige] as normal → Discard all [Cubes] from Focus area → узел 4.
   - No → Score 3 [Prestige] → Discard all [Cubes] from Focus area → узел 4.
4. Put aside Bot Card. (Not reshuffled this Age) → **END TURN**.

³ Depending on chosen difficulty level (see p. 2).

## Стр. 14 — Idea Action

**Вход:** Bot Card: 24.

1. **IDEA → [Cube] in any Focus area other than Economic?**
   - Yes → узел 2.
   - No → узел 3.
2. **Any available Ideas matching this Focus type?**
   - Yes → узел 4.
   - No → узел 3.
3. Roll: **Select Focus type: 1–2: Administrative, 3–4: Diplomatic, 5–6: Military** → узел 2.
4. Pick Idea matching Focus type. Tag this Idea and appropriate slot on Bot Mat's Idea Track with a chit. **Score [Prestige] as normal.** (Prefer unresearched Ideas, then random) → **END TURN**.

## Стр. 15 — Bot Peace Resolution

Follow normal sequence for Peace Resolution (main rules p. 29), and use this chart each time it is a Bot's turn to resolve one of its Wars.

1. **START → Automatic White Peace?**
   - Yes → End War. PRs (incl. Bots) lose 1 [Prestige] each → узел 18.
   - No → узел 2.
2. **Has achieved a Total Victory against NPR Enemy?¹**
   - Yes → Annex all of Enemy's *de jure* Provinces that are Controlled by Enemy or Bot (place [Town]). Unoccupied Vassals are released as NPRs. **Score [Prestige] = Tax Value of Annexed Provinces.** (Remove any other tokens from all Annexed Provinces.) → узел 18.
   - No → узел 3.
3. **At War with a human player?**
   - Yes → узел 4.
   - No → узел 6.
4. **Enemy PR Surrenders?**
   - Yes → Return all Provinces to their Lawful Owners. **Bot gains and Enemy loses 2 [Prestige], plus 2 [Prestige] per Tax Value returned by Bot to Enemy (max. 12 [Prestige]).** → узел 18.
   - No → **Army ≥ 2x Land Units Deployed by Enemy PR?²** Yes → узел 5; No → узел 10.
5. **Enemy PR currently has Tax Income lower than 8, and Occupies none of Bot's [Towns]?**
   - Yes → Return Provinces (incl. Capital) worth up to 5 Tax Value to Enemy. **Gain 2 [Prestige] per Tax Value returned.** → узел 17.
   - No → узел 9.
6. **At War with another Bot?**
   - Yes → **Army > Enemy Bot's Army.** Yes → узел 9; No → узел 10.
   - No → узел 7.
7. **At War with an NPR?**
   - Yes → **Army > [Rebel Units] in Bot's Areas.** Yes → узел 9; No → узел 11.
   - No → **END BOT PEACE RESOLUTION**.
8. **White Peace accepted by Enemy?³**
   - Yes → Return all Provinces to their Lawful Owners → End War. PRs (incl. Bots) lose 1 [Prestige] each → узел 18.
   - No → No Peace concluded → узел 20.
9. **Tax Value of Enemy's *de jure* Provinces Occupied by Bot > Tax Value of own [Towns] Occupied by Enemy?**
   - Yes → узел 14.
   - No → узел 11.
10. **Tax Value of Enemy's *de jure* Provinces Occupied by Bot ≥ Tax Value of own [Towns] Occupied by Enemy?**
    - Yes → Bot offers Peace on *Keep Current Board State* terms → **Peace Terms accepted by Enemy?⁴** Yes → узел 14; No → No Peace concluded → узел 20.
    - No → Bot offers White Peace → узел 8.
11. **Has 2+ [Unrest] in Areas without [Claim]?**
    - Yes → Bot offers White Peace → узел 8.
    - No → Bot will not offer or enforce Peace → узел 20.
14. **Anyone Occupies Enemy's Capital?**
    - Yes → Any Bot returning Capital to Enemy gains 2 [Prestige] and 4 [Bot Power]. Any Bot receiving Capital back loses 2 [Bot Power]. Human players pay/receive 10 [Ducats] as normal → узел 15.
    - No → узел 15.
15. **Enemy Occupies any of Bot's [Towns]?**
    - Yes → If possible, swap any: Enemy [Towns]/[Vassals] Occupied by Bot ↔ Bot's [Towns] Occupied by Enemy (of matching total Tax Value) → узел 17.
    - No → узел 17.
17. End War and keep current board state. **Score [Prestige] = Tax Value of retained Enemy Core Provinces.** → узел 18.
18. If Enemy still exists, flip War tokens to their Truce side. PRs on both sides may add [Claims] where they have lost [Towns]. (Bots add max. 1 [Claim]) → Remove Bot's [Claims] from Areas where Bot now Owns all Provinces. For each [Claim] removed, remove 2 [Unrest] from the [Claim]'s Area and score 2 [Prestige]. If able, and < 2 [Cores] in play, spend 1 [Bot Power] to place a [Core] here.⁵ → узел 20.
20. **Any remaining Wars to resolve during this step of Peace Resolution?** Yes → START. No → **END BOT PEACE RESOLUTION**.

¹ Bot must Occupy NPR's Capital and Provinces of Tax Value ≥ ½ of NPR Strength.  
² Units located on Distant Continents where the Bot has no [Town] do not count.  
³ NPRs always accept. Enemy Bots accept if they cannot enforce Peace, and have 2+ [Unrest] in Areas where they do not have [Claims].  
⁴ Enemy Bots only accept these terms if both Bot Armies are of equal size, and Tax Value of Provinces Occupied by either side is equal.  
⁵ Remove all other Bots' [Claims] from Areas where [Cores] are placed.

## Стр. 16 — Bot Land Battle Resolution

1. **LAND BATTLE → Any Enemy is a PR?**
   - Yes → узел 4.
   - No → Roll Battle Dice: # Infantry Dice = # Hostile Units. Assign Casualties: # Bot's Casualties = # [single Infantry]/[double Infantry] rolled → узел 2.
2. **Bot has Units remaining?**
   - Yes → Remove all [Rebel Units]/NPR Units → узел 8.
   - No → Remove all NPR Units. Remove [Rebel Units] = ½ initial # of Units in Bot's Army → Remove defeated Armies from the board → **END BATTLE**.
4. **Bot is attacker?**
   - Yes → **Facing multiple PRs?** Yes → Determine Main Defender. (See p. 5) → узел 5. No → узел 5.
   - No → Human player may Appoint General → узел 6.
5. **Battle is in (Main) Defender's Realm?** Yes → Human player may Appoint General → узел 6. No → узел 6.
6. Account for Military Ideas (e.g., “Noble Knights”) → Human player may play Battle Actions → Roll Battle Dice: Humans roll as normal. Bot(s) roll:

   | Mil. Ideas | Infantry Dice |
   |---:|---:|
   | 0 | 5 |
   | 1+ | 6 |

   Assign Casualties as normal. (See Main Rules, p. 27) → Human player's General receives an [Ill Health] per pair of [double Infantry] rolled by Bot → узел 7.
7. **Any Bot has Units remaining?**
   - Yes → **Enemy Retreats or has no Units left?** Yes → узел 8. No → Human player may play Battle Actions, then repeat узел 6 starting with Roll Battle Dice (Military Ideas are not re-applied by the loop).
   - No → Human player, if Active Player, receives 1 [Military Power] if it is their first Battle victory this Turn → Remove defeated Armies from the board → **END BATTLE**.
8. Resolving Bot receives 1 [Bot Power] if it is their first Battle victory this Turn.* → Remove defeated Armies from the board → **END BATTLE**.

## Стр. 16 — Bot Naval Battle Resolution

1. **NAVAL BATTLE → Any Enemy is a PR?**
   - Yes → узел 3.
   - No → Roll Battle Dice: # Artillery Dice = # Hostile Ships → **[Artillery] rolled ≥ 2 + adjacent Bot Ports?** Yes → Remove Bot Ship → **END BATTLE**. No → узел 6.
3. **Bot is attacker?**
   - Yes → **Facing multiple PRs?** Yes → Determine Main Defender. (See p. 5) → узел 4. No → узел 4.
   - No → Human player may Appoint Admiral → узел 4.
4. Human player may play applicable Battle Actions → Roll Battle Dice: Humans do **not** roll any dice. Bot(s) roll:

   | Dip. Ideas | Artillery Dice | Modifiers |
   |---:|---:|---|
   | 0 | 1 | +1 die per adjacent Bot Ship; −1 die if Battle Action or Admiral |
   | 1+ | 2 | +1 die per adjacent Bot Ship; −1 die if Battle Action or Admiral |

   Bot(s) score one hit per [Artillery] rolled. Treat every 2 adjacent Ports a Bot Owns and every 2 NPR Ships fighting on a Bot's side as an [Artillery] roll → узел 5.
5. **Bot vs. Bot?**
   - Yes → Remove Ship of Bot that scored the fewest hits. (Re-roll if tied) → узел 6.
   - No → Human player must assign Casualties. Any Admiral receives an [Ill Health] per pair of [double Infantry] rolled. (Alternate between Ship types when assigning hits.) → **Human player has Ships left?** Yes → Human player may receive 1 [Military Power], if Active Player. They steal 1 Light Ship if a Battle Action was played or if they have an Admiral → Remove Bot Ship → **END BATTLE**. No → узел 6.
6. Resolving Bot receives 1 [Bot Power] if first Battle won this Turn.* → **END BATTLE**.

\* **Note!:** The 1 [Bot Power] gained for the first Battle win of a Turn for the resolving Bot (Active Player) is in most cases already specified in the relevant Bot Action charts.

Paradox Interactive, Europa Universalis: The Price of Power™ Copyright© 2022 Paradox Interactive AB (publ) All rights reserved. Second printing: 2023.
