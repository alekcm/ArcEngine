// ============================================================================
//  fs-mutate-screens.mjs — мутационная таблица проверок экрана
// ----------------------------------------------------------------------------
//  node tools/fs-mutate-screens.mjs              все мутации
//  node tools/fs-mutate-screens.mjs lobby        только проверки со словом
//  node tools/fs-mutate-screens.mjs --list       напечатать таблицу
//
//  fs-mutate-rules.mjs делает это для правил. Экраны оставались без такой
//  таблицы — и дважды ломались незамеченными: лобби не рисовалось вовсе, а
//  миры съезжали к центру тайла и наезжали друг на друга. Обе поломки были в
//  коде, который ни одна проверка правил не трогает.
//
//  Правило таблицы то же: ломать смысл, а не форматирование. Мутация обязана
//  быть такой, какою её мог бы сделать человек: «взять функцию вместо её
//  значения», «взять половину вместо целого», «спросить .is() у ничего».
// ============================================================================
import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';
import { execFileSync } from 'node:child_process';

const ROOT = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '..');

/**
 * `old` обязан встречаться в `file` ровно один раз; `check` — фильтр
 * tools/fs-screens.mjs (подстрока имени проверки или её текста).
 */
const TABLE = [
    // The saved combat step decides whether the reroll is exact or up-to,
    // even when a modelled older question carries contradictory UI flags.
    {
        check: 'combat-reroll-count', file: 'js/fs/FSGame.js',
        old: "                const any = diceMode === null ? !!q.any : diceMode === 'atMost';",
        new: "                const any = diceMode === 'atMost' || q.any;",
        why: 'устаревший признак не разрешает пустой обязательный переброс',
    },
    {
        check: 'combat-reroll-count', file: 'js/fs/FSGame.js',
        old: '                    enabled: any || this.effectPick.length === q.n,',
        new: '                    enabled: true,',
        why: 'подтверждение точного переброса недоступно до полного выбора',
    },
    {
        check: 'necron-resurrect-choice', file: 'js/fs/FSGame.js',
        old: "                if (q.op === 'resurrectOffer') {",
        new: '                if (false) {',
        why: 'сфера предлагает сбросить план или отказаться, не выдумывает плату кубиком',
    },
    {
        check: 'tau-evasion-fallen', file: 'js/fs/FSGame.js',
        old: '                    || s.structures.find(st => st.id === id) || this.questionToken(s, id) || this.questionFallen(s, id)).filter(Boolean);',
        new: '                    || s.structures.find(st => st.id === id) || this.questionToken(s, id)).filter(Boolean);',
        why: 'уничтоженные кандидаты Уклонения видны в списке',
    },
    // --- выборы карт: на разных кнопках действительно разные награды -------
    {
        check: 'mech-blessing-ui',
        file: 'js/fs/FSGame.js',
        old: "            ctx.status = this.status || 'Шторм сдвинут — событие можно разыгрывать.';\n            ctx.actions.push({\n                kind: 'primary', icon: 'ui.next',\n                label: 'Разыграть событие',\n                enabled: true,\n                onClick: confirmResolve,",
        new: "            ctx.status = this.status || 'Шторм сдвинут — событие можно разыгрывать.';\n            ctx.actions.push({\n                kind: 'primary', icon: 'ui.next',\n                label: 'Разыграть событие',\n                enabled: true,\n                onClick: skipEvent,",
        why: 'кнопка события не должна молча отказываться от его эффекта',
    },
    {
        check: 'infiltrator-choices-ui',
        file: 'js/fs/FSGame.js',
        old: '                    if (gain) {',
        new: '                    if (false) {',
        why: 'обе кнопки снова показывают одно предложение вместо разных кубиков и жетонов',
    },
    {
        check: 'mechanicus-mixed-choices-ui',
        file: 'js/fs/FSGame.js',
        old: "                    const randomDie = opt && opt.op === 'gainDie' && opt.kind === 'any';",
        new: '                    const randomDie = false;',
        why: 'пустой кубик для броска снова не отличается от жетонов в другой ветке',
    },
    // --- the same browser can rejoin more than one room ---------------------
    {
        check: 'lan-identities-ui',
        file: 'js/fs/FSGame.js',
        old: "        this.id = (this.room && Store.get('fs.id.' + this.room))\n            || (/^[A-Za-z0-9_-]{32}$/.test(legacy) ? legacy : '');",
        new: "        this.id = /^[A-Za-z0-9_-]{32}$/.test(legacy) ? legacy : '';",
        why: 'секрет своей комнаты не выбирается при повторном входе',
    },
    {
        check: 'lan-identities-ui',
        file: 'js/fs/FSGame.js',
        old: "                const saved = room && Store.set('fs.id.' + room, msg.id);",
        new: '                const saved = false;',
        why: 'переподключение не сохраняет секрет под кодом комнаты',
    },
    {
        check: 'lan-identities-ui',
        file: 'js/fs/FSGame.js',
        old: "            || (/^[A-Za-z0-9_-]{32}$/.test(legacy) ? legacy : '');",
        new: '            || legacy;',
        why: 'старый публичный id предлагается в качестве секрета другой комнаты',
    },
    {
        check: 'lan-identities-ui',
        file: 'js/fs/FSGame.js',
        old: "                if (saved && Store.get('fs.id') === msg.id) Store.remove('fs.id');",
        new: "                if (saved) Store.remove('fs.id');",
        why: 'новое место в другой комнате стирает старый ещё не привязанный секрет',
    },
    {
        check: 'lan-identities-ui',
        file: 'js/fs/FSGame.js',
        old: "        this.room = (params.get('room') || '').trim().toUpperCase() || defaultRoom;",
        new: "        this.room = (params.get('room') || '').trim().toUpperCase();",
        why: 'обычный адрес не может узнать сохранённый ключ комнаты по умолчанию',
    },
    {
        check: 'lan-identities-ui',
        file: 'js/fs/FSGame.js',
        old: "        this.room = (params.get('room') || '').trim().toUpperCase() || defaultRoom;",
        new: "        this.room = (params.get('room') || '').toUpperCase() || defaultRoom;",
        why: 'пробелы в ссылке мешают найти ключ канонической комнаты',
    },
    {
        check: 'lan-retry-ui',
        file: 'js/fs/FSNet.js',
        old: '                    if (msg.id) net.id = msg.id;',
        new: '                    net.id = msg.id;',
        why: 'отказ сервера стирает секрет перед следующим переподключением',
    },
    // --- the faction sheet identifies each miniature ------------------------
    {
        check: 'mech-models-ui',
        file: 'js/fs/FSView.js',
        old: '            "крепкие-крейсеры": ["Warhammer/Адептус механикус/", "3BE5D3DB99F0A3C584A3DA58B36C2CC406D931CE_AM_0.obj"],',
        new: '            "крепкие-крейсеры": ["Warhammer/Адептус механикус/", "D431C9519F34BBE811FFCD0D2609BDA9735C741D_T0.obj"],',
        why: 'крейсер не должен использовать модель скитария',
    },
    // --- лобби ---------------------------------------------------------------
    {
        check: 'lobby-1',
        file: 'js/fs/FSUI.js',
        old: "        root.classList.toggle('is-planning', !!game && game.is(GamePhase.PLANNING));",
        new: "        root.classList.toggle('is-planning', game.is(GamePhase.PLANNING));",
        why: 'лобби без состояния: GamePhase.of(null).is() роняет отрисовку ДО меню — на экране пустая сцена',
    },
    {
        check: 'lobby-2',
        file: 'js/fs/FSUI.js',
        old: '        this.currentLobby = null;\n        this.renderModern(state, ctx);',
        new: '        this.renderModern(state, ctx);',
        why: 'отрисовка не выходит из режима лобби: меню остаётся поверх партии, доски не видно',
    },
    // --- панель участников ---------------------------------------------------
    {
        check: 'panel-1',
        file: 'js/fs/FSUI.js',
        old: "[['asset.forge', count('forge'), 'Кузницы'], ['asset.cache', count('cache'), 'Запасы'], ['order.event', count('reinforcement'), 'Подкрепления']]",
        new: "[['asset.forge', count, 'Кузницы'], ['asset.cache', count, 'Запасы'], ['order.event', count, 'Подкрепления']]",
        why: 'в панели участников печатается исходник замыкания вместо чисел жетонов',
    },
    {
        check: 'panel-2',
        file: 'js/fs/FSUI.js',
        old: "            [['asset.forge', count('forge'), 'Кузницы'], ['asset.cache', count('cache'), 'Запасы'], ['order.event', count('reinforcement'), 'Подкрепления']].forEach(([icon, amount, title]) => {",
        new: "            [['asset.forge', count('forge'), 'Кузницы'], ['asset.cache', count('forge'), 'Запасы'], ['order.event', count('forge'), 'Подкрепления']].forEach(([icon, amount, title]) => {",
        why: 'все три значка показывают одно число — тайники и подкрепления врут',
    },
    {
        check: 'panel-3',
        file: 'js/fs/FSUI.js',
        old: "            header.append(this.el('span', 'fs-brand', 'FORBIDDEN STARS'), this.el('i', 'fs-divider'));",
        new: "            header.append(this.el('span', 'fs-brand', ''), this.el('i', 'fs-divider'));",
        why: 'верхняя плашка партии пустая — не видно, что игра началась',
    },
    // --- сборка: обе стороны, значки и этап целей ----------------------------
    {
        check: 'setup-ui-1',
        file: 'js/fs/FSGame.js',
        old: '            for (const face of FS_RULES.tileFaces(id)) {',
        new: '            for (const face of FS_RULES.tileFaces(id).filter(t => t.id === id)) {',
        why: 'вновь показана только одна сторона каждого тайла',
    },
    {
        check: 'setup-ui-1',
        file: 'js/fs/FSUI.js',
        old: "                const group = a.handTile || String(a.tile.id).replace(/[AB]$/, '');",
        new: "                const group = String(a.tile.id);",
        why: 'стороны одного тайла попали в разные ряды',
    },
    {
        check: 'setup-ui-1',
        file: 'js/fs/FSUI.css',
        old: '.fs-tile-row{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));',
        new: '.fs-tile-row{display:grid;grid-template-columns:repeat(1,minmax(0,1fr));',
        why: 'стороны снова расположены одна под другой',
    },
    {
        check: 'setup-ui-1',
        file: 'js/fs/FSGame.js',
        old: '                        this.pending = { handTile: id, tile: face.id, rotation, cell };',
        new: '                        this.pending = { handTile: id, tile: id, rotation, cell };',
        why: 'клик по стороне B выбирает A',
    },
    {
        check: 'setup-ui-2',
        file: 'js/fs/FSGame.js',
        old: '                const active = selected && selected.handTile === id && selected.tile === face.id;',
        new: '                const active = selected && selected.handTile === id;',
        why: 'обе стороны подсвечены как выбранные одновременно',
    },
    {
        check: 'setup-ui-2',
        file: 'js/fs/FSGame.js',
        old: '                        const rotation = selected && selected.handTile === id ? selected.rotation : 0;',
        new: '                        const rotation = 0;',
        why: 'смена стороны сбрасывает поворот',
    },
    {
        check: 'setup-ui-2',
        file: 'js/fs/FSGame.js',
        old: '                    areas: FS_RULES.createSystemFromTile({ systems: [] }, face, me, 0, 0, selected.rotation).areas,',
        new: '                    areas: FS_RULES.createSystemFromTile({ systems: [] }, face, me, 0, 0, 0).areas,',
        why: 'секторы миниатюры не поворачиваются вместе с тайлом',
    },
    {
        check: 'setup-ui-2',
        file: 'js/fs/FSGame.js',
        old: "        const sent = this.net.cmd({ type: 'placeSystemTile', tile: p.tile, rotation: p.rotation, row: p.cell.row, col: p.cell.col });",
        new: "        const sent = this.net.cmd({ type: 'placeSystemTile', tile: p.handTile, rotation: p.rotation, row: p.cell.row, col: p.cell.col });",
        why: 'подтверждение ставит физический тайл стороной A вместо выбранной B',
    },
    {
        check: 'setup-ui-3',
        file: 'js/fs/FSUI.js',
        old: '                info.append(stats);\n                if (world.assets && world.assets.length) {',
        new: "                info.append(stats);\n                if (world.objective) info.append(this.el('span', '', 'Цель'));\n                if (world.assets && world.assets.length) {",
        why: 'в миниатюре вновь показана возможность поставить цель',
    },
    {
        check: 'setup-ui-3',
        file: 'js/fs/FSUI.js',
        old: "                stats.append(stat('asset.materiel', 'Материя', world.materiel || 0), stat('mark.skull', 'Вместимость', world.capacity));",
        new: "                stats.append(stat('asset.forge', 'Материя', world.materiel || 0), stat('mark.skull', 'Вместимость', world.capacity));",
        why: 'материя обозначена значком кузницы',
    },
    {
        check: 'setup-ui-3',
        file: 'js/fs/FSUI.js',
        old: "                stats.append(stat('asset.materiel', 'Материя', world.materiel || 0), stat('mark.skull', 'Вместимость', world.capacity));",
        new: "                stats.append(stat('asset.materiel', 'Материя', world.materiel || 0), stat('mark.skull', 'Вместимость', 3));",
        why: 'вместимость всех миров показана как три',
    },
    {
        check: 'setup-ui-3',
        file: 'js/fs/FSUI.js',
        old: '                sector.append(name);',
        new: "                const stats = this.el('span', 'fs-tile-stats');\n                stats.append(stat('mark.skull', 'Вместимость', FS_RULES.AREA_CAP));\n                sector.append(name, stats);",
        why: 'вместимость снова нарисована в пустоте',
    },
    {
        check: 'setup-ui-3',
        file: 'js/fs/FSUI.js',
        old: '                sector.append(name);',
        new: "                sector.append(name, this.iconEl('mark.skull'), this.el('span', '', '3'));",
        why: 'череп и число вернулись в пустоту без контейнера характеристики',
    },
    {
        check: 'setup-ui-3',
        file: 'js/fs/FSUI.js',
        old: "            forge: ['asset.forge', 'Кузница'], cache: ['asset.cache', 'Запасы'],",
        new: "            forge: ['asset.cache', 'Кузница'], cache: ['asset.cache', 'Запасы'],",
        why: 'кузница показана значком запасов',
    },
    {
        check: 'setup-ui-3',
        file: 'js/fs/FSUI.js',
        old: '                    for (const asset of world.assets) {',
        new: '                    for (const asset of new Set(world.assets)) {',
        why: 'два одинаковых ресурса стали одним',
    },
    {
        check: 'setup-ui-4',
        file: 'js/fs/FSGame.js',
        old: "            // The pick buttons already show the remaining count of each piece.\n            const structureNames = { factory: 'Фабрика', bastion: 'Бастион', city: 'Город' };",
        new: "            ctx.tokens = [{ icon: 'mark.ground', label: 'Войска', count: 1 }];\n            const structureNames = { factory: 'Фабрика', bastion: 'Бастион', city: 'Город' };",
        why: 'дублирующая полоса «Ваши жетоны» вернулась на этапе сил',
    },
    {
        check: 'setup-ui-4',
        file: 'js/fs/FSGame.js',
        old: "                    kind: 'pick', icon: def && def.type === 'ship' ? 'mark.ship' : 'mark.ground', count,",
        new: "                    kind: 'pick', icon: def && def.type === 'ship' ? 'mark.ship' : 'mark.ground',",
        why: 'число оставшихся отрядов пропало с кнопок',
    },
    {
        check: 'setup-ui-4',
        file: 'js/fs/FSGame.js',
        old: '            ctx.hand = (setup.objectiveOptions || []).map(option => {',
        new: '            ctx.hand = [].map(option => {',
        why: 'вместе с индикацией цели исчез сам выбор жетона соперника',
    },
    {
        check: 'setup-ui-5',
        file: 'js/fs/FSUI.js',
        old: "        const stageMode = board && board.is(BoardSetup.TILES) ? 'tile' : ctx.mode;",
        new: '        const stageMode = ctx.mode;',
        why: 'при выборе нижнего тайла список снова прыгает наверх',
    },
    {
        check: 'setup-ui-6',
        file: 'js/fs/FSUI.js',
        old: "        root.classList.toggle('is-setup-tiles', !!(game && game.is(GamePhase.SETUP) && board && board.is(BoardSetup.TILES)));",
        new: "        root.classList.toggle('is-setup-tiles', !!(game && game.is(GamePhase.SETUP) && ctx.mode === 'placeTile'));",
        why: 'до первого выбора компактная мобильная панель не включается',
    },
    {
        check: 'setup-ui-6',
        file: 'js/fs/FSUI.css',
        old: '.fs-shell.is-mobile.is-setup-tiles .fs-main-panel{bottom:10px;height:min(44vh,350px);',
        new: '.fs-shell.is-mobile.is-setup-tiles .fs-main-panel{bottom:10px;height:min(36vh,300px);',
        why: 'миниатюры не помещаются в слишком низкой панели',
    },
    {
        check: 'setup-ui-6',
        file: 'js/fs/FSUI.css',
        old: 'left:auto;right:10px;width:min(356px,45vw);height:calc(100vh - 65px);',
        new: 'left:auto;right:10px;width:100vw;height:calc(100vh - 65px);',
        why: 'в альбомной ориентации панель перекрывает центр доски',
    },
    {
        check: 'setup-ui-6',
        file: 'js/fs/FSUI.css',
        old: 'width:min(360px,calc(100vw - 16px));max-width:calc(100vw - 16px);',
        new: 'width:500px;',
        why: 'подтверждение тайла обрезано по краям телефона',
    },
    // --- отмена сборки: снимок сервера и объекты стола -----------------------
    {
        check: 'setup-undo-1',
        file: 'js/fs/FSView.js',
        old: '        this.syncTiles(view, state);',
        new: '        void state;',
        why: 'отменённый тайл остаётся поверх доступной клетки',
    },
    {
        check: 'setup-undo-1',
        file: 'js/fs/FSView.js',
        old: '        for (const mesh of [rec.base, rec.top, ...rec.decorations]) World3D.removeObject(locationView, mesh);',
        new: '        for (const mesh of [rec.base, rec.top, ...rec.decorations]) void mesh;',
        why: 'геометрия отменённого тайла не удаляется со стола',
    },
    {
        check: 'setup-undo-1',
        file: 'js/fs/FSView.js',
        old: '            for (const mesh of [planet.mesh, planet.clouds, planet.atmosphere, planet.rim]) if (mesh) World3D.removeObject(locationView, mesh);',
        new: '            for (const mesh of [planet.mesh, planet.clouds, planet.atmosphere, planet.rim]) void mesh;',
        why: 'миры отменённого тайла остаются в сцене',
    },
    {
        check: 'setup-undo-1',
        file: 'js/fs/FSView.js',
        old: '            view.planets.delete(key);',
        new: '            void key;',
        why: 'кэш планет сохраняет прежние миры после отмены',
    },
    {
        check: 'setup-undo-1',
        file: 'js/fs/FSView.js',
        old: '        rec.mat.dispose(false, false);',
        new: '        void rec.mat;',
        why: 'материалы отменённых тайлов накапливаются',
    },
    {
        check: 'setup-undo-1',
        file: 'js/fs/FSView.js',
        old: '        rec.tex.dispose();',
        new: '        void rec.tex;',
        why: 'текстуры отменённых тайлов накапливаются',
    },
    {
        check: 'setup-undo-2',
        file: 'js/fs/FSView.js',
        old: '            if (!sys || rec.placement !== this.tilePlacementKey(sys)) this.removeTile(view, id);',
        new: '            if (!sys) this.removeTile(view, id);',
        why: 'переиспользованный id не пересоздаётся при смене клетки или стороны',
    },
    {
        check: 'setup-undo-2',
        file: 'js/fs/FSView.js',
        old: '        return JSON.stringify([sys.tile, sys.row, sys.col, sys.rotation || 0, sys.owner]);',
        new: '        return JSON.stringify([sys.tile, sys.rotation || 0, sys.owner]);',
        why: 'новая клетка не отличима от прежней',
    },
    {
        check: 'setup-undo-2',
        file: 'js/fs/FSView.js',
        old: '        return JSON.stringify([sys.tile, sys.row, sys.col, sys.rotation || 0, sys.owner]);',
        new: '        return JSON.stringify([sys.row, sys.col, sys.rotation || 0, sys.owner]);',
        why: 'другая сторона тайла не отличима от прежней',
    },
    {
        check: 'setup-undo-2',
        file: 'js/fs/FSView.js',
        old: '        return JSON.stringify([sys.tile, sys.row, sys.col, sys.rotation || 0, sys.owner]);',
        new: '        return JSON.stringify([sys.tile, sys.row, sys.col, sys.owner]);',
        why: 'поворот тайла не учитывается при переиспользовании id',
    },
    {
        check: 'setup-undo-3',
        file: 'js/fs/FSGame.js',
        old: '        if (this.setupKey !== setupKey) {\n            FSView.clearSetupPreview(this.view);\n            FSView.clearGhost(this.view);',
        new: '        if (this.setupKey !== setupKey) {\n            FSView.clearSetupPreview(this.view);',
        why: 'при отмене этапа целей остаётся неподтверждённый жетон',
    },
    {
        check: 'setup-undo-3',
        file: 'js/fs/FSView.js',
        old: '        ghost.root.dispose();',
        new: '        void ghost.root;',
        why: 'объект призрака остаётся после отмены цели',
    },
    {
        check: 'setup-undo-3',
        file: 'js/fs/FSView.js',
        old: '        ghost.mat.dispose(false, false);',
        new: '        void ghost.mat;',
        why: 'материал призрака остаётся после отмены цели',
    },
    {
        check: 'setup-undo-4',
        file: 'js/fs/FSGame.js',
        old: '                const option = (view.setup.objectiveOptions || []).find(o => o.faction === this.pending.faction);',
        new: '                const option = (view.setup.objectiveOptions || []).find(o => o.faction === this.pending.faction) || { faction: this.pending.faction, areas: [this.pending.pos] };',
        why: 'после отката выбранный жетон остаётся даже когда стал недопустим',
    },
    {
        check: 'setup-undo-4',
        file: 'js/fs/FSGame.js',
        old: '                } else if (this.pending.pos && !option.areas.includes(this.pending.pos)) {',
        new: '                } else if (false) {',
        why: 'для жетона остаётся выбран уже занятый мир',
    },
    {
        check: 'setup-undo-5',
        file: 'js/fs/FSView.js',
        old: '        this.removeTile(preview.ghost, preview.sys.id);',
        new: '        void preview;',
        why: 'смена стороны оставляет на столе объекты предпросмотра',
    },
    {
        check: 'setup-undo-6',
        file: 'js/fs/FSGame.js',
        old: "    cancelSetupTile() {\n        if (this.setupSubmitting) return;\n        this.cancelChoice();\n    }",
        new: "    cancelSetupTile() {\n        if (this.setupSubmitting) return;\n        this.mode = 'idle'; this.pending = null; this.refresh();\n    }",
        why: 'кнопка отмены снимает выбор, но оставляет предпросмотр',
    },
    {
        check: 'setup-undo-6',
        file: 'js/fs/FSGame.js',
        old: "        if (this.mode === 'placeTile' || this.mode.startsWith('setup')) {\n            FSView.clearSetupPreview(this.view);\n            FSView.clearGhost(this.view);\n            FSView.clearHighlights(this.view);\n        }",
        new: "        if (this.mode === 'placeTile' || this.mode.startsWith('setup')) {\n            FSView.clearGhost(this.view);\n            FSView.clearHighlights(this.view);\n        }",
        why: 'отмена выбора оставляет предпросмотр тайла',
    },
    {
        check: 'setup-undo-6',
        file: 'js/fs/FSGame.js',
        old: "        if (this.mode === 'placeTile' || this.mode.startsWith('setup')) {\n            FSView.clearSetupPreview(this.view);\n            FSView.clearGhost(this.view);\n            FSView.clearHighlights(this.view);\n        }",
        new: "        if (this.mode === 'placeTile' || this.mode.startsWith('setup')) {\n            FSView.clearSetupPreview(this.view);\n            FSView.clearGhost(this.view);\n        }",
        why: 'после отмены остаются кольца доступных клеток',
    },
    {
        check: 'setup-undo-7',
        file: 'js/fs/FSGame.js',
        old: "        if (this.mode === 'placeTile' || this.mode.startsWith('setup')) {\n            FSView.clearSetupPreview(this.view);\n            FSView.clearGhost(this.view);\n            FSView.clearHighlights(this.view);\n        }",
        new: "        if (this.mode === 'placeTile' || this.mode.startsWith('setup')) {\n            FSView.clearSetupPreview(this.view);\n            FSView.clearHighlights(this.view);\n        }",
        why: 'ПКМ или Escape оставляют призрак отменённой цели',
    },
    {
        check: 'setup-undo-6',
        file: 'js/fs/FSGame.js',
        old: "            if (this.mode !== 'idle') this.cancelChoice();\n        }, true);\n    }\n\n    highlightSetupTargets() {",
        new: "            if (this.mode !== 'idle') { this.mode = 'idle'; this.pending = null; this.refresh(); }\n        }, true);\n    }\n\n    highlightSetupTargets() {",
        why: 'Escape снимает выбор, но не очищает доску',
    },
    {
        check: 'setup-undo-6',
        file: 'js/fs/FSGame.js',
        old: "        if (this.mode !== 'idle') this.cancelChoice();\n    }\n\n    // The click on a model that is over the capacity of its area: it goes back to",
        new: "        if (this.mode !== 'idle') { this.mode = 'idle'; this.pending = null; this.refresh(); }\n    }\n\n    // The click on a model that is over the capacity of its area: it goes back to",
        why: 'ПКМ снимает выбор, но не очищает доску',
    },
    {
        check: 'setup-undo-7',
        file: 'js/fs/FSGame.js',
        old: '                        this.pending = { faction: option.faction, pos: null };\n                        FSView.clearGhost(this.view);',
        new: '                        this.pending = { faction: option.faction, pos: null };',
        why: 'при смене или повторном выборе жетона остаётся старый призрак',
    },
    {
        check: 'setup-undo-8',
        file: 'js/fs/FSGame.js',
        old: '                const inHand = (view.setup.hand || []).some(id => id === this.pending.handTile\n                    && FS_RULES.tileFaces(id).some(face => face.id === this.pending.tile));',
        new: '                const inHand = true;',
        why: 'после переподключения остаётся выбран тайл, которого больше нет в руке',
    },
    {
        check: 'setup-undo-8',
        file: 'js/fs/FSGame.js',
        old: '                    FSView.clearSetupPreview(this.view); FSView.clearHighlights(this.view);\n                } else if (this.pending.cell',
        new: '                    FSView.clearHighlights(this.view);\n                } else if (this.pending.cell',
        why: 'снятый с выбора тайл оставляет предпросмотр',
    },
    {
        check: 'setup-undo-8',
        file: 'js/fs/FSGame.js',
        old: '                } else if (this.pending.cell && !(view.setup.legalCells || []).some(c => c.row === this.pending.cell.row && c.col === this.pending.cell.col)) {',
        new: '                } else if (false) {',
        why: 'недопустимая клетка остаётся выбрана после переподключения',
    },
    {
        check: 'setup-undo-8',
        file: 'js/fs/FSGame.js',
        old: '                } else if (this.pending.cell && !(view.setup.legalCells || []).some(c => c.row === this.pending.cell.row && c.col === this.pending.cell.col)) {',
        new: '                } else if (this.pending.cell) {',
        why: 'снимается даже выбор, который всё ещё допустим',
    },
    {
        check: 'setup-undo-8',
        file: 'js/fs/FSGame.js',
        old: '                    this.pending.cell = null; FSView.clearSetupPreview(this.view);',
        new: '                    this.pending.cell = null;',
        why: 'у недопустимой клетки остаётся предпросмотр',
    },
    {
        check: 'setup-undo-8',
        file: 'js/fs/FSGame.js',
        old: "        if (view.phase === 'setup' && this.mode === 'placeTile') this.highlightSetupCells();\n        else if (view.phase === 'setup' && this.mode.startsWith('setup')) this.highlightSetupTargets();",
        new: "        if (view.phase === 'setup' && this.mode.startsWith('setup')) this.highlightSetupTargets();",
        why: 'на новом снимке остаются кольца старых клеток',
    },
    // --- камера: поворот правой кнопкой и клавиши ----------------------
    {
        check: 'cam-1',
        file: 'js/CameraControl.js',
        old: '        if (!this.azimuthLocked) this.azimuth += dAzimuth;',
        new: '        void dAzimuth;',
        why: 'поворот по горизонтали не применяется: камера не крутится правой кнопкой',
    },
    {
        check: 'cam-1b',
        file: 'js/CameraControl.js',
        old: "        else if (e.button === 2 && this.azimuthLocked) mode = 'pan';\n        else if (e.button === 2 && (this.free || this.c.orbit > 0)) mode = this.followObj ? 'orbit' : 'look';",
        new: "        else if (e.button === 2) mode = 'pan';",
        why: 'правая кнопка только панорамирует: камеру не повернуть никогда',
    },
    {
        check: 'cam-2',
        file: 'js/CameraControl.js',
        old: '        this.pitch = this._clampPitch(this.pitch + dPitch);',
        new: '        this.pitch = this.pitch;',
        why: 'наклон камеры не применяется',
    },
    {
        check: 'cam-2b',
        file: 'js/CameraControl.js',
        old: '        const tx = e.x + Math.cos(this.azimuth) * cp * d;\n        const ty = e.y + Math.sin(this.azimuth) * cp * d;',
        new: '        const tx = e.x;\n        const ty = e.y;',
        why: 'вид не поворачивается: точка взгляда остаётся в глазу, камера «переезжает»',
    },
    {
        check: 'cam-3',
        file: 'js/CameraControl.js',
        old: "    KeyA: [0, -1, 0], ArrowLeft: [0, -1, 0], KeyD: [0, 1, 0], ArrowRight: [0, 1, 0]\n};",
        new: "    KeyA: [0, -1, 0], ArrowLeft: [0, -1, 0], KeyD: [0, 1, 0], ArrowRight: [0, 1, 0],\n    KeyQ: [0, 0, -1], KeyE: [0, 0, 1]\n};",
        why: 'старое поведение вернулось: Q/E снова двигают камеру',
    },
    {
        check: 'cam-4',
        file: 'js/CameraControl.js',
        old: '        if (CameraController.FLY_KEYS[e.code]) {',
        new: "        if (e.code === 'KeyQ' || e.code === 'KeyE') { e.preventDefault(); return; }\n        if (CameraController.FLY_KEYS[e.code]) {",
        why: 'камера перехватывает Q/E: игра не получает поворот тайла',
    },
    {
        check: 'cam-5',
        file: 'js/fs/FSGame.js',
        old: "            const action = { KeyQ: 'left', KeyE: 'right', KeyF: 'flip' }[e.code];",
        new: "            const action = { KeyF: 'flip' }[e.code];",
        why: 'сборка карты потеряла поворот тайла',
    },
    {
        check: 'cam-6',
        file: 'js/fs/FSGame.js',
        old: '        cam.azimuth = -Math.PI / 2;                       // north up',
        new: '        cam.azimuth = -Math.PI / 2; cam.lockAzimuth(true); // north up',
        why: 'игра запирает азимут при настройке камеры',
    },
    {
        check: 'cam-7',
        file: 'js/fs/FSGame.js',
        old: '        const deg = -cam.azimuth * 180 / Math.PI - 90;',
        new: '        const deg = cam.azimuth * 180 / Math.PI - 90;',
        why: 'компас врёт в другую сторону: знак угла перепутан',
    },
    {
        check: 'cam-8',
        file: 'js/fs/FSGame.js',
        old: '        cam.altWASD = true;                               // keep flying while Alt reveals the unit chips',
        new: '        cam.altWASD = false;                              // keep flying while Alt reveals the unit chips',
        why: 'игра не разрешает движение при зажатом Alt',
    },
    {
        check: 'cam-8',
        file: 'js/CameraControl.js',
        old: '        if ((e.ctrlKey || e.metaKey || e.altKey) && !altFlight) return;',
        new: '        if (e.ctrlKey || e.metaKey || e.altKey) return;',
        why: 'Alt снова блокирует WASD',
    },
    {
        check: 'cam-8',
        file: 'js/CameraControl.js',
        old: '/^Key[WASD]$/.test(e.code)',
        new: '/^Key[WAS]$/.test(e.code)',
        why: 'Alt+D не двигает камеру вправо',
    },
    {
        check: 'cam-8',
        file: 'js/CameraControl.js',
        old: '(!e.ctrlKey || altGraph)',
        new: '!e.ctrlKey',
        why: 'правый AltGraph не работает, если система одновременно сообщает Ctrl',
    },
    {
        check: 'cam-8',
        file: 'js/CameraControl.js',
        old: "        if (CameraController.FLY_KEYS[e.code]) {\n            if (down) this._keys.add(e.code);\n            e.preventDefault();",
        new: "        if (CameraController.FLY_KEYS[e.code]) {\n            if (down) this._keys.add(e.code);\n            void e;",
        why: 'браузер перехватывает сочетание Alt+D вместо движения камеры',
    },
    {
        check: 'cam-9',
        file: 'js/CameraControl.js',
        old: '        if (!down) this._keys.delete(e.code);',
        new: '        void down;',
        why: 'отпущенные клавиши остаются в наборе и камера продолжает лететь',
    },
    {
        check: 'cam-9',
        file: 'js/CameraControl.js',
        old: '            blur: () => this._keys.clear()',
        new: '            blur: () => {}',
        why: 'потеря фокуса оставляет движение зажатым',
    },
    {
        check: 'cam-9',
        file: 'js/CameraControl.js',
        old: '            visibility: () => { if (document.hidden) this._keys.clear(); }',
        new: '            visibility: () => {}',
        why: 'на скрытой вкладке движение не сбрасывается и продолжается при возврате',
    },
    {
        check: 'cam-9',
        file: 'js/CameraControl.js',
        old: "            if (typeof document !== 'undefined' && document.removeEventListener) document.removeEventListener('visibilitychange', b.visibility);",
        new: '            void b.visibility;',
        why: 'после detach остаётся слушатель скрытия вкладки',
    },
    {
        check: 'cam-10',
        file: 'js/CameraControl.js',
        old: '        this.altWASD = false;          // game opt-in: fly while Alt shows an overlay',
        new: '        this.altWASD = true;           // game opt-in: fly while Alt shows an overlay',
        why: 'в редакторе камера неожиданно перехватывает Alt+WASD',
    },
    {
        check: 'cam-10',
        file: 'js/CameraControl.js',
        old: 'this.altWASD && e.altKey && !e.metaKey && (!e.ctrlKey || altGraph)',
        new: 'this.altWASD && e.altKey && (!e.ctrlKey || altGraph)',
        why: 'камера отнимает сочетание Meta+Alt+W у системы',
    },
    {
        check: 'cam-10',
        file: 'js/CameraControl.js',
        old: 'this.altWASD && e.altKey && !e.metaKey && (!e.ctrlKey || altGraph)',
        new: 'this.altWASD && e.altKey && !e.metaKey',
        why: 'камера отнимает обычное сочетание Ctrl+Alt+W у системы',
    },
    {
        check: 'cam-10',
        file: 'js/CameraControl.js',
        old: '/^Key[WASD]$/.test(e.code)',
        new: '/^(?:Key[WASD]|ArrowLeft|ArrowRight)$/.test(e.code)',
        why: 'камера перехватывает Alt+стрелки — навигацию браузера',
    },
    {
        check: 'cam-10',
        file: 'js/CameraControl.js',
        old: "        if (t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable)) return;",
        new: '        void t;',
        why: 'камера перехватывает набор текста и горячие клавиши в поле ввода',
    },
    // --- панель приказа и правая кнопка --------------------------------
    {
        check: 'panel-4',
        file: 'js/fs/FSGame.js',
        old: '        // одного и того же только мешали читать панель.\n        ctx.tokens = [];',
        new: "        // одного и того же только мешали читать панель.\n        ctx.tokens = (faction ? faction.units : []).filter(d => d.type !== 'ship')\n            .map(d => ({ icon: 'mark.ground', label: d.name, count: supply[d.id] || 0 }));",
        why: 'полоса «Ваши жетоны» вернулась в панель производства',
    },
    {
        check: 'panel-5',
        file: 'js/fs/FSGame.js',
        // Тот же счёт есть и в обычном развёртывании: мутация адресуется
        // подсказкой производства, иначе якорь не один.
        // Якорь тянется до конца подсказки: тот же счёт есть и в обычном
        // развёртывании, и без хвоста строка встречается дважды.
        old: "label: def.name, count: n,\n                    hint: cost + ' материи · КЛ ' + Math.max(0, kl) + ' · бой ' + def.combat\n                        + (def.forge",
        new: "label: def.name,\n                    hint: cost + ' материи · КЛ ' + Math.max(0, kl) + ' · бой ' + def.combat\n                        + (def.forge",
        why: 'счёт отрядов снят с самих войск: теперь его нет нигде',
    },
    {
        check: 'right-1',
        file: 'js/fs/FSGame.js',
        old: '                right = { x: e.clientX, y: e.clientY, id: e.pointerId };',
        new: "                right = { x: e.clientX, y: e.clientY, id: e.pointerId };\n                this.onRightClick(e.clientX, e.clientY);",
        why: 'отмена снова срабатывает на нажатии ПКМ, до протяжки',
    },
    {
        check: 'right-1',
        file: 'js/fs/FSGame.js',
        old: '                if (travelled > 6) return;     // a drag — the camera, not a cancel',
        new: '                void travelled;                 // a drag — the camera, not a cancel',
        why: 'протяжка ПКМ снова считается щелчком и отменяет действие',
    },
    // --- правый низ: один размер ----------------------------------------
    {
        check: 'layout-1',
        file: 'js/fs/FSUI.css',
        old: '--fs-panel-w:min(356px,calc(100vw - 36px));--fs-panel-h:69vh;',
        new: '--fs-panel-w:min(534px,calc(100vw - 36px));--fs-panel-h:69vh;',
        why: 'ширина панели снова как у широкой доработки: 534px вместо 356px',
    },
    {
        check: 'layout-1',
        file: 'js/fs/FSUI.css',
        old: '.fs-main-panel{position:absolute;top:auto;right:0;bottom:0;height:var(--fs-panel-h);max-height:var(--fs-panel-h);width:var(--fs-panel-w);',
        new: '.fs-main-panel{position:absolute;top:auto;right:0;bottom:0;height:69vh;max-height:69vh;width:min(534px,calc(100vw - 36px));',
        why: 'панель снова задаёт себе размер сама, в обход переменных',
    },
    {
        check: 'layout-2',
        file: 'js/fs/FSUI.css',
        old: '.fs-shell.is-battle .fs-main-panel{width:var(--fs-panel-w);overflow-y:auto;',
        new: '.fs-shell.is-battle .fs-main-panel{width:min(330px,calc(100vw - 36px));overflow-y:auto;',
        why: 'бой снова сужает панель',
    },
    {
        check: 'layout-2',
        file: 'js/fs/FSUI.css',
        old: '@media(max-width:700px){.fs-shell:not(.is-mobile) .fs-left-rail{width:300px}',
        new: '@media(max-width:700px){.fs-shell.is-planning .fs-main-panel{width:min(420px,calc(100vw - 36px))}.fs-shell:not(.is-mobile) .fs-left-rail{width:300px}',
        why: 'этап планирования снова меняет ширину панели',
    },
    {
        check: 'layout-3',
        file: 'js/fs/FSUI.js',
        old: '        const battle = this.renderBattle(ctx.battle);\n        if (battle) root.append(battle);',
        new: '        const battle = this.renderBattle(ctx.battle);\n        if (battle) panel.append(battle);',
        why: 'счёт боя снова внутри правой панели',
    },
    {
        check: 'layout-3',
        file: 'js/fs/FSUI.css',
        old: '.fs-battle-panel{position:absolute;left:10px;bottom:10px;',
        new: '.fs-battle-panel{position:absolute;right:10px;top:10px;',
        why: 'счёт боя переместился в правый верхний угол',
    },
    {
        check: 'layout-3',
        file: 'js/fs/FSUI.js',
        old: '            row.append(deal);',
        new: '            void deal;',
        why: 'пропало сколько урона получит и нанесёт сторона',
    },
    {
        check: 'layout-3',
        file: 'js/fs/FSUI.js',
        old: "                if (kind !== 'morale') cells.push(part('token.' + kind, p.tokens, 'С жетонов'));",
        new: "                cells.push(part('token.' + kind, p.tokens, 'С жетонов'));",
        why: 'в строке морали снова появились несуществующие жетоны',
    },
    {
        check: 'layout-3',
        file: 'js/fs/FSUI.js',
        old: "                if (kind !== 'morale') cells.push(part('token.' + kind, p.tokens, 'С жетонов'));",
        new: "                if (false) cells.push(part('token.' + kind, p.tokens, 'С жетонов'));",
        why: 'жетоны атаки и защиты пропали вместе с жетонами морали',
    },
    {
        check: 'layout-4',
        file: 'js/fs/FSUI.js',
        old: '        if (!inBattle) {\n            const header = this.el(\'div\', \'fs-topbar\');',
        new: '        if (true) {\n            const header = this.el(\'div\', \'fs-topbar\');',
        why: 'плашка раунда снова показывается во время боя',
    },
    {
        check: 'layout-5',
        file: 'js/fs/FSUI.css',
        old: '.fs-shell.is-battle .fs-left-rail{display:flex;',
        new: '.fs-shell.is-battle .fs-left-rail{display:none;',
        why: 'участники снова скрыты во время боя',
    },
    {
        check: 'layout-5',
        file: 'js/fs/FSUI.css',
        old: '.fs-shell.is-mobile.is-battle .fs-left-rail{top:55px;right:0;',
        new: '.fs-shell.is-mobile.is-battle .fs-left-rail{top:auto;right:0;',
        why: 'участники на мобильном экране больше не справа сверху',
    },
    {
        check: 'layout-5',
        file: 'js/fs/FSUI.css',
        old: 'calc(100vw - min(330px,42vw) - 20px),calc(100vw - min(280px,50vw) - 20px)',
        new: 'calc(100vw - min(330px,42vw) - 20px)',
        why: 'в альбомной ориентации счёт снова перекрывает участников',
    },
    {
        check: 'layout-5',
        file: 'js/fs/FSUI.css',
        old: '.fs-shell.is-battle .fs-faction-drawer{z-index:11}',
        new: '.fs-shell.is-battle .fs-faction-drawer{z-index:7}',
        why: 'на узком экране угловые кнопки закрывают кнопку досье',
    },
    {
        check: 'layout-6',
        file: 'js/fs/FSUI.js',
        old: " + (hand.length > 5 ? ' has-extra' : ''));",
        new: ");",
        why: 'дополнительные карты эффекта накрывают соседние панели',
    },
    {
        check: 'layout-6',
        file: 'js/fs/FSUI.js',
        old: "        bar.style.setProperty('--fs-hand-count', String(hand.length));",
        new: "        bar.style.setProperty('--fs-hand-count', '5');",
        why: 'превью рассчитывается как для пяти карт при любом размере руки',
    },
    {
        check: 'layout-6',
        file: 'js/fs/FSUI.js',
        old: "            card.style.setProperty('--fs-card-index', String(i));",
        new: "            card.style.setProperty('--fs-card-index', '0');",
        why: 'крайняя карта теряет своё положение и превью срезается',
    },
    {
        check: 'layout-6',
        file: 'js/fs/FSUI.css',
        old: '--fs-preview-shift:clamp(calc(10px - var(--fs-card-x)),0px,',
        new: '--fs-preview-shift:max(calc(10px - var(--fs-card-x)),0px,',
        why: 'превью больше не ограничено краями экрана',
    },
    {
        check: 'layout-6',
        file: 'js/fs/FSUI.css',
        old: 'justify-content:center;gap:10px;width:max-content;max-width:calc(100vw - 20px);',
        new: 'justify-content:center;gap:10px;width:calc(100vw - 20px);max-width:calc(100vw - 20px);',
        why: 'подложка карт снова растянута на всю страницу',
    },
    {
        check: 'layout-6',
        file: 'js/fs/FSUI.css',
        old: 'min-height:238px;max-height:238px;',
        new: 'min-height:238px;',
        why: 'длинные карты руки накрывают таблицу боя',
    },
    {
        check: 'layout-6',
        file: 'js/fs/FSUI.css',
        old: '.fs-battle-card:hover:not(:disabled) .fs-battle-card-text{overflow-y:auto;',
        new: '.fs-battle-card:hover:not(:disabled) .fs-battle-card-text{overflow-y:hidden;',
        why: 'полный текст длинной карты недоступен в превью',
    },
    {
        check: 'layout-6',
        file: 'js/fs/FSUI.css',
        old: '.fs-battle-hand:has(.fs-battle-card:hover:not(:disabled)){z-index:10}',
        new: '.fs-battle-hand:has(.fs-battle-card:hover:not(:disabled)){z-index:5}',
        why: 'угловые кнопки перекрывают название увеличенной карты',
    },
    {
        check: 'layout-6',
        file: 'js/fs/FSUI.css',
        old: 'transform-origin:0 100%;transform:scale(var(--fs-hand-scale));margin-right:var(--fs-hand-margin)',
        new: 'transform-origin:0 100%;transform:scale(var(--fs-hand-scale));margin-right:0',
        why: 'ширина подложки считается по нескейленным картам',
    },
    {
        check: 'layout-6',
        file: 'js/fs/FSUI.css',
        old: '.fs-shell.is-battle:not(.is-mobile) .fs-battle-hand{left:calc((100% + var(--fs-score-w) + 10px - var(--fs-panel-w)) / 2);right:auto;',
        new: '.fs-shell.is-battle:not(.is-mobile) .fs-battle-hand{left:20px;right:calc(var(--fs-panel-w) + 20px);',
        why: 'рука снова растянута между двумя краями',
    },
    {
        check: 'layout-7',
        file: 'js/fs/FSUI.css',
        old: '.fs-shell.is-mobile.is-battle .fs-main-panel>.fs-actions{display:flex;flex:0 0 auto;overflow:visible}',
        new: '.fs-shell.is-mobile.is-battle .fs-main-panel>.fs-actions{display:grid;flex:1 1 auto;overflow:auto}',
        why: 'список целей сжимается до нескольких пикселей',
    },
    {
        check: 'layout-7',
        file: 'js/fs/FSUI.css',
        old: '.fs-shell.is-mobile.is-battle .fs-pick-grid{grid-template-columns:repeat(2,minmax(0,1fr))}',
        new: '.fs-shell.is-mobile.is-battle .fs-pick-grid{grid-template-columns:repeat(6,minmax(0,1fr))}',
        why: 'кнопки целей слишком узкие для нажатия',
    },
    // --- стол: четверть тайла ------------------------------------------------
    {
        check: 'table-1',
        file: 'js/fs/core/FSGeometry.js',
        old: '        return { cx: r.x + r.w / 2, cy: r.y + r.h / 2, size: r.w };',
        new: '        return { cx: r.x + r.w / 4, cy: r.y + r.h / 4, size: r.w / 2 };',
        why: 'четверть тайла сжата вдвое: миры съезжают к центру и наезжают друг на друга',
    },
    {
        check: 'table-2',
        file: 'js/fs/FSView.js',
        old: '        return { x: p.x + (q.cx - 0.5) * this.TILE, y: p.y + (q.cy - 0.5) * this.TILE };',
        new: '        return { x: p.x + (q.cx - 0.5) * this.TILE / 2, y: p.y + (q.cy - 0.5) * this.TILE / 2 };',
        why: 'раскладка берёт половину тайла: миры стоят вдвое ближе, чем четверть',
    },
    {
        check: 'table-3',
        file: 'js/fs/FSView.js',
        old: '    PLANET_D: 96,          // world px: the diameter of the round face of a world',
        new: '    PLANET_D: 260,         // world px: the diameter of the round face of a world',
        why: 'мир больше своего тайла и свисает на соседние',
    },
    // --- сдвиг шторма: призрак, его геометрия и клик -------------------------
    {
        check: 'storm-ghost-1',
        file: 'js/fs/FSGame.js',
        old: '                this.view.stormGhosts = FS_RULES.stormOptions(view, viewSeat)',
        new: '                this.view.stormGhosts = []',
        why: 'кликом выбрали шторм, но направления на доске не показаны',
    },
    {
        check: 'storm-ghost-1',
        file: 'js/fs/FSWarpStorms.js',
        old: '            : { x: ox + (this.col - 0.5) * T, y: oy + this.row * T, horizontal: false };',
        new: '            : { x: ox + this.col * T, y: oy + this.row * T, horizontal: false };',
        why: 'вертикальная полоса сдвинута с грани на середину тайла',
    },
    {
        check: 'storm-ghost-1',
        file: 'js/fs/FSView.js',
        old: '                width: horizontal ? this.TILE - 20 : 6,\n                depth: horizontal ? 6 : this.TILE - 20,\n                height: 5,',
        new: '                width: horizontal ? 6 : this.TILE - 20,\n                depth: horizontal ? this.TILE - 20 : 6,\n                height: 5,',
        why: 'призрачная полоса нарисована поперёк отмеченной грани',
    },
    {
        check: 'storm-ghost-1',
        file: 'js/fs/FSView.js',
        old: "            root.metadata = { fs: 'storm-ghost', storm: ghost.storm, dir: ghost.dir,",
        new: "            root.metadata = { fs: 'storm-ghost', storm: ghost.storm, dir: 'N',",
        why: 'у обеих нарисованных полос одно направление клика',
    },
    {
        check: 'storm-ghost-1',
        file: 'js/fs/FSGame.js',
        old: "            this.net.cmd({ type: 'moveStorm', storm: this.pending.storm, dir });",
        new: "            this.net.cmd({ type: 'moveStorm', storm: this.pending.storm, dir: 'N' });",
        why: 'клик по полосе отправляет другую стрелку вместо выбранной',
    },
    // --- лежащие модели отрядов ----------------------------------------------
    {
        check: 'unit-model-1',
        file: 'js/fs/FSView.js',
        old: '                const model = def && this.addFactionUnit(view, u, base, off, color, def.type, onWorld, palette);',
        new: '                const model = def && !u.routed && this.addFactionUnit(view, u, base, off, color, def.type, onWorld, palette);',
        why: 'деморализованные отряды снова обходят собственные модели и становятся одинаковыми',
    },
    {
        check: 'unit-model-1',
        file: 'js/fs/FSView.js',
        old: "                const unitMaterial = view.material(reinforcement ? 'unit-reinforcement' : 'unit' + u.seat, color, { emissive: true });",
        new: "                const unitMaterial = view.material(reinforcement ? 'unit-reinforcement' : 'unit' + u.seat, color, u.routed ? { alpha: 0.55 } : { emissive: true });",
        why: 'пока OBJ не загрузился, лежащая фигура отличается цветом от обычной',
    },
    {
        check: 'unit-model-1',
        file: 'js/fs/FSView.js',
        old: '                    mesh.position.set(base.x + off.x, base.y + (u.routed ? 12 : 9), base.z + off.y);',
        new: '                    mesh.position.set(base.x + off.x, base.y + 3, base.z + off.y);',
        why: 'запасная наземная фигура уходит под поверхность',
    },
    {
        check: 'unit-model-1',
        file: 'js/fs/FSView.js',
        old: '                    craft.position.set(base.x + off.x, base.y + (u.routed ? 15 : 4), base.z + off.y);',
        new: '                    craft.position.set(base.x + off.x, base.y + 8, base.z + off.y);',
        why: 'после поворота запасной корабль проваливается под поверхность',
    },
    {
        check: 'unit-model-1',
        file: 'js/fs/FSView.js',
        old: '        const model = this.factionModel(view, unit.faction, unitType, unit.unit, palette);',
        new: "        const model = this.factionModel(view, unit.faction, unitType, unit.routed ? '' : unit.unit, palette);",
        why: 'для деморализованного отряда выбирается общая модель фракции вместо модели его типа',
    },
    {
        check: 'unit-model-1',
        file: 'js/fs/FSView.js',
        old: '            holder.rotation.z = Math.PI / 2;',
        new: '            holder.rotation.z = 0;',
        why: 'деморализованная модель остаётся стоять',
    },
    {
        check: 'unit-model-1',
        file: 'js/fs/FSView.js',
        old: '            holder.position.x = pos.x + (-model.root.position.y + model.size.y / 2) * k;',
        new: '            holder.position.x = pos.x + model.root.position.x * k;',
        why: 'начало OBJ не повёрнуто: лежащая фигурка отъезжает от своего места',
    },
    {
        check: 'unit-model-1',
        file: 'js/fs/FSView.js',
        old: '            holder.position.y = pos.y + (model.root.position.x + model.size.x / 2) * k;',
        new: '            holder.position.y = pos.y + model.root.position.y * k;',
        why: 'не учтена ширина повёрнутой модели: она проваливается под поверхность',
    },
    {
        check: 'unit-model-1',
        file: 'js/fs/FSView.js',
        old: '        holder.scaling.scaleInPlace(k);',
        new: '        holder.scaling.scaleInPlace(routed ? 1 : k);',
        why: 'на планете лежащая модель оказывается больше обычной',
    },
    {
        check: 'unit-model-1',
        file: 'js/fs/FSView.js',
        old: 'partMats: parts.map(m => materials.indexOf(m.material)), size: size.scale(scale)',
        new: 'partMats: parts.map(m => materials.indexOf(m.material)), size: size',
        why: 'граница сохранена в исходном масштабе OBJ, а положение требует нормализованную',
    },
    {
        check: 'unit-model-1',
        file: 'js/fs/FSView.js',
        old: '            clone.material = model.materials[model.partMats[i]] || model.materials[0];',
        new: '            clone.material = unit.routed ? model.materials[0] : (model.materials[model.partMats[i]] || model.materials[0]);',
        why: 'лежащий отряд теряет вторичные цвета своей армии',
    },
    {
        check: 'unit-model-1',
        file: 'js/fs/FSView.js',
        old: "            clone.isPickable = true;\n            clone.metadata = { fs: 'unit', unit: unit.id, system: unit.system, pos: unit.area };",
        new: "            clone.isPickable = false;\n            clone.metadata = { fs: 'unit', unit: unit.id, system: unit.system, pos: unit.area };",
        why: 'нарисованную модель нельзя выбрать',
    },
    {
        check: 'unit-model-1',
        file: 'js/fs/FSView.js',
        old: '                    this.placeFactionModel(node, reinModel, { x: pt.x, y: groundY(pt.x, pt.z), z: pt.z }, k, isRouted);',
        new: '                    this.placeFactionModel(node, reinModel, { x: pt.x, y: groundY(pt.x, pt.z), z: pt.z }, k, false);',
        why: 'деморализованное подкрепление остаётся стоять',
    },
    {
        check: 'unit-model-1',
        file: 'js/fs/FSView.js',
        old: '                        node.position.y = groundY(pt.x, pt.z) + 5; // half the disc\'s diameter',
        new: '                        node.position.y = groundY(pt.x, pt.z) + 1.4; // half the disc\'s height',
        why: 'перевёрнутое запасное подкрепление проваливается под поверхность',
    },
    {
        check: 'unit-model-1',
        file: 'js/fs/FSView.js',
        old: "                    tokenDisc.material = view.material('rein-' + side.id + '-' + i, '#e8e2d2', { emissive: true });",
        new: "                    tokenDisc.material = view.material('rein-' + side.id + '-' + i, isRouted ? '#6b6257' : '#e8e2d2', { emissive: !isRouted });",
        why: 'лежачий запасной диск подкрепления теряет свой обычный цвет',
    },
    {
        check: 'unit-model-1',
        file: 'js/fs/FSView.js',
        old: "                    fmat.diffuseTexture = this.iconTexture(view, 'order.event', '#3a3428');",
        new: "                    fmat.diffuseTexture = this.iconTexture(view, 'order.event', isRouted ? '#8a8175' : '#3a3428');",
        why: 'значок запасного подкрепления меняет окраску при деморализации',
    },
    {
        check: 'unit-model-1',
        file: 'js/fs/FSView.js',
        old: '                    for (const part of [tokenDisc, face]) { part.isPickable = true; part.metadata = node.metadata; }',
        new: '                    tokenDisc.isPickable = true; tokenDisc.metadata = node.metadata;',
        why: 'лицевая сторона запасного диска перехватывает клик без метаданных подкрепления',
    },
    {
        check: 'unit-model-1',
        file: 'js/fs/FSView.js',
        old: '            view.modelLoads.delete(key);\n            if (view.onModelReady) view.onModelReady();',
        new: '            view.modelLoads.delete(key);',
        why: 'после загрузки OBJ поле не перерисовывается и остаются запасные фигурки',
    },
    // --- плашки боя ----------------------------------------------------------
    {
        check: 'combat-chip-1',
        file: 'js/fs/FSView.js',
        old: '            const hp = CombatDamage.of(c).health(u.seat, def.health || 1);',
        new: '            const hp = CombatDamage.of(c).health(u.seat, CombatSides.seatOf(c, CombatSides.sideOf(c, u.seat)), def.health || 1);',
        why: 'в базу здоровья попадает номер места: каждая плашка показывает одно сердце',
    },
    {
        check: 'combat-chip-2',
        file: 'js/World3D.js',
        old: '        const sx = p.x / k, sy = p.y * cssHeight / hh;',
        new: '        const sx = p.x, sy = p.y;',
        why: 'координаты рендер-буфера снова принимаются за CSS-пиксели',
    },
    {
        check: 'combat-chip-2',
        file: 'js/World3D.js',
        old: '        const sx = p.x / k, sy = p.y * cssHeight / hh;',
        new: '        const sx = p.x / k, sy = p.y / k;',
        why: 'высота холста считается по коэффициенту ширины и съезжает после нестандартного resize',
    },
    {
        check: 'combat-chip-2',
        file: 'js/fs/FSView.js',
        old: "                chip.style.left = (canvasRect.left - layerRect.left + p.x * scaleX) + 'px';\n                chip.style.top = (canvasRect.top - layerRect.top + p.y * scaleY + 4) + 'px';",
        new: "                chip.style.left = p.x + 'px';\n                chip.style.top = (p.y + 4) + 'px';",
        why: 'смещение и CSS-масштаб холста относительно слоя игнорируются',
    },
    {
        check: 'combat-chip-2',
        file: 'js/fs/FSView.js',
        old: '        const fallback = worldView.projectToScreen(item.x, item.z, item.y);',
        new: '        const fallback = worldView.projectToScreen(item.x, item.y, item.z);',
        why: 'высота фигурки и координата карты перепутаны при проекции',
    },
    {
        check: 'combat-chip-2',
        file: 'js/fs/FSView.js',
        old: "                chip.style.top = (canvasRect.top - layerRect.top + p.y * scaleY + 4) + 'px';",
        new: "                chip.style.top = (canvasRect.top - layerRect.top + p.y * scaleY - 4) + 'px';",
        why: 'плашка начинается не под нижней гранью модели, а выше неё',
    },
    {
        check: 'combat-chip-3',
        file: 'js/fs/FSView.js',
        old: "        if (view.scene.onBeforeCameraRenderObservable && view.scene.onBeforeCameraRenderObservable.add) {\n            view.scene.onBeforeCameraRenderObservable.add(camera => {\n                if (camera === app.location.view.camera) this.chipTick(view);\n            });\n        }",
        new: "        if (view.scene.onBeforeRenderObservable && view.scene.onBeforeRenderObservable.add) {\n            view.scene.onBeforeRenderObservable.add(() => {\n                this.chipTick(view);\n            });\n        }",
        why: 'плашка снова проецируется до обновления матриц камеры и отстаёт на кадр',
    },
    {
        check: 'combat-chip-4',
        file: 'js/fs/FSView.js',
        old: "                if (!p || p.behind || !Number.isFinite(p.x) || !Number.isFinite(p.y)) { chip.style.display = 'none'; continue; }",
        new: "                if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) { chip.style.display = 'none'; continue; }",
        why: 'плашка фигурки за камерой остаётся на экране',
    },
    {
        check: 'combat-chip-4',
        file: 'js/fs/FSUI.css',
        old: '.fs-unit-chips{position:absolute;inset:0;overflow:hidden;pointer-events:none;',
        new: '.fs-unit-chips{position:absolute;inset:0;overflow:visible;pointer-events:none;',
        why: 'слой больше не обрезает плашки у края',
    },
    {
        check: 'combat-chip-5',
        file: 'js/fs/FSUI.css',
        old: '.fs-unit-chip{position:absolute;transform:translate(-50%,0);',
        new: '.fs-unit-chip{position:absolute;transform:translate(-50%,-100%);',
        why: 'плашка снова поднимается на фигурку вместо положения под ней',
    },
    {
        check: 'combat-chip-6',
        file: 'js/fs/FSView.js',
        old: 'x: p.x, y: p.y + 1, z: p.z, root: roots.get(u.id),',
        new: 'x: p.x, y: p.y + 1, z: p.z, root: null,',
        why: 'плашка не связана с моделью бойца и следует за координатой на столе',
    },
    {
        check: 'combat-chip-6',
        file: 'js/fs/FSView.js',
        old: "x: slot.x, y: slot.y + 1, z: slot.z, root: roots.get('reinforce-' + slot.side + '-' + slot.index),",
        new: 'x: slot.x, y: slot.y + 1, z: slot.z, root: null,',
        why: 'плашка подкрепления не связана с его белой моделью',
    },
    {
        check: 'combat-chip-6',
        file: 'js/fs/FSView.js',
        old: '            if (Number.isFinite(bottom)) center.y = bottom;',
        new: '            void bottom;',
        why: 'плашка снова покрывает основание и нижнюю часть модели',
    },
    {
        check: 'combat-chip-6',
        file: 'js/fs/FSView.js',
        old: '            if (!center || center.behind) return center || fallback;',
        new: '            if (!center || center.behind) return fallback;',
        why: 'модель ушла за камеру, но плашка осталась на старой позиции на столе',
    },
    {
        check: 'combat-chip-6',
        file: 'js/fs/FSView.js',
        old: '            const center = worldView.projectToScreen((min.x + max.x) / 2, (min.z + max.z) / 2, min.y);',
        new: '            const center = worldView.projectToScreen(item.x, item.z, item.y);',
        why: 'поворот модели смещает её из-под плашки: центр берётся от старой позиции',
    },
    {
        check: 'combat-chip-6',
        file: 'js/fs/FSView.js',
        old: '            const bounds = root.getHierarchyBoundingVectors(true), min = bounds.min, max = bounds.max;',
        new: '            const bounds = root.getHierarchyBoundingVectors(false), min = bounds.min, max = bounds.max;',
        why: 'геометрия частей модели игнорируется, берётся пустой корень',
    },
    {
        check: 'combat-chip-6',
        file: 'js/fs/FSView.js',
        old: '            const bounds = root.getHierarchyBoundingVectors(true), min = bounds.min, max = bounds.max;',
        new: '            const bounds = root._chipBounds || (root._chipBounds = root.getHierarchyBoundingVectors(true)), min = bounds.min, max = bounds.max;',
        why: 'границы модели кэшируются навсегда, плашка не следует за её движением',
    },
    {
        check: 'combat-chip-7',
        file: 'js/fs/FSUI.css',
        old: 'z-index:4;visibility:hidden}\n.fs-shell.is-alt .fs-unit-chips{visibility:visible}',
        new: 'z-index:4;visibility:visible}\n.fs-shell.is-alt .fs-unit-chips{visibility:visible}',
        why: 'плашки показываются постоянно, без Alt',
    },
    {
        check: 'combat-chip-7',
        file: 'js/fs/FSUI.css',
        old: '.fs-shell.is-alt .fs-unit-chips{visibility:visible}',
        new: '.fs-shell.is-alt .fs-unit-chips{visibility:hidden}',
        why: 'плашки остаются невидимыми при зажатом Alt',
    },
    {
        check: 'combat-chip-7',
        file: 'js/fs/FSUI.js',
        old: "        if (root && root.classList) root.classList.toggle('is-alt', this.altZoom);",
        new: '        void root;',
        why: 'Alt не меняет видимость слоя плашек',
    },
    {
        check: 'combat-chip-7',
        file: 'js/fs/FSUI.js',
        old: "            if (isAlt(e)) { this.altKeys.delete(e.code || e.key); this.setAltZoom(this.altKeys.size > 0); }",
        new: '            void e;',
        why: 'отпускание Alt не скрывает плашки',
    },
    {
        check: 'combat-chip-7',
        file: 'js/fs/FSUI.js',
        old: "        if (bar && bar.classList) bar.classList.toggle('is-alt', this.altZoom);",
        new: '        void bar;',
        why: 'Alt больше не увеличивает боевую карту под мышью',
    },
    {
        check: 'combat-chip-8',
        file: 'js/fs/FSUI.js',
        old: "        const isAlt = e => e.key === 'Alt' || e.key === 'AltGraph' || e.code === 'AltLeft' || e.code === 'AltRight';",
        new: "        const isAlt = e => e.key === 'Alt';",
        why: 'правый Alt с именем AltGraph не показывает плашки',
    },
    {
        check: 'combat-chip-8',
        file: 'js/fs/FSUI.js',
        old: 'this.altKeys.delete(e.code || e.key); this.setAltZoom(this.altKeys.size > 0);',
        new: 'this.altKeys.delete(e.code || e.key); this.setAltZoom(false);',
        why: 'отпускание одного Alt скрывает плашки, даже если второй ещё зажат',
    },
    {
        check: 'combat-chip-9',
        file: 'js/fs/FSUI.js',
        old: "        const bar = this.el('section', 'fs-battle-hand' + (this.altZoom ? ' is-alt' : '') + (hand.length > 5 ? ' has-extra' : ''));",
        new: "        const bar = this.el('section', 'fs-battle-hand' + (hand.length > 5 ? ' has-extra' : ''));",
        why: 'перерисовка забывает зажатый Alt и отменяет увеличение карты',
    },
    {
        check: 'combat-chip-9',
        file: 'js/fs/FSUI.js',
        old: "        window.addEventListener('blur', () => {\n            clearAlt();",
        new: "        window.addEventListener('blur', () => {\n            void clearAlt;",
        why: 'при потере фокуса плашки остаются на экране',
    },
    {
        check: 'combat-chip-9',
        file: 'js/fs/FSUI.js',
        old: "        document.addEventListener('visibilitychange', () => { if (document.hidden) clearAlt(); });",
        new: "        document.addEventListener('visibilitychange', () => {});",
        why: 'на скрытой вкладке состояние Alt не сбрасывается',
    },
    // --- Командная игра 2×2 (docs/forbidden-stars/18-team-play.md): лобби и панель участников ---
    {
        check: 'team-lobby-1', file: 'js/fs/FSUI.js',
        old: "button.addEventListener('click', () => info.onTeams && info.onTeams(on));",
        new: "button.addEventListener('click', () => info.onTeams && info.onTeams(!on));",
        why: "кнопка «2×2» включает не тот режим",
    },
    {
        check: 'team-lobby-1', file: 'js/fs/FSUI.js',
        old: "button.addEventListener('click', () => info.onTeam && info.onTeam(team));",
        new: "button.addEventListener('click', () => info.onTeam && info.onTeam(0));",
        why: "кнопка «Б» выбирает команду А",
    },
    {
        check: 'team-lobby-1', file: 'js/fs/FSUI.js',
        old: "info.onBot(p.id, { team: Number(team.value) })",
        new: "info.onBot(p.id, { team: team.value })",
        why: "команда бота уходит серверу строкой вместо числа",
    },
    {
        check: 'team-lobby-1', file: 'js/fs/FSUI.js',
        old: "        if (info.isHost) {\n            [[false, '2–4', 'каждый за себя'], [true, '2×2', 'командами']]",
        new: "        if (true) {\n            [[false, '2–4', 'каждый за себя'], [true, '2×2', 'командами']]",
        why: "гость видит кнопки режима, который выбирает хозяин",
    },
    {
        check: 'team-lobby-1', file: 'js/fs/FSUI.js',
        old: "+ (me && me.team === team ? ' is-selected' : ''));",
        new: "+ '');",
        why: "выбранная команда игрока не подсвечена",
    },
    {
        check: 'team-lobby-1', file: 'js/fs/FSUI.js',
        old: "this.el('span', '', sizes[team] + ' из 2')",
        new: "this.el('span', '', '2 из 2')",
        why: "кнопка команды всегда пишет «2 из 2»: игрок не видит, что команда переполнена",
    },
    {
        check: 'team-lobby-1', file: 'js/fs/FSUI.js',
        old: "if (info.teams && (p.team === 0 || p.team === 1)) chip.append(this.teamTag(p.team));",
        new: "if (false) chip.append(this.teamTag(p.team));",
        why: "у мест лобби нет меток команд",
    },
    {
        check: 'team-hud-1', file: 'js/fs/FSUI.js',
        old: "if (Teams.of(state).active) playersCard.append(this.renderTeamScore(state));",
        new: "if (false) playersCard.append(this.renderTeamScore(state));",
        why: "в панели нет общего счёта жетонов команд",
    },
    {
        check: 'team-hud-1', file: 'js/fs/FSUI.js',
        old: "const total = FS_RULES.teamRank(state, seats).objectives;",
        new: "const total = state.players[seats[0]].objectives;",
        why: "счёт команды — жетоны одного игрока, а не двоих",
    },
    {
        check: 'team-hud-1', file: 'js/fs/FSUI.js',
        old: " + (mate ? ' is-mate' : ''));",
        new: " + '');",
        why: "союзник не подсвечен в панели",
    },
    {
        check: 'team-hud-1', file: 'js/fs/FSUI.js',
        old: "(Seat.of(state).isMe(p.seat) ? ' · вы' : mate ? ' · союзник' : '')",
        new: "(Seat.of(state).isMe(p.seat) ? ' · вы' : '')",
        why: "союзник в панели не назван",
    },
    {
        check: 'team-lobby-2', file: 'js/fs/FSGame.js',
        old: "this.lobby.teams = !!msg.teams;",
        new: "this.lobby.teams = false;",
        why: "клиент не знает, что комната играет командами",
    },
    {
        check: 'team-lobby-2', file: 'js/fs/FSGame.js',
        old: "teams: !!this.lobby.teams,\n            bots:",
        new: "bots:",
        why: "экран лобби не получает режим комнаты",
    },
    {
        check: 'team-lobby-2', file: 'js/fs/FSGame.js',
        old: "this.net.options({ teams: !!on });",
        new: "this.net.options({ teams: true });",
        why: "хозяин не может выключить командный режим",
    },
    {
        check: 'team-lobby-2', file: 'js/fs/FSGame.js',
        old: "this.net.team(team);",
        new: "this.net.team(1);",
        why: "любая кнопка команды выбирает Б",
    },
    {
        check: 'team-lobby-2', file: 'js/fs/FSNet.js',
        old: "return net.send({ t: 'team', team });",
        new: "return net.send({ t: 'team', team: String(team) });",
        why: "выбор команды уходит серверу строкой: сервер его откажет",
    },
    {
        check: 'team-lobby-2', file: 'js/fs/FSNet.js',
        old: "return net.send({ t: 'team', team });",
        new: "return net.send({ t: 'teams', team });",
        why: "сообщение выбора команды названо не так, как его ждёт сервер",
    },
];

const args = process.argv.slice(2);
const filter = args.find(a => !a.startsWith('--')) || '';
const LIST = args.includes('--list');
const paint = (code, text) => code + text + '\x1b[0m';

const rows = filter ? TABLE.filter(m => (m.check + ' ' + m.why).toLowerCase().includes(filter.toLowerCase())) : TABLE;
if (LIST) {
    for (const m of rows) console.log([m.check, m.file, m.why].join(' | '));
    process.exit(0);
}

/** Прогон одной проверки экрана: сколько строк FAIL и что именно упало. */
function run(check) {
    let out = '';
    try {
        out = execFileSync('node', ['tools/fs-screens.mjs', check], { cwd: ROOT, encoding: 'utf8', timeout: 600000 });
    } catch (e) {
        out = (e.stdout || '') + (e.stderr || '');
    }
    const plain = out.replace(/\x1b\[[0-9;]*m/g, '');
    const failed = plain.split('\n').filter(l => /^\s+FAIL/.test(l)).map(l => l.trim().replace(/^FAIL\s*/, ''));
    if (!failed.length && /0 проверок/.test(plain)) return { failed: ['ни одна проверка не выбрана фильтром'] };
    return { failed };
}

console.log('\x1b[1m  Мутации экранов: сломанный экран обязан покраснеть\x1b[0m');

const survivors = [];
let killed = 0;
for (const m of rows) {
    const file = path.join(ROOT, m.file);
    const original = fs.readFileSync(file, 'utf8');
    const at = original.split(m.old).length - 1;
    if (at !== 1) {
        console.log('  ' + paint('\x1b[31m', 'якорь') + '  ' + m.check + ' — строка встречается ' + at + ' раз(а), нужна ровно одна');
        survivors.push({ ...m, why2: 'якорь' });
        continue;
    }
    fs.writeFileSync(file, original.replace(m.old, m.new));
    let res;
    try {
        res = run(m.check);
    } finally {
        fs.writeFileSync(file, original);
    }
    if (res.failed.length) {
        killed++;
        console.log('  ' + paint('\x1b[32m', 'ловит') + '  ' + m.check + ' — ' + res.failed[0].slice(0, 100));
    } else {
        console.log('  ' + paint('\x1b[31m', 'выжила') + ' ' + m.check + ' — ' + m.why);
        survivors.push(m);
    }
}

// Чистый прогон обязан быть зелёным, иначе «поймано» ничего не значит.
let clean = { failed: [] };
try {
    const out = execFileSync('node', ['tools/fs-screens.mjs'], { cwd: ROOT, encoding: 'utf8', timeout: 600000 });
    if (!/0 провалов/.test(out.replace(/\x1b\[[0-9;]*m/g, ''))) clean = { failed: ['чистый прогон не сказал «0 провалов»'] };
} catch (e) {
    clean = { failed: ['чистый прогон красный'] };
}
console.log('  ' + (clean.failed.length ? paint('\x1b[31m', 'красно') : paint('\x1b[32m', 'зелено')) + ' экраны без мутаций');
if (clean.failed.length) survivors.push({ check: '—', why: clean.failed[0] });

console.log('\n  Мутаций: ' + rows.length + ', поймано: ' + killed + ', выжило: ' + survivors.length);
if (survivors.length) {
    for (const s of survivors) console.log('    — ' + s.check + ': ' + s.why);
    process.exit(1);
}
