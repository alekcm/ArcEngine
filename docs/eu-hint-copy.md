# Writing a game hint (EN / RU)

Use ASD-STE100 principles for English. Apply the same clarity principles to Russian; the English controlled vocabulary does not define Russian. The game glossary supplies the technical names. Do not substitute an approximate synonym for a rule term: *own* and *occupy*, for example, have different effects.

| Situation | What to write | Example |
| --- | --- | --- |
| A player must act | Give the applicable condition first. Give one instruction per sentence. Use the control name on screen. | Select your army. Then select a highlighted area. |
| A control is disabled | Give the specific unmet condition. Keep the actual cost and available amount from the server. | Diplomatic Power required: 2. You have 1. |
| Another player must act | Name that player. Do not instruct the reader to make the decision. | Waiting for: France. |
| The game reports a result | State what happened. Do not present an available option as an outcome. | Cards replaced: 3. |

Use **must** for a requirement and **can** for permission. Keep exceptions, costs, limits, sequence, and who pays. Do not change a possible effect into a required action. Use the same placeholders in both languages. Do not derive a cost from explanatory text. Do not edit printed cards, scenario text, or rulebook quotations to shorten a hint.

- `EUGlossary.entries`: keep each hover summary short. Put detailed mechanics in `rules`. Provide both languages for the summary, rules, and cost.
- `EUI18n`: add a key for new player instructions, notices, and disabled reasons. Render it when the view is displayed so a language switch takes effect.
- For old server diagnostics, localize only messages that can be identified without ambiguity. Keep any unrecognized diagnostic intact. Never replace a precise reason with “Unavailable”.
- Run `node --test tests/eu-hint-copy.test.mjs`. The sentence-length checks flag long glossary sentences, not every STE rule. Review meaning and terminology in context in both languages.
