# Solo & Bot Rules — Main Turn, Defend, Siege, Colonize, Event

**Источник:** `EU4/5389EBB68D1FB5F9F5E5C9F0268764067BBC79E1_Europa_Universalis-Solo_and_Bot_Rules-2.0-single_pages.pdf`, второе печатное издание 2023, физические и напечатанные страницы 7–9. Блок-схемы записаны как направленный граф: у каждого вопроса явно указаны ветви Yes/No, у результата кубика — интервалы; ссылки на другие схемы сохранены. Значки в квадратных скобках. `[Bot Power] left` — оставшиеся Available Bot Power, `Spent` — уже потраченные.

## Стр. 7 — Main Turn Structure

**Легенда оригинала:** прямоугольник — Action; шестиугольник — Question; зелёная стрелка — Yes; красная пунктирная — No; чёрная — Move on. Номера в углах переходов обозначают страницы схем.

### Граф

1. **START → [Bot Power] left = 0, or cannot take more Turns this Round?**
   - Yes → узел 2.
   - No → узел 3.
2. **Has picked Event?**
   - Yes → **PASS:** First to Pass: Gain 2 [Bot Power]. Second to Pass: Gain 1 [Bot Power].
   - No → **EVENT** (стр. 9).
3. **Is under attack by Enemies or Rebels?**¹
   - Yes → **DEFEND** (стр. 8), Spend 1 [Bot Power].
   - No → узел 4.
4. **Army on map board and can Siege in same Area?**
   - Yes → **SIEGE** (стр. 8).
   - No → узел 5.
5. **Has 3+ [Bot Power] left and 1+ [Colonist]?**
   - Yes → **COLONIZE** (стр. 9), Spend 2 [Bot Power].
   - No → узел 6.
6. **Spent [Bot Power] > [Bot Power] left?**
   - Yes → узел 7.
   - No → узел 8.
7. **At War, and has 4+ [Bot Power] left?**
   - Yes → узел 8.
   - No → узел 2, **Has picked Event?**
8. **Has any Bot cards left?**
   - Yes → Draw Bot Card. Spend shown [Bot Power] cost.² (Discard an Action Card if discard icon shown: [Administrative Action Card] = Administrative, [Diplomatic Action Card] = Diplomatic, [Military Action Card] = Military.) → узел 9.
   - No → Spend 1 [Bot Power], Score 1 [Prestige] → **END TURN**.
9. **At War, and card has War Action?**
   - Yes → Perform War Action on card → узел 10.
   - No → узел 11.
10. **Did Action take effect?**
    - Yes → **END TURN**.
    - No → узел 11.
11. Perform first Action on card → **Did Action take effect?**
    - Yes → **END TURN**.
    - No → узел 12.
12. Perform second Action on card, if any → **Did Action take effect?**
    - Yes → **END TURN**.
    - No → Score [Prestige] = [Bot Power] spent on drawn Bot Card → **END TURN**.

¹ Bot is considered under attack if Enemy Units or [Rebel Units] are present in any Areas with Bot's [Towns], or if Enemies or Rebels Occupy any of Bot’s [Towns].

² If Bot has less [Bot Power] left than card's [Bot Power] cost, spend remaining [Bot Power] and execute card.

### Bot Card Actions — таблица на схеме

| Card ID | 1st Action | 2nd Action | War Action | [Bot Power] |
|---:|---|---|---|---:|
| 1 | Event | — | — | 0 |
| 2 | Military | — | — | 1 |
| 3 | Military | — | — | 1 |
| 4 | Military | — | — | 2 |
| 5 | Diplomacy | — | Military | 3 |
| 6 | Diplomacy | — | Military | 3 |
| 7 | Diplomacy | — | — | 2 |
| 8 | Diplomacy | — | — | 2 |
| 9 | Naval | — | — | 1 |
| 10 | Naval | — | — | 2 |
| 11 | Explore | — | Naval | 2 |
| 12 | Colonize | — | Military | 3 |
| 13 | Unrest | Spy | Spy | 2 |
| 14 | Papal Curia | Spy | Spy | 2 |
| 15 | Convert | Papal Curia | Military | 2 |
| 16 | Convert | Focus (Eco.) | — | 1 |
| 17 | Convert | Focus (Exp.) | — | 1 |
| 18 | Convert | Focus (Pol.) | — | 1 |
| 19 | Convert | Focus (War.) | — | 1 |
| 20 | Unrest | Focus (Eco.) | — | 1 |
| 21 | Unrest | Focus (Exp.) | — | 1 |
| 22 | Unrest | Focus (Pol.) | — | 1 |
| 23 | Unrest | Focus (War.) | — | 1 |
| 24 | Idea | — | — | 3 |

## Стр. 8 — Defend Action

**Вход:** from Main Turn Structure. **Invaders = Hostile Units in Areas with Bot's [Towns].**

### Граф

1. **DEFEND → Any Area with Invaders?**
   - Yes → узел 2.
   - No → узел 8.
2. **Has 2+ [Bot Power] left, and Army in an Area where it can Siege Provinces?**
   - Yes → бросок: 1–4 → **SIEGE** (стр. 8), Gain 1 [Bot Power]; 5–6 → узел 3.
   - No → узел 3.
3. **Army ≥ 2x any Invading force?**
   - Yes → узел 6.
   - No → узел 4.
4. **Has 2+ [Bot Power] left and more [Manpower]?**
   - Yes → Spend 2 [Bot Power] to recruit 7/9/11 Units¹ → обратно к узлу 3.
   - No → узел 5.
5. **Army ≥ any Invader's force?**
   - Yes → узел 6.
   - No → узел 8.
6. **Army is on the map?**
   - Yes → узел 7.
   - No → **Any Areas with Bot's [Towns] where Army would not trigger a Battle?** Yes → узел 10 (place Army without Hostile Units); No → узел 13 (smallest Invading force).
7. **Invaders in any Area where Bot’s MAC ≥ Invading force?**
   - Yes → Place Army in the Area with the largest Invading force that qualifies. Check for MAC.² (Prefer PR Enemy.) → **LAND BATTLE** (стр. 16), Gain 1 [Bot Power] if victorious → **END TURN**.
   - No → узел 11.
8. **Army Deployed in an Area where it can Siege Provinces?**
   - Yes → **SIEGE** (стр. 8), Gain 1 [Bot Power].
   - No → If Army < 3 Units: Increase Army size to 3 Units → узел 9.
9. **Any Area with Bot's [Towns] that are Occupied, and no Invaders?**
   - Yes → узел 10.
   - No → узел 12.
10. Place Army in such Area without Hostile Units. Check for MAC.² (Prefer Area with the highest Tax Value of own [Towns] that are Occupied by Enemies/Rebels, then own Capital Area.) → **END TURN**.
11. **Can placing a Ship sufficiently increase MAC in Area with Invaders?**
   - Yes → бросок: 1–4 → узел 9; 5–6 → Place Ship to extend Naval Bridge to valid Area (Prefer Area with PR Enemy) → **Triggers Naval Battle?** Yes → **NAVAL BATTLE** (стр. 16), Gain 1 [Bot Power] if victorious → **END TURN**; No → **END TURN**.
   - No → узел 9.
12. Бросок: 1–2 → узел 13; 3–4 → **SPY** (стр. 13); 5–6 → **Has 2+ [Bot Power]?** No → **SPY**; Yes → узел 14.
13. Place Army in the Area with the smallest Invading force. Check for MAC.² (Prefer PR Enemy force.) → **LAND BATTLE** (стр. 16), Gain 1 [Bot Power] if victorious → **END TURN**.
14. **Any Area with Enemy [Towns], where Army would not trigger a Battle, which is adjacent by land or connected via Naval Bridge to Bot’s Realm?**
   - Yes → Place Army in such Area with highest total Tax Value of Enemy [Towns]. Check for MAC.² → **END TURN**.
   - No → **SPY** (стр. 13).

¹ Number of Units recruited per 2 [Bot Power] spent is determined by the chosen Difficulty Level.  
² Adjust Unit availability in Army based on MAC (see p. 5).

## Стр. 8 — Siege Action

**Вход:** from Main Turn Structure + from DEFEND and MILITARY Actions.

1. **SIEGE →** Siege Hostile Provinces of up to 3 Tax Value (Bot ignores Siege Strength). Spend 1 [Bot Power] per Tax Value sieged.³ (Prefer own Core Provinces Occupied by Enemy, then any Opponents’ [Towns]/[Vassal tokens], then NPRs.)
2. **At War, or has [Towns] with [Unrest] or [Rebel Towns] on them in this Area?**
   - Yes → **END TURN**.
   - No → Remove Army from map → **END TURN**.

³ If Bot only has 1 [Bot Power] and no Small Provinces to Siege, it Sieges a Large Province. If Bot has 3+ Military Ideas, it Sieges 2 Tax Value per [Bot Power] spent (up to 6 Tax Value in total). Bot can only Siege an Island Province if has a Ship in an adjacent Sea Zone, except that they ignore this requirement for their own *de jure* Provinces. Also, see steps 4–7 of 'Sieges & Occupation', main rules page 28.

## Стр. 9 — Colonize Action

**Вход:** from Main Turn Structure + EXPLORE Action + Bot Card: 12.

1. **COLONIZE → Has 2+ [Colonists] and any Colonial [Claim] connected to Capital via a continuous chain of Bot's [Towns] and/or Ships?**
   - No → **EXPLORE** (стр. 13).
   - Yes → узел 2.
2. **Has 3+ [Colonists]?**
   - Yes → Remove 3 of Bot's [Colonists] from the Colonist Pool. Gain 1 [Bot Power] → узел 3.
   - No → Remove all of Bot's [Colonists] from the Colonist Pool → узел 3.
3. Replace a Colonial [Claim] with a Small [Town]. (Prefer adjacent to Bot's [Town], then Ports.) → **END TURN**.

## Стр. 9 — Event Action

**Вход:** from Main Turn Structure + Bot Card: 01.

1. **EVENT → Already taken Event Action?**
   - Yes → Discard EVENT Bot Card; Start over: **MAIN TURN STRUCTURE** (стр. 7).
   - No → бросок:
     - 1: Pick leftmost revealed Event. Gain 1 [Bot Power] if [Ducat] on Event → узел 2.
     - 2: Pick second from left revealed Event. Gain 1 [Bot Power] if [Ducat] on Event → узел 2.
     - 3: Pick rightmost revealed Event. Gain 1 [Bot Power] if [Ducat] on Event → узел 2.
     - 4: **Opponent Event is revealed?** Yes → Pick such Event; Gain 1 [Bot Power] if [Ducat] on Event → resolve option B. No → узел 3.
     - 5–6: узел 3.
2. **Is this an Opponent's Event?** Yes → Resolve option B) on Event → узел 4. No → Resolve option A) on Event → узел 4.
3. **Own Event is revealed?**
   - Yes → Pick this Event; Gain 1 [Bot Power] if [Ducat] on Event → Resolve option A) on Event → узел 4.
   - No → **At War with Opponent whose Event is revealed?** Yes → Pick such Event; Gain 1 [Bot Power] if [Ducat] on Event → Resolve option B) on Event → узел 4. No → Pick leftmost revealed Event; Gain 1 [Bot Power] if [Ducat] on Event → узел 2.
4. Resolve Secondary Effects on Event → **Has 10+ [Bot Power] and < 8 Large [Towns]?**
   - Yes → Spend 2 [Bot Power] to develop a Small [Town] into a Large [Town] (Prefer Core Province, then [Town] without [Unrest]) → **END TURN**.
   - No → **END TURN**.

### General Event Rules

- **Use Choice Processes** on page 3.
- **Pick option A)** when not Active Player.
- **Pick the first option** on all suboptions.
- **Gaining/losing [Monarch Power]:** Gain/lose [Bot Power].
- **Gaining/losing [Ducats]:** Gain/lose 1 [Bot Power] per 10 [Ducats], rounded up. Maximum 3 [Bot Power].
- **Gaining [Stability]:** Remove 1 [Unrest] per step. Gain 2 [Bot Power] per step if Bot has no [Unrest].
- **Losing [Stability]:** Gain 1 [Unrest] per step.
- **Gaining/losing [Royal Marriage]/[Alliance]:** Pick NPR with, respectively, the highest (gain) or lowest (lose) Base Tax possible.
- **Gaining [Vassal token]:** Gain [Town] instead.
- **May Declare War:** Only if at Peace and Available [Bot Power] > Spent [Bot Power].
- **Activation:** MILITARY Action.
- **Declare War Action:** MILITARY Action. Proceed directly to Declare War step.
- **Recruit Action:** Pay 1 [Bot Power] to recruit all [Manpower].
- **Trade Action:** Gain 2 [Bot Power].
- **Exhaust Units:** Lose Units from Army.
- **Pay X to do Y:** If able to pay cost, do it.
- **Adopting new State Religion:** Also change Religion of Capital Area and one more of Bot's Areas to same Religion.
- **Ignore non-applicable effects.**
- **Event/option has no applicable effects:** Gain 1 [Bot Power] and resolve Secondary Effects.

### Secondary Effects

- **Attrition:** Resolved as normal.
- **Unrest/Rebellion:** As above.
- **Activate Power Struggle:** As above.
- **Character Mortality:** Resolved as normal, but does not affect Bots.
- **Disloyal Vassals:** As above.
- **Pirates:** Use auto-resolution rules.
- **Lost at Sea:** Bots are not affected. Use auto-resolution rules for human players.
- **Cardinal Dies:** Use auto-resolution rules, but ignore Bot's own [Cardinals].
- **Native Uprising:** Bots always ignore [Unrest]. Resolving Bot also ignores loss of [Colonist]. Human players suffer effects as normal.
- **DNPR Expansion:** Use auto-resolution rules, but ignore Areas where the resolving Bot Owns any Provinces.
- **Spread of Religious Ideas:** Use auto-resolution rules, except: 1. Spread own State Religion first (if applicable); 2. Prefer options that would <u>not</u> cause Religious Dissent for the resolving Bot; 3. Prefer options that would remove Religious Dissent.
- **Spread of the Revolution:** As above.
