# Соответствие правил Dune и реализации

Документ сопоставляет **транскрибированные правила** (`dune/OCR_TEXT.md`, 174 раздела карт и фракционных листов, плюс книги правил `dune/*.pdf`) с кодом в `dune/model.js` (движок правил) и `dune/game.js` (интерфейс стола). Для каждой группы правил указано, **что реализовано**, **где именно** (метод модели / элемент UI), и **что осталось за пределами цифровой реализации** (физические компоненты, договорённости за столом).

Соглашение: `model.method()` — метод `DuneModel` в `dune/model.js`; `game.js · …` — участок интерфейса в `dune/game.js`; «тест» — соответствующий раздел `tests/dune-model.test.mjs` (294 теста, `node tools/check.mjs --tests`).

---

## 1. Общий цикл игры

| Правило (источник) | Реализация |
| --- | --- |
| Девять фаз раунда: буря → вспышка пряности и Nexus → Charity → Bidding → Revival → Shipment & Movement → Battle → Spice Collection → Mentat Pause (`game.js · PHASES`, правила GF9) | `game.js · PHASES` (подписи фаз), `model.advancePhase(state, 9)`, `model.resolvePhase(state, sites)` — автоматические фазы (буря, вспышка, Charity, сбор пряности, Mentat Pause). |
| Порядок игроков задаётся маркерами фракций и бурей («storm order») | `model.updateStormOrder`, `model.stormOrderIndices`, `model.nextStormOrderIndex`; маркеры — `PLAYER_MARKER_SECTORS`. |
| Партия ограничена 10 раундами, победитель проверяется в Mentat Pause | `model.checkVictory`, `state.maxRounds`; в UI — селектор длительности `#roundLimit`. |
| Состояние стола сохраняется и восстанавливается | `game.js · persist()/restore()` — включая колоду бури, No-Field, окна Ричез, Nexus-карты, Discovery-жетоны, Sardaukar. |

## 2. Победа

| Правило | Реализация |
| --- | --- |
| 3 крепости (4 в дуэли), союз — 4 крепости | `model.checkVictory` (`threshold`, `required`, коалиции через `parent/root`). |
| Контроль требует отсутствия чужих сил в крепости | там же: `roots.size === 1` перед добавлением в `sites`. |
| Три Тех-токена = крепость | `group.techTokenStronghold` в `checkVictory`. |
| Спецпобеда Фрименов (Ситч Табр + Пещера птиц, Тьюк не занят Атрейдес/Харконнен/Ричез/Император) | ветка `fremen-endgame` в `checkVictory` (учитывает союзников и «пустую» территорию). |
| Спецпобеда Гильдии (не меньше крепостей, чем у сильнейшего соперника) | ветка `guild-endgame`. |
| Предсказание Бене Гессерит (победа указанной фракции в указанном раунде) | `model.setBeneGesseritPrediction`, проверка `prediction` в `checkVictory`. |
| Ничья по крепостям в конце партии | `default-strongholds` (по числу занятых крепостей). |

## 3. Буря (Storm)

| Правило | Реализация |
| --- | --- |
| Буря идёт против часовой стрелки; всё в песчаных территориях, через которые она проходит/где останавливается, уходит в Баки и Банк | `model.resolveStorm` — `swept`, `affectedSectors`, `resolveForcesInSector`, сброс `spiceOnMap` в `spiceBank`. |
| Фримены теряют только половину (с округлением вверх) | `fremenShelter` в `resolveForcesInSector`. |
| Начальный ход бури — два кубика; Weather Control переопределяет | `model.previewStormMovement` (ветки `initial` / `weather-control`), `model.playWeatherControl`. |
| **Колода бури (DECK STORM)**: карты «буря стоит», 1/2/3/5/6/7 секторов, «колесо бури», «метка бури» | Данные — `STORM_CARDS`; `model.buildStormDeck`, `drawStormCard`, `peekStormDeck`, `resolveStormWheel`; `previewStormMovement`/`resolveStorm` работают в режиме `state.stormDeckMode === true` (кубики остаются по умолчанию для совместимости). |
| «Буря стоит»: экологическая станция может сдвинуть бурю на 1 | `model.setEcologicalStation`, `model.useEcologicalStation`, `state.stormPauseThisRound`; UI — форма `#ecoStationForm` в фазе бури. |
| «Колесо бури»: две последние фракции порядка бури скрыто выбирают 1–3, сумма = ход | `model.resolveStormWheel` + форма `#stormWheelForm` (сохраняет `state.stormWheelDials`). |
| «Метка бури»: буря переходит к метке следующей фракции и меняет первого игрока | ветка `stormCard.marker` в `resolveStorm` (`state.stormMarkerFirstPlayer` применяется после `updateStormOrder`), урон только в конечном секторе. |
| Storm Insight Фрименов (посмотреть верхнюю карту колоды бури) | `state.stormForecast` в режиме колоды (карта), в режиме кубиков — прогноз `peekNextStorm`; UI показывает прогноз в фазе Nexus. |
| Сброс колоды бури перемешивается обратно | `model.drawStormCard` при пустой колоде. |
| No-Field жетон, накрытый бурей, раскрывается и теряет силы | блок `noFieldTokens` в `resolveStorm`. |

## 4. Вспышка пряности и Nexus

| Правило | Реализация |
| --- | --- |
| Колода пряности, розыгрыш карт, 6–12 пряности в территории | `SPICE_BLOW_DECK`, `model.drawSpiceCard`, `model.resolveSpiceBlow`, `state.spiceOnMap`. |
| Продвинутая вспышка (две карты за раунд, отдельные стопки сброса) | `state.advancedSpiceBlows`, `model.discardSpiceCard`, `state.spiceDiscardA/B`; переключатель `#advancedSpiceBlowsToggle`. |
| Шай-Хулуд: пряность и силы (кроме защищённых Фрименами) в последней территории вспышки уходят в Банк и Баки | ветка `card.worm` в `resolveSpiceBlow`, `fremenAlliancePermits(..., 'wormProtection')`. |
| Little Maker: 10 пряности в свободную территорию + Nexus | `model.placeLittleMaker`. |
| Great Maker: голосование о Nexus, «за» большинством, ничья = нет Nexus; Фримены могут ехать на черве из резерва | `model.submitGreatMakerVote`, `model.rideGreatMakerReserves`, UI-голосование в фазе Nexus. |
| Call Sandworms / Bless the Maker / Ride the Worm | `model.setFremenWormTarget`, `model.resolveCalledSandworm`, `model.playFremenBlessMaker`, `model.rideGreatMakerReserves`. |
| Союзы заключаются/разрываются в окне Nexus | `model.setAlliance`, форма `#nexusAllianceForm`. |
| Права союзника Фрименов (защита от червей, поездка, до 3 бесплатных возрождений) | `model.setFremenAlliancePermission`, `model.fremenAlliancePermits`, `model.fremenFreeRevivalLimit`. |
| **Nexus-карты** (DECK NEXUS / книга Ecaz & Moritani, стр. 11): выдаются фракциям без союза после Nexus; Betrayal/Cunning/Secret Ally; собственная карта сбрасывается сразу | `NEXUS_CARDS`, `model.buildNexusDeck`, `model.drawNexusCard`, `model.drawNexusCardsAtNexus` (вызывается из `closeNexusWindow`), `model.playNexusCard`. |
| **Жетоны открытий** (книга Ecaz & Moritani, стр. 12–13): шесть Discovery-карт в колоде пряности, 6 пряности + жетон лицом вниз, уничтожение прежней пряности и сил, пять локаций и три награды, тайный просмотр Фрименами/Гильдией, открытие при сборе пряности | `DISCOVERY_CARDS`, `DISCOVERY_TOKENS`, `model.buildSpiceDeck`, `model.placeDiscoveryToken`, `model.peekDiscoveryToken`, `model.revealDiscoveryToken`, `model.discoveryLocationAt`, `model.clearJustRevealedDiscovery`, `model.setDiscoveryStormAdjust`; врезка в `resolveSpiceBlow` (уничтожение), `harvestSpice` (локации «сбор пряности» и «таможня»), `resolveStorm` (сдвиг бури на 1), UI — форма открытия в фазе сбора, переключатель `#discoveryToggle`. |

## 5. Charity (благотворительность)

| Правило | Реализация |
| --- | --- |
| Фракция с ≤1 пряности получает 2 из банка | `model.resolveCharity`, `model.claimCharity`. |
| CHOAM: преимущество Charity, токен Inflation (Double/Cancel), переворот и удаление | `model.placeChoamInflation`, `model.advanceChoamInflationAtMentat`, `model.choamTupileLowThreshold`. |

## 6. Bidding (торги картами предательства)

| Правило | Реализация |
| --- | --- |
| Аукцион по порядку бури, стартовая ставка, пас, победитель платит | `model.beginAuction`, `model.startAuctionCard`, `model.bidAuction`, `model.passAuction`, `model.settleAuctionCard`. |
| Лимит руки (4, +1 у владельца Тупиле, −1 при последствиях атомики) | `model.handLimitFor`. |
| Император: Majority Share (оплата чужих карт идёт ему) | расчёт `emperorShare` в `settleAuctionCard`. |
| Атрейдес: подглядывание карты перед торгами | `model.peekAuctionCard`, UI-кнопка `#atreidesBiddingInsight`. |
| Иксиане: Market Manipulation и Technology + окно ответа Karama | `state.auction.marketManipulationPending`, `model.chooseIxianMarketCard`, `model.useIxianTechnology`, `model.resolveIxianKaramaWindow`. |
| Харконнены: бонусная карта при покупке (до 7 карт) | блок `harkonnen` в `settleAuctionCard`. |
| Solaris / бесплатная карта, Бене Гессерит transmutation | `model.playSolarisFreeBid`. |
| **Ричез: тайник из 10 карт** — на один лот меньше, первая карта из тайника, Once Around или Silent Auction, оплата идёт Ричез | `RICHESE_LIQUIDATION_CARDS`, `model.richeseBeginLiquidation`, `state.auction.richeseLiquidation`; автоматическое выставление карты тайника первым лотом — `beginAuction`; выплата доли Ричез — `settleAuctionCard` (`richeseShare`). |
| **Ричез: Black Market** — до торгов добавить скрытую карту из руки, победитель получает обе, Ричез берут половину оплаты (вверх) | `model.richeseOfferBlackMarket`, поля `auction.richeseBlackMarketCard`; расчёт в `settleAuctionCard` (`Math.ceil(bid / 2)`). |
| **Silent Auction / Once Around** | `model.setAuctionMethod` (метод + направление, silent снимает текущего игрока), `model.resolveSilentAuction` (высшая скрытая ставка, ничьи по порядку бури, нулевые ставки — карта остаётся Ричез), `bidAuction`/`passAuction` блокируются в silent-режиме. |
| Karama против преимуществ Ричез (Bidding/Black Market/No-Field) | `model.blockRicheseAdvantage` + проверки `richeseLiquidationBlockedRound`, `richeseBlackMarketBlockedRound`, `richeseNoFieldBlockedRound`. |

## 7. Возрождение (Revival)

| Правило | Реализация |
| --- | --- |
| 3 силы за раунд, бесплатные возрождения по фракции, 2 пряности за платное | `model.reviveOne`, `model.reviveForces`, `model.freeRevivalLimitFor`, `state.revivalForceLimitBoostFactions`. |
| Возрождение лидеров, цикл лидеров, Квизац Хадерах | `model.leaderRevivalCandidates`, `model.reviveLeader`, `model.canReviveKwisatzHaderach`, `model.reviveKwisatzHaderach`. |
| Федайкины: только один за раунд | `player.fedaykinRevivedThisTurn` в `reviveOne`. |
| **Сардаукары: одна сила за раунд, остальные — только обычные** | `player.sardaukarTanks`, `player.sardaukarRevivedThisTurn`, `player.sardaukarExtraRevivals`; ограничение в `reviveForces`. |
| Tleilaxu: скидка/бесплатно у союзника, повышение лимита, Karama-блок | `model.collectTleilaxuFreeRevivalIncome`, `model.setTleilaxuRevivalLimitBoost`, `model.beginTleilaxuRevivalKaramaWindow`, `model.playTleilaxuRevivalBlock`. |
| Имперские «War Machine» (Karama), блокировка CHOAM, Ghola | `model.playEmperorWarMachine` (доп. возрождения сардаукаров не считаются против лимита), `state.choamBlockedFreeRevivalFactions`, `model.playTleilaxuGhola`. |

## 7a. Родные миры (вариант Homeworlds, книга Ecaz & Moritani, стр. 9–10)

| Правило | Реализация |
| --- | --- |
| У каждой фракции есть карта родного мира; она двусторонняя: «высокий порог» (полное искусство) и «низкий порог» — резерв не больше указанного числа (Каландан 0–5, Валлах IX 0–10, Джанкшн 0–4, IX 0–4, Кайтайн 0–4, Тупиле 0–10, Грумман 0–7, Ричез 0–9, Тлейлакс 0–8, Южное полушарие 0–2, Гиеди Прайм 0–6, Эказ 0–6) | Данные карт — `HOMEWORLDS` (порог, бонус к колесу, лимит потерь от взрыва, тексты высокого/низкого порога и занятия); `homeworldFor`, `homeworldThreshold`, `lowThresholdActive`, `homeworldStatus`. Панель — `#homeworldList` (`game.js · renderHomeworlds`), памятка — в доке. |
| Высокий порог даёт преимущество фракции, низкий — штраф; в обоих случаях +1 бесплатное возрождение и +1 пряность CHOAM Charity из банка | `freeRevivalLimitFor` (+1 при низком пороге), `resolveCharity` (+1 из банка каждой фракции на низком пороге). Частные эффекты: Каландан — `peekSpiceBlow` возвращает `threshold`; IX — `moveIxianHiddenStronghold` отклоняет перемещение; Тлейлакс — `collectTleilaxuFreeRevivalIncome` не платит; Джанкшн/Кайтайн — доли платежей (см. ниже). |
| Занятие: чужие силы на карте родного мира делают фракцию «Оккупантом» до конца хода; союзникам запрещено высаживаться на родной мир союзника и заключать союз с оккупантом своего мира | `homeworldForces`, `homeworldOccupiers`, `updateHomeworldOccupiers` (пересчёт на паузе Ментата), `setHomeworldOccupier`, `homeworldOccupier`; запрет союза — `setAlliance` (`reason: 'occupier'`), запрет высадки — `shipToHomeworld` (`reason: 'ally'`). |
| Перевозка на родной мир: 1 пряность за силу (Гильдия — половина, округление вверх); между родными мирами можно, с Арракиса на свой родной мир — только Гильдия (межпланетная перевозка); высадка на чужой родной мир — бой с резервом | `shipToHomeworld` (в т.ч. `reason: 'own-homeworld'`), `homeworldBattlePanel`, `resolveHomeworldBattle`: хозяин добавляет к колесу бонус порога, взрыв Lasgun/Shield снимает не больше `explosionLoss` сил хозяина. |
| Эффекты занятия: Джанкшн — оккупант получает вторую половину платы за перевозку; Кайтайн — вторую половину платы за карты; Тупиле — лимит руки +1 оккупанту и союзнику, CHOAM теряет низкий порог; Гиеди Прайм — оккупант получает бонусную карту Харконненов; Южное полушарие — оккупант получает половину сбора Фрименов; Грумман — оккупант и его союзник не получают удар террора; Тлейлакс — нельзя раскрывать Face Dancer против оккупанта; Эказ — оккупант получает Дюка Видаля | `shipForces`/`shipToHomeworld` (доли Гильдии и Джанкшна), `settleAuctionCard` (доли Кайтайна, бонусная карта Харконненов), `handLimitFor`/`choamTupileLowThreshold` (Тупиле), `harvestSpice` (Южное полушарие), `checkMoritaniTerrorEntry` (Грумман), `faceDancerBlockedAgainst` (Тлейлакс), `applyEcazHomeworldOccupied` (Дюк Видаль, вызывается на паузе Ментата). |
| Прочие эффекты порогов: Гильдия — низкий порог отдаёт ей половину платы; Император — низкий порог Кайтайна; Харконнены — 2 пряности из банка за сбор в пустыне (раз в раунд); Иксиане — 2 бесплатных субоида при платном возрождении киборга; Тлейлаксу — бесплатное размещение возрождённых сил в одну территорию; Эказ — 3 пряности за сброшенное ядовитое оружие; Тупиле — шпионаж CHOAM (пряность и число оружий/защит, раз за фракцию) | `shipForces`, `settleAuctionCard`, `harvestSpice` (`harkonnenThresholdBonusThisRound`), `reviveForces` (`freeSuboids`), `placeTleilaxuRevivedForces` + форма `#tleilaxuPlacementForm`, `awardEcazPoisonDiscard` (вызывается при сбросе карт боя), `choamTupileSpy` + форма `#choamTupileSpyForm`. |
| Победа союза Эказ: совместно занимать крепость и занимать два чужих родных мира | Ветка `ecaz-homeworlds` в `checkVictory` (`ecazSharedStrongholds ≥ 1`, `ecazHomeworlds ≥ 2`). |
| Родные миры — не территории: буря туда не заходит, Traitor/Face Dancer не называются неродной фракцией, Karama не влияет на преимущества родных миров | Родные миры отсутствуют в `SITES`, поэтому `resolveStorm`, `battleEncounters` и `canEnter` их не видят; `homeworldForces` — отдельная структура состояния. |

## 8. Перевозка и движение (Shipping & Movement)

| Правило | Реализация |
| --- | --- |
| Стоимость: 1 в крепость, 2 в остальные; оплата Гильдии | `model.shipForces` (`baseCost`, `guild.spice += cost`). |
| Гильдия: половина цены, межпланетная перевозка, вторая перевозка (Karama) | `model.shipForces` (`factionId === 'guild'`), `model.playGuildBlockade`. |
| Фримены: бесплатная высадка в Великой равнине и в радиусе 2, потеря половины при входе в бурю, двойное движение | `fremenFree`, `stormLoss`, `model.moveForces` (ветка SANDBOOST/SANDWALK). |
| Атрейдес: Spice Vision (верхняя карта колоды пряности) | `model.peekSpiceBlow`. |
| Harj (доп. движение), Solaris, Труттранс | `model.playHarj`, `shipForces({solarisCardId})`, `model.playTruthtrance`. |
| Харконнены: захват лидера (Karama-бонус) | `model.prepareHarkonnenCapture`, `model.settleCapturedLeaders`. |
| Скрытая мобильная крепость Иксиан (перемещение 1–3, Karama, сбор пряности) | `model.placeIxianHiddenStronghold`, `model.moveIxianHiddenStronghold`, `model.distanceWithIxianStronghold`. |
| **No-Field жетоны Ричез (0/3/5)** — только в фазе высадки, один жетон на карте, считается одной силой до раскрытия, оплату может внести союзник, вскрывается до сражения, бурей/червём | `NO_FIELD_VALUES`, `model.richeseNoFieldAvailable`, `model.shipWithNoField`, `model.revealNoField`, `model.noFieldForcesAt`, `model.blockRicheseNoField`; раскрытие бурей — `resolveStorm`. |

## 9. Сражение (Battle)

| Правило | Реализация |
| --- | --- |
| Скрытые планы (колесо, лидер, оружие, защита), одновременное вскрытие | `model.submitBattlePlan`, `model.finishSubmittedBattle`, `model.resolveBattle`, `game.js · battlePlanForm`. |
| Предатели, двойной предатель, отмена предателя Karama | `model.resolveBattle` (`aggressorReveals`, `defenderReveals`), `model.playKaramaCancelBattle`. |
| Оружие/защита, Lasgun+Shield = взрыв | блок `explosion` в `resolveBattle`. |
| Пряность за силу (2 за +1, 1 у союзника Императора), Фримены — бесплатно | `costPerStrength`, `spiceStrength`/`spicePaid` в `submitBattlePlan`; у Фрименов `Math.floor(dial/2)`. |
| Федайкины = 2 силы | `plan.fedaykinDial * 2` в `score`. |
| **Сардаукары = 2 силы (против Фрименов — 1), Karama отменяет преимущество** | `sardaukarValueFor`, `sardaukarBonus` в `resolveBattle`; отмена через `plans[].sardaukarCancelled` / `battleState.sardaukarCancelledFactions`. |
| Сила лидеров, Квизац Хадерах (+2), Дюк Видаль, Зоал | `effectiveLeaderStrength` (+ бонусы навыков), `kwisatzHaderach`, `DUKE_VIDAL`, `special: 'zoal'`. |
| Преимущества крепостей (Арракин +1 к пряной силе, Кархаг — любой неяд как сниффер, Хаббанья — победа в ничьей, Ситч Табр — пряность за колесо противника, Тьюк — 2 пряности за worthless) | `siteAdvantage` / `battleAdvantage` и соответствующие ветки в `resolveBattle`. |
| **Колода крепостей** (DECK STRONGHOLDS): субсидия банка на 2 пряности, копирование преимущества скрытой крепостью | `model.strongholdCardFor`, `model.setStrongholdCard`, ветка `bank-subsidy` в `resolveBattle`; копирование — `options.ixianStrongholdAdvantage` / `model.chooseIxianStrongholdAdvantage`. |
| **Навыки лидеров** (DECK LEADER SKILLS): +3 к диску с ядом/крис-ножом/кинетикой, +3 за worthless, +2 у планетолога и правдивой, пассивные эффекты | `LEADER_SKILLS`, `model.leaderSkillFor`, `model.assignLeaderSkill`, `leaderSkillBonus` в `resolveBattle`; назначаются при создании стола по `options.leaderSkills` (`#leaderSkillsToggle`), отображаются в списке бойцов. |
| Эказ/Моретане/Иксиане/Бене Гессерит в бою | `settleEcazSupport`, `model.prepareMoritaniExecution`, `model.resolveTleilaxuFaceDancerBattle`, `model.useBeneGesseritVoice`. |
| Карама Иксиан («Cunning») и копирование крепости | `model.chooseIxianCunning`, `model.chooseIxianStrongholdAdvantage`. |

## 10. Сбор пряности (Spice Collection)

| Правило | Реализация |
| --- | --- |
| 2 пряности за силу, 3 при контроле Арракина/Кархага, Иксиане-киборги 3 | `model.harvestSpice` (`collectionCapacity`, `rate`). |
| Расширенный сбор: Арракин/Кархаг +2, Тьюк +1 из банка | `state.advancedCollection` в `harvestSpice`, переключатель `#advancedRulesToggle`. |
| Локации открытий: +2 из банка, кража 1 пряности | блок `discoveryOnMap` в `harvestSpice`. |
| Способности Моретани по Грумману (8–20 резерв) | `model.useMoritaniGrummanHighThreshold`. |

## 11. Фракции (листы фракций)

| Фракция | Реализовано |
| --- | --- |
| Атрейдес | Prescience (`useAtreidesPrescience`), Bidding Insight (`peekAuctionCard`), Spice Vision (`peekSpiceBlow`), Квизац Хадерах (`reviveKwisatzHaderach`, +2 в бою), Golden Path (`playAtreidesGoldenPath`). |
| Харконнены | 4 предателя, бонусная карта при покупке, захват лидера, Vendetta (`beginHarkonnenVendetta`). |
| Император | Majority Share, Sardaukar (2 силы / 1 против Фрименов, лимит возрождения, Karama-отмена), War Machine, **два родных мира одновременно** (Кайтайн + Салуса Секундус: свои поля, пороги, резервы, оккупанты, перенос сил между картами). |
| Фримены | Storm Shelter (половина потерь, в том числе при входе в бурю), Storm Insight, Wormriders (собственные силы не гибнут от червя, союзник — по праву `wormProtection`), Call Sandworms, Indigenous (бесплатная высадка в пределах 2 от Великой равнины), Sandwalk (2 территории), Fedaykin (2 силы, 1 возрождение в раунд), спецпобеда. |
| Бене Гессерит | Голос (`useBeneGesseritVoice`, `skipBeneGesseritVoice`), предсказание, советники в Полярной впадине, Karama-трансмутация бесполезных карт. |
| Гильдия | Половина стоимости перевозки, межпланетная перевозка, Blockade, спецпобеда. |
| CHOAM | Charity, Tupile (низкий порог), Inflation, дубликаты карт, Kull Wahad, Kulon, аудит (`prepareChoamAudit`). |
| Иксиане | Киборги/субоиды (2/1 сила), Market Manipulation, Technology, скрытая мобильная крепость, Cunning. |
| Тлейлаксу | Ghola, скидки на возрождение, повышение лимита, Face Dancers, Karama-блок возрождения. |
| Эказ | Послы (`drawEcazAmbassadorSupply`, `placeEcazAmbassador`, `resolveEcazAmbassadorEffect`), поддержка союзника в бою, Дюк Видаль, лояльность. |
| Моретане | Жетоны террора (`placeMoritaniTerror`), Грумман, вымогательство, казни, Дюк Видаль, предатели. |
| Ричез | No-Field (0/3/5), Liquidation, Black Market, Once Around/Silent Auction, карама-контрмеры. |

## 12. Имперские условия (Imperial Conditions) и редкие правила

| Правило | Реализация |
| --- | --- |
| Karama: универсальная отмена преимущества + особые силы фракций | Общие обработчики `blockRicheseAdvantage`, `playKaramaCancelBattle`, `interceptChoamKullWahad`, `playChoamKarama`, фракционные Karama-методы. |
| Тех-токены: Heighliners, Axlotl Tanks, Spice Production | `TECH_TOKEN_IDS`, `model.transferTechToken`, `model.collectTechTokenIncome`, `model.resolveTechTokenShipmentIncome`. |
| Атомика: разрушение Щитовой стены, последствия, лимит руки −1 | `model.playFamilyAtomics`, `state.shieldWallDestroyed`, `state.moritaniAftermathSites`, `handLimitFor`. |
| Тупиле: занятие родного мира, лимит руки +1 / −1 | `model.setTupileOccupant`, `model.choamTupileLowThreshold`, `handLimitFor`. |
| Дюк Видаль, захваты лидеров, гхолы | `model.transferDukeVidal`, `model.claimDukeVidalForEcaz`, `model.settleCapturedLeaders`, `model.playTleilaxuGhola`. |

---

## Что сознательно остаётся за столом (не автоматизируется)

1. **Договорённости и блеф.** Союзы, обещания и обманы вводятся вручную (формы альянсов в окне Nexus, права союзника Фрименов, обмен картами CHOAM с союзником). Движок фиксирует только результат. Передача пряности вынесена в форму «Передача пряности» (`model.transferSpice`) — она покрывает и союзную передачу Императора в конце любой фазы, и договорённости за столом; блеф по-прежнему остаётся за игроками.
2. **Скрытая информация на одном устройстве.** Планы боя, ставки Silent Auction, просмотр верхней карты и подглядывание Атрейдесов реализованы как «передайте устройство» — движок не скрывает пиксели между игроками.
3. **Физические жетоны и карты.** No-Field, Discovery, террор, послы и Nexus-карты хранятся в состоянии и показываются в панелях, но не рисуются на карте как отдельные фишки (кроме маркеров фракций, бури и террора).
4. **Родные миры.** Модуль целиком включается и выключается тумблером «Родные миры» в лобби (`#homeworldsToggle`, `state.homeworldsEnabled`, флаг переживает сохранение; старые сейвы без флага продолжают играть с модулем). Выключенный модуль — это базовые правила: карт родных миров нет, полей на карте нет, порогов/оккупантов/перевозки на родные миры нет (третий блок в `createGame`: `homeworlds: false`), а второй мир Императора Салуса Секундус приходит и уходит вместе с модулем, а не отдельно. Способности фракций, не зависящие от карт (например, двойная сила сардаукаров в бою), остаются.

   Каждый родной мир рисуется полем в тёмной полосе за диском карты (`model.homeworldMapFields`, контейнер `#homeworldSites`). Места полей решаются на лету (`homeworldOrbitSlots`, кэш по числу фракций и набору подписей): динамическое программирование по 360 углам кольца радиуса 43.5–47.5 максимизирует минимальный зазор до подписей территорий и четырёх напечатанных эмблем фракций, удерживая поля порознь (≥85 % шага); это позволяет уложить семь полей, которые нужны столу из шести фракций с двумя мирами Императора. Тест проверяет наборы 2–6 фракций (для стола с Императором — на одно поле больше). Клик по полю выбирает мир, подсвечивает низкий порог (▼), оккупанта (⚑), резерв и стоящие там отряды; выбор цели в форме перевозки подставляется автоматически, а панель территории показывает текст порога и правило оккупанта. Перевозка (`shipToHomeworld`), бой (`resolveHomeworldBattle`) и занятие работают как раньше; боковая карточка `#homeworldList` осталась как сводка.

   **Два родных мира Императора.** В продвинутой игре Император одновременно владеет Кайтайном и Салуса Секундус (`HOMEWORLDS.emperor` + `EXTRA_HOMEWORLDS.emperor`, листы `KAITAIN FACE/BACK` и `SALUSA SECUNDUS FACE/BACK` в `OCR_TEXT.md`). Обе карты выводятся на карте отдельными полями (шесть фракций дают семь полей), имеют собственный порог, собственный оккупант и собственный резерв: на Кайтайне лежат обычные резервы (20 минус сардаукары), на Салусе — пять сардаукаров (`player.sardaukarReserve`, отдельно от `player.reserve`, но внутри общего резерва). Правила по картам:

   * Кайтайн: высокий порог 5–20 — сброс карт предательства за 2 пряности, +2 к колесу и −2 при взрыве; низкий 0–4 — половина платы за карты предательства, +3 к колесу и −3 при взрыве (`highDial`/`highExplosionLoss`).
   * Салуса Секундус: высокий порог 2–5 сардаукаров — сардаукары полной силы без пряности, +3 к колесу и −3 при взрыве; низкий 0–2 — сардаукаров нельзя возрождать бесплатно, +2 к колесу и −2 при взрыве. Полосы карты пересекаются ровно на 2, поэтому сторона запоминается (`homeworldSides`, `rememberHomeworldSides`): ниже 2 — низкая, выше 2 — высокая, на 2 остаётся прежняя. Оккупант Салусы лишает Императора преимущества сардаукаров (`sardaukarAdvantageCancelledByOccupier`). Низкий порог Салусы не даёт ни +1 бесплатного возрождения, ни +1 Charity — эти бонусы привязаны к основной карте (`lowThresholdActive`).
   * Между картами Император переносит силы перемещением в фазе высадки (`moveBetweenHomeworlds`, форма `homeworldTransferForm`), высадка на чужой мир идёт с любой из карт, а перевозка на Салусу принимает `salusa-secundus` как цель и как источник.
5. **Полный текст карт предательства.** Реализованы боевые карты (оружие/защита/worthless/дешёвый герой) и ключевые актион-карты; декоративные карты (Балисет, Джуба-плащ и т. п.) существуют как worthless-карты.

## Состояние полноты (проверка 2026-12)

Проверка «реализована ли вся игра» делалась сверкой `dune/OCR_TEXT.md` (все колоды и листы фракций) с кодом: состав колод сверялся по картам, преимущества фракций — по наличию модели и UI, спорные места — исполнением модели (`createGame` + вызов метода).

**Реализовано целиком:** цикл девяти фаз, буря (кубики/колода/колесо/метка/экостанция), вспышка пряности (28 карт, черви, Little Maker, Great Maker, Nexus), Charity + CHOAM Inflation, аукцион (включая Silent Auction, Once Around, Ричез-ликвидность и Black Market), возрождение (лимиты, лидеры, Квизац Хадерах, Сардаукары, Тлейлаксу), перевозка и движение (включая No-Field Ричез, скрытую крепость Иксиан), сражение (план, предатели, оружие/защита, взрыв, пряная сила, Федайкины, Сардаукары, преимущества крепостей, навыки лидеров), сбор пряности, проверка победы (включая спецпобеды Фрименов/Гильдии, предсказание БГ, вариант Homeworlds для Эказ), жетоны открытий, тех-токены, атомика, Тупиле, 12 фракций с их Karama-силами и родными мирами.

**Колоды:** база предательства — 25 карт / 34 жетона, совпадает с OCR; расширение предательства — 14 карт (48 в смешанном режиме); пряность 28; Nexus 12; крепости 6; открытия 6 карт / 8 жетонов; буря 9; навыки лидеров 11; тайник Ричез 10.

**Не реализовано (осознанно или как пробел):**

1. **Колода предательства — расширение** (`DECK TREACHERY EXPANSION`): реализована полностью (`TREACHERY_EXPANSION_CARDS`, переключатель `#treacheryExpansionToggle`, режим `mixed`). Все 14 карт учитываются в бою и в фазах, покрыты тестами.
2. **Колода крепостей** — раздаётся при старте (`STRONGHOLD_CARDS`, `dealStrongholdCards`), карта каждой крепости определяет преимущество и показывается в панели боя; `bank-subsidy` оплачивает до 2 пряности боевой силы из банка. Карта Иксиан копирует преимущество другой крепости через `setStrongholdCard`.
3. **Nexus-карты** — раздаются всем фракциям без союза (даже если союзов нет), играются из панели действий, 8 карт с механическим эффектом применяются движком (остальные — объявление за столом).
4. **Karama-силы:** Ричез (карта из тайника за 2 пряности), Эказ (разница дисков после вскрытия планов), Фримены (отмена Боевой грани), плюс блокировки преимуществ Ричез — всё с формами в UI.
5. **Союзные способности:** Гильдия (тариф для союзника, Troop Carrier, Fold Space), Император (передача пряности), Харконнены (предатель за союзника), Атрейдес (Пресвидение за союзника), Эказ (сохранение карты после проигранного боя), Бене Гессерит (Духовные советники: развёртывание при чужой высадке и обращение в бойцов).
6. **Навыки лидеров:** кроме бонусов к диску работают `bureaucrat` (−1 за каждую крепость владельца), `spice-broker` (2 пряности из банка после победы), `rihani-decipherer` (взять карты предателей после победы).
7. **Атрейдес: Пресвидение против No-Field** — при жетоне No-Field в области колесо и пряная сила не раскрываются (`reason: 'no-field'`).
8. **Иксиане: стартовая раздача** — просмотр карт вместо обычной раздачи (`resolveIxianCardPeek`, форма в панели действий).
9. **Мелкие точки без UI:** закрыты — тайный осмотр жетонов открытий (`peekDiscoveryToken`), сдвиг бури от «Ветрового прохода» (`setDiscoveryStormAdjust`), владелец экологической станции (`setEcologicalStation`).
10. **Родные миры как поля карты** — закрыто: кольцо полей на карте, см. п. 4.
11. **Салуса Секундус** (второй родной мир Императора) — закрыто: мир выведен отдельным полем, у него свой резерв сардаукаров, свой порог (0–2 / 2–5 с памятью стороны), свои бонусы к колесу и потери от взрыва, запрет бесплатного возрождения сардаукаров на низком пороге и отмена преимущества сардаукаров оккупантом; между Кайтайном и Салусой силы переносятся перемещением. Подробности — п. 4.
12. **Полный текст декоративных карт** (Балисет, Джуба-плащ и т. п.) — существуют как worthless-карты без отдельных эффектов.
13. **`prepareChoamAudit` / `resolveCalledSandworm`** — вызываются только из внутренних веток (аудит и Karama), отдельных форм не имеют.
14. **Call Sandworms / Bless the Maker: момент размещения** — закрыто. Червь, призванный Фрименами (вторая и последующие карты Шай-Хулуда, Great Maker и Karama-сила Bless the Maker), кладётся в очередь `pendingCalledWorms` и приходит в `closeNexusWindow` — то есть в конце Nexus, уже с учётом союзов и прав `wormProtection`, заключённых в Nexus. Первый червь фазы по-прежнему бьёт сразу по последней Вспышке (`devourTopSpiceSite`).

Итого: базовая игра и все 12 фракций играбельны от начала до победы; расширения (колода предательства, колода крепостей, Nexus, открытия, навыки лидеров, родные миры с двумя картами Императора) подключены к движку и к UI. Открытыми остаются только перечисленные упрощения (декоративные карты, варианты с двойной Вспышкой) и договорённости за столом.

## Как проверить

```bash
node --check dune/model.js && node --check dune/game.js
node tools/check.mjs --tests      # 328 тестов, включая новые блоки ниже
node tools/dev-server.mjs         # http://localhost:8080 — стол в браузере
```

Новые тестовые блоки (`tests/dune-model.test.mjs`):

- колода бури: карта задаёт ход, уходит в сброс, «метка бури» переставляет и меняет первого игрока;
- колесо бури;
- сардаукары: 2 силы, 1 против Фрименов, лимит возрождения;
- Ричез: ликвидация, Black Market, Karama, No-Field;
- No-Field: высадка, подсчёт сил, раскрытие;
- Silent Auction и ничьи по порядку бури;
- Nexus-карты: выдача без союза, Betrayal/Cunning;
- жетоны открытий: размещение при Discovery-вспышке, открытие;
- навыки лидеров: бонус к диску;
- экологическая станция: сдвиг бури на 1;
- родные миры: порог/преимущество, низкий порог (+1 возрождение, +1 Charity, Spice Vision), занятие и бой на карте, доли Гильдии/Кайтайна, шпионаж Тупиле, Дюк Видаль у оккупанта, победа союза Эказ через родные миры.
- расширение предательства: состав колод (14 / 48), Shield Snooper против яда, Poison Tooth против Сниффера, Artillery Strike со щитом, Reinforcements, Harass and Withdraw, Amal и Recruits;
- колода крепостей: раздача по одной карте, субсидия банка в бою, карта в отчёте о бое;
- Nexus-карты: механические эффекты (сардаукары, субоиды Иксиан) и ярлык Betrayal/Cunning;
- Karama: отмена Боевой грани Фрименов, карта ликвидации Ричез, разница дисков Эказ, блокировка преимуществ Ричез;
- Пресвидение Атрейдес: блокировка при No-Field, применение за союзника;
- Бене Гессерит: духовные советники (развёртывание при чужой высадке, обращение в бойцов);
- Гильдия: тариф для союзника, Troop Carrier, Fold Space и его блокировка Karama;
- Харконнены: предатель за союзника; Эказ: сохранение карты союзником после проигранного боя;
- навыки лидеров: Бюрократ, Торговец пряностью, Риханская дешифровщица;
- стартовая раздача Иксиан, передача пряности между фракциями.
- Фримены и червь: собственные силы не погибают (Wormriders), союзник — только по праву `wormProtection`;
- победа по крепостям (порог 3 / 4 на двоих / 4 в союзе) и победный сценарий Гильдии в конце игры;
- размещение послов Эказ (цена 1, 2, 3…) и скрытая мобильная крепость Иксиан после первой бури;
- кольцо родных миров на карте: по полю на фракцию, один радиус, без наложений, оккупант и отряды переезжают на поле;
- Call Sandworms: червь приходит в конце Nexus и щадит союзника, с которым договорились в Nexus.
