# Book IV integration: remaining limitations

This file lists unfinished work and open verification, not a history of completed
changes. Automatic handling is not proof that a rule is correct.

## Events

- Many Defying Destiny A-, B- and Realm Events still have no dedicated script
  (for example 21A-3, 32A-3, 265B and 365B). The legacy Event path interprets
  only some effects; choices, conditions and continuations must not be assumed
  complete. Review each card against the printed source and add coverage.
- 367B uses the shared Event Area-adjacency model, which needs map-rule review.
- 370B and 461B reuse the existing 455B coalition implementation. Verify its
  declaration, coalition-war representation and existing-war edge cases against
  the printed rules; their secondary effects remain card-specific.
- S4-03 Event-only HRE adjacency is currently consumed by 23A-4 rather than by
  a general Event adjacency mechanism. Other affected Events need review.

## Power Struggles

- PSB-2, PSB-8 and PSB-10 infer node-adjacent coastal Areas from Sea Zones; the
  sources have not established this as direct node-to-Area adjacency. Results
  are provisional. The maps `EU4/Карты/Делюкс 1444.jpg` and `Делюкс 1618.jpg`
  alone do not resolve this interpretation.
- PS-3 cannot calculate the Age threshold in older saves lacking the starting
  Tax Income snapshot.
- Check most/least tie handling, Influence split across Areas, and each card's
  ownership-versus-control distinctions. In particular PS-2, PS-4, PS-5,
  PSB-1 and PSB-6 need tie review; PSB-5 needs absent-Emperor/setup review;
  PSB-7 needs ownership/adjacency review; PSB-9 uses historical holdings to
  identify starting Cores. The exact Realm/Town/Core thresholds in PS-6 also
  need independent review.
- Manual and provisional criteria are exposed as warnings, but there is no
  general-purpose in-game score correction command.

## Scenario geography and Curia

- HRE/Italy off-map Battle MC is provisional: it uses Areas reachable through a
  printed Fleet Strength Sea Zone and treats Base Manpower as one indivisible
  source. Land-only Main Flag adjacency, recruitment, finer capacity allocation,
  board sea topology, fleet blocking, peace terms and infectious faith need a
  verified board graph and rule review. The board image is
  `EU4/Допчик/27131f88-ab46-41f8-8a74-62c77cce7859.webp`.
- Asian Continent Yarkand/Tibet tax, size, faith and some boundaries are
  provisional. Review the replacement board
  `EU4/Допчик/ddaeff23-f6bc-49e7-b6f5-61f65500ee18.webp` and old-save migration.
- Roma Cardinal acquisition and transfer through Papal Alliance are incomplete.
  Control synchronization happens at command boundaries, so effects consulting
  Curia mid-command and intermediate battle/Event transitions need review.

## Verification

No tests or checks have been run on changes since commit `9bb4be1`, at the
user's request. Added regression cases, the Event reprints, generated data and
save migration all remain unverified. The user authorized running tests only at the end, after the remaining
cards and rules are implemented; then run targeted tests and the full
`node tools/check.mjs`.

- DD Realm Events 102-3, 124-1, 219-2 and 220-1 have new script paths and
  regression cases, but remain untested. In particular, NPR recipients,
  relation eligibility, ruler transitions and both branches need full review.
