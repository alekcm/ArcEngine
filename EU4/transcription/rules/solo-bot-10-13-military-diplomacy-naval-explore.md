# Solo & Bot Rules — Military, Diplomacy, Naval, Papal Curia, Explore, Spy

**Источник:** `EU4/5389EBB68D1FB5F9F5E5C9F0268764067BBC79E1_Europa_Universalis-Solo_and_Bot_Rules-2.0-single_pages.pdf`, второе печатное издание 2023, страницы 10–13. Схемы представлены направленными графами: зелёные стрелки — Yes, красные пунктирные — No, чёрные — следующий шаг. Названия и формулировки источника сохранены; значки обозначены в квадратных скобках. Сноски Military напечатаны на странице 11 отдельно от сносок Diplomacy.

## Стр. 10 — Military Action

**Вход:** from PAPAL and SPY Actions + Bot Cards: 02, 03, 04; Bot Cards, War Action: 05, 06, 12, 15.

1. **MILITARY → At War?**
   - Yes → Select Enemy Realm with greatest strength.² (Prefer Opponent) → узел 10.
   - No → узел 2.
2. **Has [Claim]?**
   - Yes → roll a die → **Does roll match # on a non-Colonial [Claim]?** Yes → Select Realm for which this [Claim] is valid (Prefer Opponent, then highest NPR Strength) → узел 7. No → узел 3.
   - No → узел 3.
3. **Any Area with [Battleground] token adjacent to Bot?**
   - Yes → Place a [Claim] here → Select Realm for which this [Claim]/[Disputed Succession] is valid (Prefer Opponent) → узел 7.
   - No → узел 4.
4. **Bot has [Royal Marriage] with [Disputed Succession] side up, in Area adjacent to Bot?**
   - Yes → Select Realm for which this [Claim]/[Disputed Succession] is valid (Prefer Opponent) → узел 7.
   - No → узел 5.
5. **Go to Military Target Chart** (roll for target: if an NPR, place a [Claim]) → **Target is an Opponent?**
   - Yes → узел 6.
   - No → узел 7.
6. **Has Casus Belli?**
   - Yes → узел 7.
   - No → узел 22.
7. **Target is eligible¹, and Bot has < 4 [Influence] in target's Areas if it is an NPR?**
   - Yes → узел 8.
   - No → узел 5.
8. **Target's strength ≥ 2x Bot's strength?²**
   - Yes → узел 5.
   - No → узел 9.
9. **Declare War** on target. Spend 1 [Bot Power] to recruit 7/9/11 Units.⁴ → **Bot has NPR Allies with 2+ [Influence], adjacent to target?**
   - Yes → For each such Ally: remove 2 [Influence] from NPR's Areas, gain 2 [Bot Power], and flip the [Alliance] to the [Activated Alliance] side.³ → далее.
   - No → далее.
   - Targets may send Defensive CtAs (NPRs always do). Remove all Bot's [Influence] from all of target's Areas. → **DoW triggers Naval Battles?** Yes → **NAVAL BATTLE** (стр. 16; Resolve in alphabetical order if multiple Battles) → проверка Land Battles. No → проверка Land Battles.
   - **DoW triggers Land Battles?** Yes → **LAND BATTLE** (стр. 16; Resolve in alphabetical order if multiple Battles) → **END TURN**. No → узел 10.
10. **If Army < 3 Units:** Increase Army size to 3 Units → узел 11.
11. **Army size ≥ 2x target's strength?²**
    - Yes → узел 13.
    - No → узел 12.
12. **Has 4+ [Bot Power] left and more [Manpower]?**
    - Yes → Spend 2 [Bot Power] to recruit 7/9/11 Units.⁴ → узел 11.
    - No → узел 13.
13. **Army is on the map board?**
    - Yes → Check for MAC.⁵ → узел 14.
    - No → Place Army in own Area closest to Enemy. Check for MAC.⁵ (Prefer Area with Enemy, then closest to Enemy of greatest strength².) → **Triggers Battle?** Yes → **LAND BATTLE** (стр. 16) → **END TURN**. No → узел 15.
14. **Can Siege in current Area?**
    - Yes → **SIEGE** (стр. 8). Gain [Bot Power] = [Bot Power] spent on drawn Bot Card − 1.
    - No → узел 15.
15. **Hostile Units or Area 1–2 spaces away?** (incl. Naval Bridge⁵)
    - Yes → Move Army to Enemy Area in range. (Prefer: Largest Enemy force which is ≤ own Army. Then Area with own [Claim].) → **Triggers Battle?** Yes → **LAND BATTLE** (стр. 16) → **END TURN**. No → **END TURN**.
    - No → узел 16.
16. **Can place a Ship that would help, and has not placed Ship this Turn?**
    - Yes → Place Ship to extend Naval Bridge → **Triggers Battle?** Yes → **NAVAL BATTLE** (стр. 16) → **END TURN**. No → узел 15.
    - No → Move Army up to 4 spaces to non-Hostile Area closest to Enemy → **END TURN**.
22. **Is Papal Controller, can Call Crusade, and target is Muslim?**
    - Yes → Place Crusade token and [Claim] on target's Area. Score 1 [Prestige]. Recruit 2 Units → **END TURN**.
    - No → Place [Claim] on target. (Prefer adjacent, then Capital) → **END TURN**.

**END TURN:** Gain 1 [Bot Power] if won a Battle this Turn.

### Сноски Military (напечатаны на стр. 11)

¹ See DoW restrictions on page 22 of the main rules to determine target eligibility.  
² **Strength:** NPR, see main rules, page 36; PR = number of Deployed Units + Available [Manpower].  
³ Bot must remove one fewer [Influence] if it has a [Royal Marriage] on target Realm.  
⁴ Number of Units recruited per [Bot Power] spent is determined by the chosen Difficulty Level.  
⁵ Adjust Unit availability in Army based on MAC (see p. 5).

## Стр. 11 — Diplomacy Action

**Вход:** Bot Cards: 05, 06, 07, 08. **Ignore all Distant NPRs for the purpose of this Action.**

1. **DIPLOMACY → [Alliance] + [Royal Marriage] on any NPR adjacent to Bot?**
   - Yes → **Has higher Base Tax than NPR?** Yes → узел 4; No → узел 2.
   - No → узел 2.
2. **[Alliance] on any NPR adjacent to Bot?**
   - Yes → **Has double Base Tax of NPR?** Yes → узел 4; No → **Can enter Royal Marriage?** Yes → узел 9; No → узел 3.
   - No → узел 3.
3. **2+ [Influence] and no [Alliance] in any NPR adjacent to Bot?**
   - Yes → Select such NPR with highest Base Tax. (Prefer NPR Married to Bot) → **Alliance possible?¹** Yes → узел 7; No → узел 6.
   - No → **[Alliance] on any NPR, with < 2 [Influence]?** Yes → узел 5; No → узел 8.
4. **Has [Influence] ≥ NPR's Base Tax + Opponent [Influence] in NPR's Areas?** (Ignore >Papal States and Imperial [Influence])
   - Yes → Annex this NPR. Remove Bot's [Influence], equal to target's Base Tax + Opponent [Influence], from target Realm.² Score 3 [Prestige]. (Prefer Realm adjacent by land, then Realm with highest Tax Income.) → **Now Owns all Provinces in a new Area, and has < 2 [Core] in play?** Yes → If able, spend 1 [Bot Power] to place a [Core] in such Area. (Remove all other Bots' [Claims] from this Area) → **END TURN**. No → **END TURN**.
   - No → узел 5.
5. Select such NPR with highest Base Tax. (Prefer adjacent to Bot) → узел 6.
6. **Any free space in target's Areas?**
   - Yes → Add 2 [Influence]³ in target's Areas. (Prefer target's Capital) → **Alliance possible?¹** Yes → узел 7; No → узел 9.
   - No → **Covert Action:** Replace 2 Opponent [Influence] with 2 of Bot's [Influence] in target's Areas. (Prefer target's Capital) → **END TURN**.
7. Place [Alliance] on target's Capital, and add 1 [Influence] there if space → **END TURN**.
8. Go to **Diplomatic Target Chart** (roll for target) → **[Alliance] on target NPR?** Yes → узел 9; No → узел 6.
9. **Can enter Royal Marriage?**
   - Yes → Select such NPR with highest Base Tax → roll: 1–2 → узел 10; 3–6 → Place [Royal Marriage] on target's Capital → **END TURN**.
   - No → узел 10.
10. Add 2 [Influence] in Areas where no [Influence] has been placed this Turn. (Prefer target's Areas, then adjacent to Bot) → **At Peace and has 6+ [Bot Power] left?** Yes → узел 11; No → **END TURN**.
11. Go to **Diplomatic Target Chart** (roll for target, re-roll if same as any previous target this Turn) → **Any free space in target's Areas?** No → roll again at узел 11. Yes → **Has [Influence] < target's Base Tax?** No → roll again at узел 11; Yes → Spend 2 [Bot Power] to add 2 [Influence]³ in Areas of target Realm → **END TURN**.

¹ Alliance requires: Bot is at Peace and has < 3 [Alliances] in play, target is at Peace and is not Bot's Ally, and any Ally of target has fewer [Influence] than Bot in target's Areas.  
² Bot must remove one fewer [Influence] if it has a [Royal Marriage] on target Realm. Vassals of target are released as independent NPRs.  
³ If the Bot has researched any Diplomatic Ideas, it places additional [Influence] if it has [Influence cubes] in its Supply (Bot ignores limit of placing max. 2 [Influence] in the same Area): **1–2 Dip. Ideas: +1 [Influence], 3+ Dip. Ideas: +2 [Influence].**

## Стр. 12 — Naval Action

**Вход:** Bot Cards: 09, 10; Bot Cards, War Action: 11.

1. **NAVAL → Any Hostile Sea Zone adjacent to Bot's Ports or Ships?¹**
   - Yes → Place Ship in such Sea Zone (Prefer adjacent to Bot's Port, then alphabetical) → **NAVAL BATTLE** (стр. 16), Gain 1 [Bot Power] if victorious → **END TURN**.
   - No → узел 2.
2. **Any Sea Zone without Bot's Ships adjacent to Bot's Ports?**
   - Yes → Place Ship in such Sea Zone (Prefer adjacent to most Trade Nodes, then alphabetical) → узел 4.
   - No → узел 3.
3. **Has 5+ Ships on Main Map?**
   - Yes → узел 4.
   - No → **Any Main Map Sea Zone without Bot's Ships adjacent to any of Bot's Ships?** Yes → Place Ship in such Sea Zone (Prefer adjacent to most Trade Nodes, then alphabetical) → узел 4. No → узел 5.
4. **Has Ship adjacent to any Pirates?**
   - Yes → Remove all Pirates from such Trade Node. (Prefer node with own Merchant, then fewest Merchants) → **END TURN**.
   - No → узел 5.
5. **Draw a Trade Card:** All Bots that are eligible to trade in any node listed on this card will trade in the topmost node that they qualify for (for Inland Nodes, Bots also need an adjacent [Town]). Bots gain 3 [Bot Power] if this is a Distant Node and 2 [Bot Power] if not.² Every human player can collect Trade Income from any eligible node on this card where they have a Merchant. Resolving Bot gains 2 [Prestige] per human player who collects Income.³ → Move Merchant of Bots that gained [Bot Power] to topmost valid node on the card → узел 6.
6. **Has placed a Ship this Turn?**
   - Yes → **END TURN**.
   - No → **Has < 3 Colonial [Claims] and any Ship in, or adjacent to, an Explorable Sea Zone?** Yes → **EXPLORE** (стр. 13). No → **END TURN**.

¹ Ignore Distant Sea Zones if Bot does not have “QftNW”.  
² Bot's [Bot Power] income gets reduced by 1 for each Pirate in the node where it trades.  
³ If playing without Missions for human players, give no [Prestige] to Bots during this step.

## Стр. 12 — Papal Curia Action

**Вход:** Bot Card: 14; Bot Card, 2nd Action: 15.

1. **PAPAL CURIA → Has Catholic State Religion?**
   - Yes → узел 2.
   - No → Perform second Action on card instead.
2. **Is uncontested Papal Controller?**
   - Yes → **Age I or II?** Yes → узел 3; No → Perform second Action on card instead.
   - No → **Is Papal Controller, in Age I or II, and can use Excommunication to remove an Opponent's [Cardinal]?** Yes → узел 5. No → Place [Cardinal] in the #1 slot of the Papal Curia. (If now Papal Controller: Remove Excommunication on own Realm, if any) → **END TURN**.
3. **Adjacent to Area with 2+ Provinces Owned by Muslim Realms, and no active Excom./Crusade?**
   - Yes → Place Crusade token and a [Claim] on such Area. Score 1 [Prestige]. Recruit 2 Units if able. (Prefer Area where Bot has [Town]) → **MILITARY** (стр. 10): Select valid Crusade target, and skip directly to Declare War step.
   - No → узел 4.
4. **Any Catholic Opponents and no active Excom./Crusade?**
   - Yes → узел 5.
   - No → Perform second Action on card instead.
5. Excommunicate Opponent. Opponent loses 1 [Prestige] and 1 [Cardinal], and must discard 4 [Influence] from Catholic Areas → **END TURN**.

## Стр. 13 — Explore Action

**Вход:** from NAVAL and COLONIZE Actions + Bot Card: 11.

1. **EXPLORE → Has 3+ Colonial [Claims]?**
   - Yes → узел 9.
   - No → узел 2.
2. **Vacant Territory with a “1” adjacent to Bot's [Town]?¹**
   - Yes → узел 5.
   - No → узел 3.
3. **Has “Quest for the New World” Idea?²**
   - Yes → узел 4.
   - No → Research the “Quest for the New World” Idea for free. (Score [Prestige] as normal and update Bot's Idea Track) → **END TURN**.
4. **Vacant Territory with a “1” adjacent to Bot's Ships?¹**
   - Yes → узел 5.
   - No → **Can place a Ship in a Sea Zone where it can Explore?** Yes → Place Ship in such a Sea Zone. (Prefer adjacent to new Distant Trade Node when possible) → **Triggers a Naval Battle?** Yes → **NAVAL BATTLE** (стр. 16), Gain 1 [Bot Power] if victorious → **END TURN**. No → узел 5. No → узел 8.
5. Roll Exploration die:
   - **1 or 2** → узел 6.
   - **2 [skull] or 3 [skull]** → **Has 2+ [Bot Power] left?** Yes → Spend 1 [Bot Power] → узел 6. No → Remove a Ship from a Distant Continent (if any) → **END TURN**.
6. **Roll matches eligible³ Territory?**
   - Yes → Place [Claim] on an eligible³ Territory. Score 2 [Prestige] → узел 7.
   - No → **Any eligible³ Distant Provinces to discover?** Yes → Place [Claim] on such a Distant Province. (Prefer adjacent by land to Bot, then Distant Realm with highest Base Tax) → узел 7. No → узел 8.
7. If this is the first [Claim] on this Distant Continent, add all matching Trade cards.⁴ → **END TURN**.
8. **Could placing a Ship bring Bot within 3 spaces of a new Explorable Sea Zone?**
   - Yes → узел 10.
   - No → узел 9.
9. **Any Colonial [Claim] is connected to Capital Area through a chain of Areas with Bot's [Towns] and/or Ships?**
   - Yes → **Has 2+ [Colonists]?** Yes → **COLONIZE** (стр. 9). No → Gain 1 [Bot Power] + 1 [Colonist] → **END TURN**.
   - No → **Could placing a Ship bring Bot closer to establishing a connection?** Yes → узел 10. No → Score [Prestige] = 2 + [Colonists]. Discard Bot's [Colonists] + Colonial [Claims] → **END TURN**.
10. Place Ship in a Sea Zone that qualifies. (Prefer shortest route) → **Triggers a Naval Battle?** Yes → **NAVAL BATTLE** (стр. 16), Gain 1 [Bot Power] if victorious → **END TURN**. No → **END TURN**.

¹ Ignore Territories where Bot already has a [Claim].  
² If Bot is >Castile (or >Portugal), and, 1. Bot has not Researched “QftNW”, 2. Bot has not yet picked an Event, and 3. *Christopher Columbus* (or *Casa da Índia*) Event is on display: Then, pick that Event, and select option A (paying for this Action counts as covering the [Bot Power] cost of Researching “QftNW”).  
³ Distant Province/Territory must be adjacent to Bot's [Town] or Ship. Territories must match rolled number.  
⁴ Shuffle any set-aside Trade Cards matching the number on this Distant Continent into the Trade Deck.

## Стр. 13 — Spy Action

**Вход:** from DEFEND Action + Bot Cards, 2nd Action: 13, 14; Bot Cards, War Action: 13, 14.

1. **SPY → At War with any Opponent?**
   - Yes → Select such Opponent → **Opponent has 3+ [Unrest]?** Yes → **Covert Action:** Opponent must roll Rebel Dice → **END TURN**. No → **Covert Action:** Add 2 [Unrest] to Opponent's [Towns] → **END TURN**.
   - No → **At War with NPR?** Yes → **MILITARY** (стр. 10). No → Select Opponent → **Covert Action:** Add 2 [Unrest] to Opponent's [Towns] → **END TURN**.
