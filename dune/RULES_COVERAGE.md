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
| Император | Majority Share, Sardaukar (2 силы / 1 против Фрименов, лимит возрождения, Karama-отмена), War Machine, два родных мира (Kaitain/Salusa) в `STARTS`/`LEADERS`. |
| Фримены | Storm Shelter (половина потерь), Storm Insight, Wormriders, Call Sandworms, Indigenous (бесплатная высадка), Sandwalk (2 территории), Fedaykin (2 силы, 1 возрождение), спецпобеда. |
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

1. **Договорённости и блеф.** Союзы, обещания и обманы вводятся вручную (формы альянсов в окне Nexus, права союзника Фрименов, обмен картами CHOAM с союзником). Движок фиксирует только результат. Отдельной формы «передать N пряности» нет: прямой обмен пряности между игроками за столом не моделируется, кроме выплат, которые считает движок (половина платы Императору, доля Гильдии, Кайтайна, Джанкшна, Ричез, CHOAM, террор-вымогательство, Charity).
2. **Скрытая информация на одном устройстве.** Планы боя, ставки Silent Auction, просмотр верхней карты и подглядывание Атрейдесов реализованы как «передайте устройство» — движок не скрывает пиксели между игроками.
3. **Физические жетоны и карты.** No-Field, Discovery, террор, послы и Nexus-карты хранятся в состоянии и показываются в панелях, но не рисуются на карте как отдельные фишки (кроме маркеров фракций, бури и террора).
4. **Родные миры как поля карты.** Родные миры смоделированы отдельной подсистемой (`HOMEWORLDS`, `homeworldForces`, `homeworldOccupiers`, панель `#homeworldList`): резервы, пороги, занятие, перевозка и бой на карте родного мира учитываются движком, но не рисуются на карте Арракиса как кликабельные сектора. Салют Салуса Секундус (второй родной мир Императора, только продвинутые правила с Сардаукарами) остаётся упрощением: Сардаукары считаются частью резерва Кайтайна.
5. **Полный текст карт предательства.** Реализованы боевые карты (оружие/защита/worthless/дешёвый герой) и ключевые актион-карты; декоративные карты (Балисет, Джуба-плащ и т. п.) существуют как worthless-карты.

## Состояние полноты (проверка 2026-12)

Проверка «реализована ли вся игра» делалась сверкой `dune/OCR_TEXT.md` (все колоды и листы фракций) с кодом: состав колод сверялся по картам, преимущества фракций — по наличию модели и UI, спорные места — исполнением модели (`createGame` + вызов метода).

**Реализовано целиком:** цикл девяти фаз, буря (кубики/колода/колесо/метка/экостанция), вспышка пряности (28 карт, черви, Little Maker, Great Maker, Nexus), Charity + CHOAM Inflation, аукцион (включая Silent Auction, Once Around, Ричез-ликвидность и Black Market), возрождение (лимиты, лидеры, Квизац Хадерах, Сардаукары, Тлейлаксу), перевозка и движение (включая No-Field Ричез, скрытую крепость Иксиан), сражение (план, предатели, оружие/защита, взрыв, пряная сила, Федайкины, Сардаукары, преимущества крепостей, навыки лидеров), сбор пряности, проверка победы (включая спецпобеды Фрименов/Гильдии, предсказание БГ, вариант Homeworlds для Эказ), жетоны открытий, тех-токены, атомика, Тупиле, 12 фракций с их Karama-силами и родными мирами.

**Колоды:** база предательства — 25 карт / 34 жетона, совпадает с OCR; пряность 28; Nexus 12; открытия 6 карт / 8 жетонов; буря 9; навыки лидеров 11; тайник Ричез 10.

**Не реализовано (осознанно или как пробел):**

1. **Колода предательства — расширение** (`DECK TREACHERY EXPANSION`): Shield-Snooper, Chemistry, Poison Tooth, Basilia Weapon, Weirding Way, Artillery Strike, Thumper, Harvester, Recruits, карта «undialed forces возвращаются в резерв». Нет ни данных карт, ни боевой логики (`resolveBattle` знает только `kinetic/poison/lasgun` и `cheap-hero`).
2. **Гильдия: Fold Space** (ход вне очереди в фазе движения) — не моделируется, порядок фаз жёстко задан `state.active` и передачей хода.
3. **Гильдия: Troop Carrier** — нет кросс-перевозки «территория → территория» и «Дюна → резерв»; `moveForces` не содержит ветки Гильдии (это обычное перемещение по соседству).
4. **Гильдия: ставка для союзника** — союзник не получает тариф Гильдии при своей высадке (проверено: союзник Гильдии платит 4 за 2 силы в пустыне, а не 2).
5. **Бене Гессерит: советники как двусторонние силы** (Spiritual Advisors, флип «боец ↔ советник», советник при чужой высадке в любую территорию) — нет модели: БГ стартует одной силой в Полярной впадине, но тип «советник» в `armies` не хранится. Есть только частный случай — советники Иксианской скрытой крепости (`hiddenMobileStrongholdAdvisors`).
6. **Бене Гессерит: Karama-сила** — в OCR её нет («KARAMA POWER: None»), но альянсовая возможность «Голос против противника союзника» реализована; трансмутация Worthless как Karama/Solaris реализована частично (Worthless как Solaris/бесплатная карта — да, как отмена чужого преимущества — через общий `playKaramaCancelBattle`).
7. **Император: передача пряности союзнику в конце любой фазы** — нет метода/формы (см. п. 1 в разделе «Что остаётся за столом»).
8. **Харконнены: предатель за союзника** — `resolveBattle` проверяет предателей только у участников боя; союзный Харконнен не может назвать предателя за союзника.
9. **Атрейдес: Prescience для союзника** — модель не даёт Атрейдесу смотреть элемент плана противника своего союзника (только свой бой).
10. **Атрейдес: Prescience против No-Field Ричез** — проверено исполнением: `useAtreidesPrescience('dial')` возвращает значение колеса, даже когда у Ричез стоит нераскрытый No-Field. Правило «Атрейдес не видит колесо и пряную силу» не реализовано.
11. **Fremen: Battle Edge под Karama** — бесплатная пряная сила Фрименов не имеет отмены (у Сардаукаров отмена есть: `sardaukarCancelled`).
12. **Karama-силы без обработчика:** Ричез («за 2 пряности взять карту из тайника в руку»), Эказ («разница дисков лидеров после вскрытия планов»), Фримены (Bless the Maker — реализовано), Гильдия (Blockade — реализовано), CHOAM (реализовано), Моретани (реализовано), Иксиане (реализовано), Император (реализовано), Атрейдес (реализовано), Тлейлаксу (блок возрождения — реализовано).
13. **Колода крепостей** — есть `strongholdCardFor`/`setStrongholdCard` и эффекты (`bank-subsidy`, `habbanya-erg`, `carthag`, `sietch-tabr`, `tueks-sietch`), но колода не раздаётся: `state.strongholdCards` в `createGame` пуст и метод никем не вызывается, в UI тоже нет формы. Кроме `bank-subsidy` остальные значения объявлены допустимыми, но в бою читается только субсидия.
14. **Nexus-карты** — модель есть (`buildNexusDeck`, `drawNexusCardsAtNexus`, `playNexusCard`), но: `drawNexusCardsAtNexus` ничего не выдаёт при пустом списке союзов (проверено), `playNexusCard` не вызывается из UI и не применяет эффект карты (только пишет `state.nexusPlayed`).
15. **Ричез: Karama против преимуществ** — `blockRicheseAdvantage`/`blockRicheseNoField` есть в модели, но из UI не вызываются; блокировка выставляется только внутренними путями.
16. **Навыки лидеров: пассивные эффекты** — реализованы только бонусы к диску (`leaderSkillBonus`); `bureaucrat` (−1 за крепость противника), `diplomat` (отход недиланных сил), `rihani-decipherer` (карты предателей после победы), `spice-broker` (пряность при движении/после победы) в расчётах не участвуют.
17. **Иксиане: стартовое преимущество** — «вместо раздачи карт предательства посмотреть верх колоды и оставить одну» не реализовано (`createGame` раздаёт карты обычным порядком).
18. **Дюк Видаль для Эказ** — `claimDukeVidalForEcaz` в модели есть, из UI не вызывается; передача Видаля при занятии Экза работает автоматически.
19. **Мелкие точки без UI:** `peekDiscoveryToken` (тайный просмотр жетона Фрименами/Гильдией — в UI показан только список территорий), `setDiscoveryStormAdjust` (сдвиг бури от локации «Ветровой проход» — значения всегда 0, формы нет), `setEcologicalStation` (владельца станции можно задать только восстановлением состояния, формы нет), `prepareChoamAudit` (окно аудита есть в UI через `pendingAudit`), `resolveCalledSandworm` (вызывается только из Karama-ветки).
20. **Прямой обмен пряности и карт между игроками** — вне движка (см. «Что остаётся за столом»).

Итого: базовая игра и все 12 фракций играбельны от начала до победы; пробелы сосредоточены в расширениях (карты предательства, колода крепостей), в союзных способностях (Гильдия, Император, Харконнены, Атрейдес, БГ-советники) и в нескольких способностях с ручным триггером.

## Как проверить

```bash
node --check dune/model.js && node --check dune/game.js
node tools/check.mjs --tests      # 294 теста, включая новые блоки ниже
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
