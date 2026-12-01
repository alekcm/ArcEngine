# Peace Terms

**Источник:** `EU4/5EEE2EA0B6D0B837DF61752FB0744CDAAE675CF7_Europa_Universalis-Rules-2.0-single_pages.pdf`, версия 2.0, второе печатное издание 2023. Значки переданы английскими названиями; текст существующего TXT сопоставлен с PDF. Заголовки и списки восстановлены, иллюстрации физических компонентов обрабатываются отдельно.

Физические и напечатанные стр. 30–31; исходный TXT строки 1726–1834. PDF выделяет четыре условия ниже как Advanced Rules.

---

## Peace Term Eligibility (стр. 31)

Таблица PDF: ✓ обозначает напечатанную отметку. Для матрицы типов противника пустая ячейка означает отсутствие отметки; см. также полные требования каждого условия ниже.

| Peace Term | vs. Human Player Enemy | vs. Bot Enemy | vs. NPR Enemy | Must Occupy Loser’s Capital | Additional requirements |
|---|:---:|:---:|:---:|:---:|:---:|
| White Peace | ✓ | ✓ | ✓ | — | — |
| Negotiated Peace | ✓ | — | — | — | — |
| Keep Current Board State | ✓ | ✓ | ✓ | — | — |
| Humiliation | ✓ | ✓ | — | ✓* | — |
| Vassalization | — | — | ✓ | ✓ | ✓ |
| Force Conversion | ✓ | ✓ | ✓ | ✓ | ✓ |
| Secure Desired Succession | ✓ | ✓ | ✓ | ✓ | ✓ |
| Full Annexation | — | ✓ | ✓ | ✓ | — |

\* Occupying Loser’s Capital is not required if they have Surrendered.

В верхней части исходной таблицы условия расположены вложенными полосами: Automatic White Peace — White Peace; Inconclusive Result — White Peace и Negotiated Peace; Partial Victory (or Enemy Surrenders) — все условия, кроме Full Annexation; Total Victory — все перечисленные условия. Это сводная таблица, а не отмена конкретных требований в текстах условий.

**Примечание к формулировкам PDF:** в матрице для Force Conversion указано «Must Occupy Loser’s Capital», а в тексте условия — «Control all Provinces in Loser’s Capital Area». Пользователь указал, что оккупация всех провинций столичной области включает оккупацию столицы; обе формулировки сохранены. В правилах термины Control и Occupy различаются (см. `02-important-terms.md`), поэтому при реализации следует учитывать оба исходных требования.

Note: For Peace Resolutions involving the Emperor of the HRE, when the Emperor is Defending the HRE, see page 44.


When resolving Peace, only 1 Peace Term may be chosen per War/Enemy. Any Influence gained can be placed in Areas that are full – displace other Influence as necessary.  

The requirements for each Peace Term are listed as bullet points below.  


## White Peace


- Total Victory to Enforce
This is a return to the pre-War conditions with no compensation being paid by either party. Any PRs involved lose 1 Prestige each.  

All Occupied Provinces must be returned to their Lawful Owners.  


## Keep Current Board State


- Partial or Total Victory to Enforce
Occupied Capitals must be returned to their Lawful Owners, who must pay a ransom of 10 Ducats to the Occupier.  

By default, each side keeps all other Provinces that they currently Occupy, leaving only their Town on those Provinces and returning any other PR's Town/Vassal token to their Player Mats.  

However, the Victor (and only the Victor), may instead:  

- Exchange any Provinces they Occupy for any Provinces of equal Tax Value that the Loser currently Occupies.
- Return any Provinces they Occupy and demand that the Loser pays them 3 Ducats per Tax Value of Provinces returned.
- Liberate (see p. 37) any Provinces they Occupy that are not Core Provinces of the Loser, and score 1 Prestige per Tax Value Liberated. The Victor may also gain an Alliance with 1 Liberated NPR and place 2 Influence in that NPR's Areas.
The Victor may mix and match the options listed above.  

Note: The total Ducats that can be demanded from the return of a Realm's Capital and other Provinces is capped at 2 x Tax Income of the Loser (as calculated after the return of these Provinces).  

PRs may, by discarding a Claim from any Area(s) where they have gained Provinces, also remove 2 Unrest from the same Area(s).  

PRs that have lost any of their Provinces or Vassal Provinces as a consequence of this War may place a Claim in each Area where they have lost at least 1 Province (if they want).  


## Humiliation


- Partial or Total Victory to Enforce
- Loser must be a PR
- Victor must Occupy Loser's Capital or Loser must have Surrendered
All Occupied Provinces must be returned to their Lawful Owners.  

The Victor scores Prestige equal to 2 x Tax Value of the Provinces returned to the Loser (max. 10 Prestige). The Loser loses the same amount of Prestige. No Prestige is scored from Provinces returned to the Loser's Active Allies.  


## Full Annexation


- Total Victory to Enforce
- Loser must be an NPR or Bot
The Loser's de jure Provinces are fully incorporated into the Victor's Realm. Remove all Alliance, Royal Marriage, War tokens, and Occupied tokens from the Annexed Provinces.  

If the Loser was an Active Ally of a PR, that PR loses 2 Prestige.  

The Victor may, by discarding a Claim from any Area(s) where they Annexed Provinces, also remove 2 Unrest from the same Area(s).  


## Secure Desired Succession — Advanced Rules


- Partial or Total Victory to Enforce
- Loser's Capital must have a Disputed Succession token
- Victor must Occupy Loser's Capital
- Ignore Loser's Active Ally status
All Occupied Provinces must be returned to their Lawful Owners. If the Loser is an NPR, all their other Wars end on White Peace terms.  

Remove all Royal Marriage/Disputed Succession and Alliance/Active Ally tokens from the Loser's Capital other than the Victor's. The Victor scores 3 Prestige per Royal Marriage/Disputed Succession token removed, and the token owners lose 3 Prestige each.  

If the Victor has a Disputed Succession token on the Loser's Capital, they must flip it over and score Prestige equal to the Loser's Tax Income (max. 5).  

The Victor may, if the Loser is an NPR, add 4 Influence to the Loser's Capital Area or, if the Loser is a PR, replace the Loser's Ruler with a Leader from any discard pile. The Victor may then gain an Alliance with the Loser.  


## Vassalization — Advanced Rules


- Partial or Total Victory to Enforce
- Loser must be an NPR
- Victor must Occupy Loser's Capital and at least 1 of Loser's de jure Provinces in another Area (if any)
The Loser becomes a Vassal (see p. 33) of the Victor. The Victor places their Vassal tokens on all of the Loser's de jure Provinces (except any Provinces Occupied by other PRs), and returns all of their Towns from these Provinces to the Town Track on their Player Mat.  

The Victor may place 2 Influence in the Loser's Realm. Add Unrest to all Vassal tokens gained in Areas where the Victor Occupied no Provinces. Remove all Alliance/Royal Marriage tokens from the Loser's Realm.  

The Victor may, by discarding a Claim from any Area(s) where they have just gained Vassal tokens, also remove 2 Unrest from the same Area(s).  


## Force Conversion — Advanced Rules


- Partial or Total Victory to Enforce
- Victor must Control all Provinces in Loser's Capital Area
- Victor's Religion differs from Loser's
All Occupied Provinces must be returned to their Lawful Owners.  

The Loser must change their State Religion and the Religion of their Capital Area to match the State Religion of the Victor.  

The Victor gains 3 Prestige, and may add 2 Influence in the Loser's Capital Area. The Loser loses 5 Prestige and must remove 4 Influence from the board.  


## Negotiated Peace — Advanced Rules


- Not Enforceable
- Both parties must be human players
Regardless of whether or not conditions for Victory have been met, players may negotiate Peace Terms between themselves. The players may also agree on who will be named as the Victor or Loser, if anyone.  

Players may agree on any of the other Peace Terms listed here, except Vassalization and Full Annexation, as long as their corresponding additional requirements are met.  

Keep in mind that Peace Terms are generally unilateral, e.g., both parties cannot Humiliate each other, Force Conversion upon each other, or Secure Desired Succession on each other.  

If agreeing to Keep Current Board State terms, either of the parties may exchange Occupied Provinces for Ducats, and both sides may agree to Liberate Provinces if they give up all Prestige gains from Liberation.  

As normal, only 1 Peace Term may be selected per War.  

Optionally, in addition to picking one of the other listed Peace terms, the players may agree on one of them taking an immediate Cut Ties and/or Player-to-Player Diplomacy Action (paying for the Action as normal), disregarding the restrictions for being at War, as part of the Peace Resolution. The terms for this Action and the Peace Terms are settled as one agreement, and not separately.  


Optional Rule 3: No Surrender! Surrendering is not allowed. All Wars continue until terms can be enforced or the belligerents can agree on a Negotiated Peace.  

Note: For Peace Resolutions involving the Emperor of the HRE, when the Emperor is Defending the HRE, see page 44.
