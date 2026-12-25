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
//  The team screens (team-*, coal-*) are described in docs/forbidden-stars/18-team-play.md and
//  19-coalition.md: the lobby, the panels, the fighter pick, the matte pieces and the paints.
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
        check: 'combat-reroll-count', file: 'js/fs/FSEffects.js',
        old: "        const any = mode === null ? !!q.any : mode === 'atMost';",
        new: "        const any = mode === 'atMost' || q.any;",
        why: 'устаревший признак не разрешает пустой обязательный переброс',
    },
    {
        check: 'combat-reroll-count', file: 'js/fs/FSGame.js',
        old: '                        enabled: rule.any || k === rule.n,',
        new: '                        enabled: true,',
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
        old: '        this.currentLobby = null;\n        this.lobbyFactionId = null;',
        new: '        this.lobbyFactionId = null;',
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
        old: "                    kind: 'pick', icon: this.unitIcon(faction && faction.id, def), unit: this.unitRef(faction && faction.id, def), count,",
        new: "                    kind: 'pick', icon: this.unitIcon(faction && faction.id, def), unit: this.unitRef(faction && faction.id, def),",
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
        old: '            for (const mesh of planet.layers || [planet.mesh]) if (mesh) World3D.removeObject(locationView, mesh);',
        new: '            for (const mesh of planet.layers || [planet.mesh]) if (mesh) void mesh;',
        why: 'миры отменённого тайла остаются в сцене',
    },
    {
        check: 'setup-undo-1',
        file: 'js/fs/FSView.js',
        old: "            if (planet.root) planet.root.dispose(false, false);\n            view.planets.delete(key);",
        new: "            if (planet.root) planet.root.dispose(false, false);\n            void key;",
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
        old: '                const option = this.objectiveOption(view.setup.objectiveOptions, this.pending);\n                if (!option) {',
        new: '                const option = this.objectiveOption(view.setup.objectiveOptions, this.pending) || { faction: this.pending.faction, areas: [this.pending.pos] };\n                if (!option) {',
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
        old: "            if (this.mode !== 'idle') this.cancelChoice();",
        new: "            if (this.mode !== 'idle') { this.mode = 'idle'; this.pending = null; this.refresh(); }",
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
        old: '                        this.pending = { team: option.team, seat: option.seat, faction: option.faction, pos: null };\n                        FSView.clearGhost(this.view);',
        new: '                        this.pending = { team: option.team, seat: option.seat, faction: option.faction, pos: null };',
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
        old: 'transform-origin:0 100%;transform:scale(var(--fs-hand-scale));margin-right:calc((var(--fs-hand-scale) - 1) * 176px + var(--fs-hand-gap))',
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
        old: '            width: horizontal ? this.TILE - 20 : 6,\n            depth: horizontal ? 6 : this.TILE - 20,\n            height: 5,',
        new: '            width: horizontal ? 6 : this.TILE - 20,\n            depth: horizontal ? this.TILE - 20 : 6,\n            height: 5,',
        why: 'призрачная полоса нарисована поперёк отмеченной грани',
    },
    {
        check: 'storm-ghost-1',
        file: 'js/fs/FSView.js',
        old: "        root.metadata = { fs: 'storm-ghost', storm: ghost.storm, dir: ghost.dir,",
        new: "        root.metadata = { fs: 'storm-ghost', storm: ghost.storm, dir: 'N',",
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
        old: '            const holder = def && this.addFactionUnit(view, u, q.base, q.off, q.color, def.type, q.onWorld, q.palette);',
        new: '            const holder = def && !u.routed && this.addFactionUnit(view, u, q.base, q.off, q.color, def.type, q.onWorld, q.palette);',
        why: 'деморализованные отряды снова обходят собственные модели и становятся одинаковыми',
    },
    {
        check: 'unit-model-1',
        file: 'js/fs/FSView.js',
        old: "model ? look + '|M' + model.uid : look + '|W', rec => {",
        new: "look, rec => {",
        why: 'загрузившаяся модель отряда не встаёт на его пустое место: подпись фигуры не меняется с приходом OBJ',
    },
    {
        check: 'unit-model-1',
        file: 'js/fs/FSView.js',
        old: "model ? { sig: place, apply: rec => this.placeHolder(rec.holder, rec.model, spot, q.mScale, q.routed, yaw, area) } : undefined",
        new: "undefined",
        why: 'сохранившаяся модель отряда не двигается и не поворачивается вслед за состоянием',
    },
    {
        check: 'unit-model-1',
        file: 'js/fs/FSView.js',
        old: "            if (!model) return;\n            const holder = def && this.addFactionUnit(view, u, q.base, q.off, q.color, def.type, q.onWorld, q.palette);\n            if (!holder) return;",
        new: "            const holder = def && this.addFactionUnit(view, u, q.base, q.off, q.color, def.type, q.onWorld, q.palette);",
        why: 'отряд строится, не дожидаясь своей загруженной модели: пустое место ломает кадр',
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
        old: '                pos.x + (-model.root.position.y + model.size.y / 2) * k,',
        new: '                pos.x + model.root.position.x * k,',
        why: 'начало OBJ не повёрнуто: лежащая фигурка отъезжает от своего места',
    },
    {
        check: 'unit-model-1',
        file: 'js/fs/FSView.js',
        old: '                pos.y + (model.root.position.x + model.size.x / 2) * k,',
        new: '                pos.y + model.root.position.y * k,',
        why: 'не учтена ширина повёрнутой модели: она проваливается под поверхность',
    },
    {
        check: 'unit-model-1',
        file: 'js/fs/FSView.js',
        old: '            holder.scaling.scaleInPlace(k);\n            holder.rotation.z = Math.PI / 2;',
        new: '            holder.scaling.scaleInPlace(1);\n            holder.rotation.z = Math.PI / 2;',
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
        old: 'this.placeHolder(node, reinModel, spot, reinScale, isRouted, reinYaw);',
        new: 'this.placeHolder(node, reinModel, spot, reinScale, false, reinYaw);',
        why: 'деморализованное подкрепление остаётся стоять',
    },
    {
        check: 'unit-model-1',
        file: 'js/fs/FSView.js',
        old: "clone.isPickable = true;\n                        clone.metadata = node.metadata;",
        new: "clone.isPickable = false;\n                        clone.metadata = node.metadata;",
        why: 'модель подкрепления нельзя выбрать: её части неpickable'.replace('неpickable', 'не выбираются'),
    },
    {
        check: 'unit-model-1',
        file: 'js/fs/FSView.js',
        old: 'if (!reinModel) return;',
        new: '',
        why: 'подкрепление без загруженной модели строится на пустом месте и ломает бой',
    },
    {
        check: 'unit-model-1',
        file: 'js/fs/FSView.js',
        old: 'this.preloadArmyModels(view, state);',
        new: '',
        why: 'модели отрядов не запрашиваются сразу при отрисовке доски: модель подгружается только когда отряд встанет',
    },
    {
        check: "view-keep", file: "js/fs/FSView.js",
        old: "if (!structModel) return;",
        new: "if (false) return;",
        why: "строение без загруженной модели строится на пустом месте и ломает доску",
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
        old: '            const hp = c ? CombatDamage.of(c).health(u.seat, def.health || 1) : (def.health || 1);',
        new: '            const hp = c ? CombatDamage.of(c).health(u.seat, u.seat) : (def.health || 1);',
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
        old: "button.addEventListener('click', () => info.onParty && info.onParty(id));",
        new: "button.addEventListener('click', () => info.onParty && info.onParty('ffa'));",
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
        old: "        if (info.isHost) {\n            [\n                ['ffa', '2–4'",
        new: "        if (true) {\n            [\n                ['ffa', '2–4'",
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
        old: "if (info.teams && Number.isInteger(p.team) && p.team >= 0 && p.team < Teams.LETTERS.length) chip.append(this.teamTag(p.team));",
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
        old: "            teams: !!this.lobby.teams,\n",
        new: "            teams: false,\n",
        why: "экран лобби не получает режим комнаты",
    },
    {
        check: 'team-lobby-2', file: 'js/fs/FSGame.js',
        old: "this.net.options({ mode: party });",
        new: "this.net.options({ mode: 'teams' });",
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
    {
        check: "team-fight-1", file: "js/fs/FSGame.js",
        old: "label: 'Вести бой самому',\n            onClick: () => this.net.cmd({ type: 'combat', action: 'fighter', side: pick.side, seat: me }),",
        new: "label: 'Вести бой самому',\n            onClick: () => this.net.cmd({ type: 'combat', action: 'fighter', side: pick.side, seat: mates[0] }),",
        why: "кнопка «Вести бой самому» называет бойцом союзника",
    },
    {
        check: "team-fight-1", file: "js/fs/FSGame.js",
        old: "label: 'Пусть ведёт ' + nameOf(mate),\n                onClick: () => this.net.cmd({ type: 'combat', action: 'fighter', side: pick.side, seat: mate }),",
        new: "label: 'Пусть ведёт ' + nameOf(mate),\n                onClick: () => this.net.cmd({ type: 'combat', action: 'fighter', side: pick.side, seat: me }),",
        why: "кнопка «Пусть ведёт …» называет бойцом самого нажавшего",
    },
    {
        check: "team-fight-1", file: "js/fs/FSGame.js",
        old: "        if (!CombatSides.isFighter(c, me)) {\n            this.fillHand(s, side, false);",
        new: "        if (false) {\n            this.fillHand(s, side, false);",
        why: "союзнику бойца рука доступна: он видит кнопки карт",
    },
    {
        check: "team-fight-1", file: "js/fs/FSGame.js",
        old: "        if (!mine || !CombatSides.isFighter(c, me)) return false;",
        new: "        if (!mine) return false;",
        why: "canPlayCard разрешает карту любому из союзников стороны",
    },
    {
        check: "team-fight-1", file: "js/fs/FSGame.js",
        old: "(s.players[x] || {}).name || '?').join(' + ');",
        new: "(s.players[x] || {}).name || '?').join(' / ');",
        why: "сторона в счёте боя названа не двумя именами через «+»",
    },
    {
        check: "team-fight-1", file: "js/fs/FSGame.js",
        old: "        if (turn.step === 'pick-fighter') {\n            this.fillHand(s, side, false);",
        new: "        if (false) {\n            this.fillHand(s, side, false);",
        why: "на шаге выбора бойца панель не показывает выбор",
    },
    {
        check: "team-trim-1", file: "js/fs/FSGame.js",
        old: "        if (!unit || !teams.sameTeam(unit.seat, me)) {",
        new: "        if (!unit || unit.seat !== me) {",
        why: "клик по отряду союзника не отмечает его: убрать можно только свой",
    },
    {
        check: "team-trim-1", file: "js/fs/FSGame.js",
        old: "        const mine = entry ? s.units.filter(u => teams.sameTeam(u.seat, me) && u.system === entry.system && u.area === entry.pos) : [];",
        new: "        const mine = entry ? s.units.filter(u => u.seat === me && u.system === entry.system && u.area === entry.pos) : [];",
        why: "в панели только свои отряды: отряды союзника, делящего вместимость, не видны",
    },
    {
        check: "team-trim-1", file: "js/fs/FSGame.js",
        old: "(names.length ? names.join(' или ') : 'игрок')",
        new: "(names.length ? names[0] : 'игрок')",
        why: "ожидающему назван один из двоих, кто выбирает лишнее",
    },
    {
        check: "team-trim-1", file: "js/fs/FSGame.js",
        old: "        const crew = teams.active;",
        new: "        const crew = false;",
        why: "панель не говорит, что вместимость общая на команду",
    },
    {
        check: "team-trim-1", file: "js/fs/FSGame.js",
        old: "(u.seat === me ? '' : ' · ' + (s.players[u.seat] ? s.players[u.seat].name : 'союзник'))",
        new: "''",
        why: "отряды союзника в панели не названы по имени: их не отличить от своих",
    },
    {
        check: "drawer-deck-1", file: "js/fs/rules/CoreRules.js",
        old: "FS_CARDS.combatDeck(this.engine, state, i).whole().sort();",
        new: "(state.players[i].decks.combat || []).slice().sort();",
        why: "вид отдаёт лист фракции только колоду-стопку: в бою на экране не хватает руки",
    },
    {
        check: "drawer-deck-1", file: "js/fs/FSCards.js",
        old: "        names.push(...table.hand(side));\n",
        new: "        void table;\n",
        why: "рука не входит в колоду: лист фракции в бою показывает пять карт вместо десяти",
    },
    {
        check: "drawer-deck-1", file: "js/fs/FSUI.js",
        old: "        for (const n of names) counts.set(n, (counts.get(n) || 0) + 1);\n        const rows = [];",
        new: "        for (const n of names) counts.set(n, 1);\n        const rows = [];",
        why: "лист колоды считает каждую карту одной, а не парой",
    },
    {
        check: "dice-multi-all", file: "js/fs/FSEffects.js",
        old: "        return { n, any, multi: q.kind === 'dice' && (n > 1 || any || (mode === null && !!q.multi)) };",
        new: "        return { n, any, multi: q.kind === 'dice' && (any || (mode === null && !!q.multi)) };",
        why: "вопрос про два кубика уходит первым же кликом, как про один",
    },
    {
        check: "dice-multi-all", file: "js/fs/FSEffects.js",
        old: "        return { n, any, multi: q.kind === 'dice' && (n > 1 || any || (mode === null && !!q.multi)) };",
        new: "        return { n, any, multi: q.kind === 'dice' && (n > 1 || (mode === null && !!q.multi)) };",
        why: "вопрос «до одного» или «любое количество» уходит первым же кликом: остановиться на нуле нельзя",
    },
    {
        check: "dice-multi-all", file: "js/fs/FSGame.js",
        old: "        if (!rule.multi) {\n            this.net.cmd({ type: 'effect', answer: { dice: [index] } });",
        new: "        if (true) {\n            this.net.cmd({ type: 'effect', answer: { dice: [index] } });",
        why: "любой клик по кубику сразу отправляет ответ",
    },
    {
        check: "dice-multi-all", file: "js/fs/FSGame.js",
        old: "        else if (picks.length < rule.n) picks.push(index);\n        else this.status = 'Можно выбрать не больше ' + rule.n + '.';",
        new: "        else picks.push(index);",
        why: "можно отметить больше кубиков, чем просит вопрос",
    },
    {
        check: "dice-multi-all", file: "js/fs/FSGame.js",
        old: "                        enabled: rule.any || k === rule.n,",
        new: "                        enabled: true,",
        why: "подтверждение доступно, пока не отмечено нужное число кубиков",
    },
    {
        check: "dice-multi-all", file: "js/fs/FSGame.js",
        old: "                            this.chooseDie(pending, i);",
        new: "                            send({ dice: [i] });",
        why: "клик по кубику в списке панели отправляет ответ сразу",
    },
    {
        check: "dice-multi-all", file: "js/fs/FSGame.js",
        old: "                this.chooseDie(s.pending, index);\n                return;",
        new: "                this.net.cmd({ type: 'effect', answer: { dice: [index] } });\n                return;",
        why: "клик по кубику на поле отправляет ответ сразу",
    },
    {
        check: "dice-multi-all", file: "js/fs/FSGame.js",
        old: "                        label: rule.any && !k ? verbs[1] : verbs[0] + ' (' + k + '/' + rule.n + ')',",
        new: "                        label: verbs[0] + ' (' + k + '/' + rule.n + ')',",
        why: "кнопка отказа от кубиков подписана «Потратить (0/2)»",
    },
    {
        check: "dice-multi-all", file: "js/fs/FSGame.js",
        old: "                        selected: multi && this.effectPick.includes(i),",
        new: "                        selected: false,",
        why: "отмеченный кубик в списке не выглядит отмеченным",
    },
    {
        check: "dice-rings-1", file: "js/fs/FSGame.js",
        old: "color: ticked.includes(i) ? '#ffd36b' : '#7df0a1' });",
        new: "color: '#7df0a1' });",
        why: "отмеченные кубики на поле не отличаются от предложенных",
    },
    {
        check: "dice-rings-1", file: "js/fs/FSGame.js",
        old: "            for (const i of must === Seat.of(s).me ? (q.options || []) : []) {",
        new: "            for (const i of q.options || []) {",
        why: "кольца под кубиками видит и тот, кто не отвечает",
    },
    {
        check: "dice-rings-1", file: "js/fs/FSGame.js",
        old: "size: 22, color:",
        new: "size: 0, color:",
        why: "кольцо под кубиком без размера",
    },
    {
        check: "strike-diagonal-hint", file: "js/fs/FSGame.js",
        old: "        const far = FS_RULES.orbitalStrikeDiagonals(s, me);\n        if (!far.length) return '';",
        new: "        const far = [];\n        if (!far.length) return '';",
        why: "подсказка про диагональ никогда не появляется",
    },
    {
        check: "strike-diagonal-hint", file: "js/fs/FSGame.js",
        old: "            const diagonal = this.diagonalStrikeNote(s, me);\n            if (diagonal) ctx.note = diagonal;\n            const names = new Map();",
        new: "            const names = new Map();",
        why: "при движении кораблей про диагональ молчат",
    },
    {
        check: "strike-diagonal-hint", file: "js/fs/FSGame.js",
        old: "            ctx.status = 'Корабли в пустоте бьют по соседнему миру.';\n            const diagonal = this.diagonalStrikeNote(s, me);\n            if (diagonal) ctx.note = diagonal;",
        new: "            ctx.status = 'Корабли в пустоте бьют по соседнему миру.';",
        why: "в окне удара про диагональ молчат",
    },
    {
        check: "strike-diagonal-hint", file: "js/fs/FSGame.js",
        old: "        if (!far) return 'Удар идёт по вражескому миру в радиусе пустоты.';",
        new: "        if (true) return 'Удар идёт по вражескому миру в радиусе пустоты.';",
        why: "щелчок по диагональному миру получает общий отказ без причины",
    },
    {
        check: "strike-diagonal-hint", file: "js/fs/FSGame.js",
        old: "        return 'По диагонали бомбардировать нельзя: мир'",
        new: "        return 'По диагонали бомбардировать можно: мир'",
        why: "отказ по диагонали переврал правило: говорит «можно»",
    },
    {
        check: "strike-diagonal-hint", file: "js/fs/FSGame.js",
        old: "        return (far.length > 1 ? 'Миры ' : 'Мир ') + names.join(', ')",
        new: "        return (far.length > 1 ? 'Миры ' : 'Мир ') + '«' + sys.areas.length + '»'",
        why: "подсказка не называет мир, о котором говорит",
    },
    {
        check: "drawer-deck-1", file: "js/fs/FSUI.js",
        old: "        body.append(this.el('div', 'fs-drawer-eyebrow', 'Боевая колода'));",
        new: "        body.append(this.el('div', 'fs-drawer-eyebrow', 'Текущая боевая колода'));",
        why: "заголовок листа колоды снова говорит о «текущей» колоде — то есть о том, что в ней осталось",
    },
    {
        check: "dice-multi-all", file: "js/fs/rules/CombatRules.js",
        old: "        if (!prep && !draw) return false;\n        if (Question.of(state).waiting) {",
        new: "        return false;\n        if (Question.of(state).waiting) {",
        why: "улучшение приказа «Сервочерепа-стражи» не задаёт вопрос о кубиках: поток нескольких кубиков не проверен на нём",
    },
    {
        check: "replace-token-1", file: "js/fs/FSGame.js",
        old: "                    || s.structures.find(st => st.id === id) || this.questionToken(s, id) || this.questionFallen(s, id)).filter(Boolean);",
        new: "                    || s.structures.find(st => st.id === id) || this.questionFallen(s, id)).filter(Boolean);",
        why: "жетон подкрепления, предложенный к замене, не показан в списке вопроса",
    },
    {
        check: "replace-token-1", file: "js/fs/FSGame.js",
        old: "                if (anchor) rings.push({ x: anchor.x, y: anchor.y, z: anchor.z, color: '#7df0a1' });",
        new: "                if (false) rings.push({ x: anchor.x, y: anchor.y, z: anchor.z, color: '#7df0a1' });",
        why: "жетон подкрепления, предложенный к замене, не отмечен кольцом на доске",
    },
    {
        check: "replace-token-1", file: "js/fs/FSGame.js",
        old: "                if (!token || token.side !== meta.side || !BattleField.of(s.combat).is(meta.system, meta.pos)) {",
        new: "                if (!token) {",
        why: "клик по жетону чужой стороны принимается как ответ на вопрос о замене",
    },
    {
        check: "retreat-visual-1", file: "js/fs/FSGame.js",
        old: "                this.markRetreat(s, areas);\n",
        new: "",
        why: "на доске нет колец на областях отступления: выбирать приходится по списку",
    },
    {
        check: "retreat-visual-1", file: "js/fs/FSGame.js",
        old: "            out.push({ x: disc.x, y: disc.y + 2, z: disc.z });\n        }\n        return out;",
        new: "            out.push({ x: disc.x, y: disc.y + 2, z: disc.z + 20 });\n        }\n        return out;",
        why: "кольцо стоит не на той области, куда можно отступить",
    },
    {
        check: "retreat-visual-1", file: "js/fs/FSGame.js",
        old: "        if (s && s.combat && CombatTurn.of(s.combat).is('retreat')) return;\n",
        new: "        if (s) return;\n",
        why: "кольца отступления остаются на доске, когда шаг отступления закончился",
    },
    {
        check: "retreat-visual-1", file: "js/fs/FSGame.js",
        old: "        this.syncRetreatRings(s);\n",
        new: "",
        why: "refresh не гасит кольца отступления: они висят до конца боя",
    },
    {
        check: "retreat-visual-1", file: "js/fs/FSGame.js",
        old: "        return (sys ? sys.tile : area.system) + ' — ' + (found && found.world ? found.world.name : 'пустота');",
        new: "        return (sys ? sys.tile : area.system) + ' · ' + area.pos;",
        why: "в списке отступления снова коды секторов вместо названий миров",
    },
    {
        check: "retreat-visual-1", file: "js/fs/FSGame.js",
        old: "        return FS_RULES.areaState(s, me, area.system, area.pos) === 'friendly'",
        new: "        return FS_RULES.areaState(s, me, area.system, area.pos) !== 'friendly'",
        why: "подсказка называет свою область чужой (и наоборот)",
    },
    {
        check: "retreat-visual-1", file: "js/fs/FSGame.js",
        old: "        if (!this.view || !this.view.metrics) return;\n        FSView.highlight(this.view, this.areaRings(s, areas));\n        this.retreatMarked = true;",
        new: "        if (!this.view || !this.view.metrics) return;\n        FSView.highlight(this.view, this.areaRings(s, areas));",
        why: "кольца зажжены, но шаг не помнит об этом: гаснуть им нечему",
    },
    {
        check: "combat-simul-ui-1", file: "js/fs/FSGame.js",
        old: "        return CombatTurn.of(c).choosing && FS_RULES.cardOwed(s, mine);",
        new: "        return CombatTurn.of(c).choosing && CombatTurn.of(c).side === mine;",
        why: "рука защитника закрыта, пока шаг называет атакующего",
    },
    {
        check: "combat-simul-ui-1", file: "js/fs/FSGame.js",
        old: "        return CombatTurn.of(c).choosing && FS_RULES.cardOwed(s, mine);",
        new: "        return CombatTurn.of(c).choosing;",
        why: "после выбора рука остаётся доступной: можно выбрать вторую карту",
    },
    {
        check: "combat-simul-ui-1", file: "js/fs/FSGame.js",
        old: "                } else if (cards.laid(side)) {\n                    ctx.text = 'Ваша карта лежит на столе",
        new: "                } else if (false) {\n                    ctx.text = 'Ваша карта лежит на столе",
        why: "положивший карту не видит, что она лежит и что ждут соперника",
    },
    {
        check: "combat-simul-ui-1", file: "js/fs/FSGame.js",
        old: "                    ctx.text = cards.laid(other)\n",
        new: "                    ctx.text = !cards.laid(other)\n",
        why: "атакующий не узнаёт, что защитник уже выбрал карту",
    },
    {
        check: "combat-simul-ui-1", file: "js/fs/FSGame.js",
        old: "' выбирает одновременно с вами. Первой раскрывается карта атакующего.'",
        new: "' выбирает карту. Первой раскрывается карта атакующего.'",
        why: "на панели не сказано, что карты выбирают одновременно",
    },
    {
        check: "view-keep", file: "js/fs/FSView.js",
        old: "        if (rec && rec.sig === sig) {",
        new: "        if (rec && rec.sig === sig && false) {",
        why: "фигура с той же подписью пересобирается: неизменное строится заново на каждом состоянии",
    },
    {
        check: "view-keep", file: "js/fs/FSView.js",
        old: "            if (fine && rec.fine !== fine.sig) { rec.fine = fine.sig; fine.apply(rec); }",
        new: "            if (fine && rec.fine !== fine.sig) { rec.fine = fine.sig; }",
        why: "сохранённая модель не двигается вслед за отрядом: она стоит там, где стояла",
    },
    {
        check: "view-keep", file: "js/fs/FSView.js",
        old: "        for (const rec of [...view.pieces.values()]) if (!view.claimed.has(rec.key)) this.dropPiece(view, rec);",
        new: "        for (const rec of []) if (!view.claimed.has(rec.key)) this.dropPiece(view, rec);",
        why: "погибший отряд остаётся на столе: фигурки, которых нет в состоянии, не убираются",
    },
    {
        check: "view-keep", file: "js/fs/FSView.js",
        old: "        if (!area) return;\n        for (const m of [holder].concat(",
        new: "        return;\n        for (const m of [holder].concat(",
        why: "сохранённая модель после шага несёт данные для выбора прежней области",
    },
    {
        check: "view-keep", file: "js/fs/FSView.js",
        old: "model ? look + '|M' + model.uid : look + '|W', rec => {",
        new: "model ? look + '|M' + model.uid + '|' + place : look + '|W', rec => {",
        why: "модель отряда подписана местом: шаг одного отряда пересобирает его",
    },
    {
        check: "view-keep", file: "js/fs/FSView.js",
        old: "model ? look + '|M' + model.uid : look + '|W', rec => {",
        new: "look, rec => {",
        why: "загрузившаяся модель отряда не встаёт на пустое место: после прихода OBJ остаётся пусто",
    },
    {
        check: "view-keep", file: "js/fs/FSView.js",
        old: "JSON.stringify([turn.round, face, field.system, field.pos, rest.x, rest.y, rest.z]), () => {",
        new: "JSON.stringify([face, field.system, field.pos, rest.x, rest.y, rest.z]), () => {",
        why: "кубик с той же гранью в следующем раунде не летит заново",
    },
    {
        check: "view-keep", file: "js/fs/FSView.js",
        old: "JSON.stringify([turn.round, face, field.system, field.pos, rest.x, rest.y, rest.z]), () => {",
        new: "JSON.stringify([turn.round, face, field.system, field.pos]), () => {",
        why: "кубик остаётся на старом месте, когда ряд кубиков сдвинулся",
    },
    {
        check: "view-keep", file: "js/fs/FSView.js",
        old: "                return [tok.seat, tok.order, !!tok.faceUp, owner ? owner.faction : '', (owner && owner.color) || ''];",
        new: "                return [tok.seat, tok.order, false, owner ? owner.faction : '', (owner && owner.color) || ''];",
        why: "перевёрнутый жетон приказа не перерисовывается",
    },
    {
        check: "view-keep", file: "js/fs/FSView.js",
        old: "JSON.stringify([storm.id, pos, storm.moved === true, view.stormPending === storm.id, storm.system, storm.side]),",
        new: "JSON.stringify([storm.id, pos, false, view.stormPending === storm.id, storm.system, storm.side]),",
        why: "шторм, который уже ходил, не тускнеет",
    },
    {
        check: "view-keep", file: "js/fs/FSView.js",
        old: "JSON.stringify([storm.id, pos, storm.moved === true, view.stormPending === storm.id, storm.system, storm.side]),",
        new: "JSON.stringify([storm.id, pos, storm.moved === true, false, storm.system, storm.side]),",
        why: "выбранный шторм не загорается зелёным",
    },
    {
        check: "view-keep", file: "js/fs/FSView.js",
        old: "        view.metricsKey = [originX, originY, view.metrics.cx, view.metrics.cy, view.metrics.w, view.metrics.h].join(',');",
        new: "        view.metricsKey = '';",
        why: "после сдвига тайла строения, жетоны и цели остаются на старых местах стола",
    },
    {
        check: "view-keep", file: "js/fs/FSView.js",
        old: "structModel ? structModel.uid : 0",
        new: "0",
        why: "загруженная модель строения не встаёт на пустое место",
    },
    {
        check: "view-keep", file: "js/fs/FSView.js",
        old: "JSON.stringify([icon, pt.x, pt.z, groundY(pt.x, pt.z), field.system, field.pos]), () => {",
        new: "JSON.stringify([icon, field.system, field.pos]), () => {",
        why: "жетоны атаки и защиты не переезжают, когда ряд сдвинулся",
    },
    {
        check: "unit-model-1", file: "js/fs/FSView.js",
        old: "for (const type of Object.keys(this.STRUCTURE_MODELS)) this.structureModel(view, type);",
        new: "",
        why: "модели строений не запрашиваются сразу при отрисовке доски",
    },
    {
        check: "net-state-coalesce", file: "js/fs/FSNet.js",
        old: "                    waiting = msg;\n",
        new: "                    net.emit('state', msg);\n",
        why: "каждое состояние идёт в игру отдельно: очередь растёт быстрее, чем рисуется",
    },
    {
        check: "net-state-coalesce", file: "js/fs/FSNet.js",
        old: "                if (waiting) deliver();\n",
        new: "",
        why: "ошибка обгоняет состояние, пришедшее раньше неё",
    },
    {
        check: "net-state-coalesce", file: "js/fs/FSNet.js",
        old: "setTimeout(deliver, Math.max(0, lastAt + FSNet.STATE_GAP_MS - Date.now()));",
        new: "setTimeout(deliver, 0);",
        why: "состояния идут в игру без промежутка, лавина не гасится",
    },
    {
        check: "net-state-coalesce", file: "js/fs/FSNet.js",
        old: "                waiting = null;\n                net.emit('close', null);",
        new: "                net.emit('close', null);",
        why: "состояние оборванного соединения доходит до игры",
    },
    {
        check: "net-state-coalesce", file: "js/fs/FSNet.js",
        old: "            lastAt = Date.now();\n            net.emit('state', msg);",
        new: "            net.emit('state', msg);",
        why: "время последнего состояния не запоминается: промежуток всегда нулевой",
    },
    {
        check: "net-state-coalesce", file: "js/fs/FSNet.js",
        old: "                    if (typeof document !== 'undefined' && document.hidden) deliver();\n                    else if (!timerSet) {",
        new: "                    if (!timerSet) {",
        why: "скрытая вкладка ждёт растянутого таймера: состояние приходит с опозданием в секунды",
    },
    {
        check: "view-keep", file: "js/fs/FSView.js",
        old: "                            f.to = rest;\n",
        new: "",
        why: "кубик, у которого сдвинулся ряд, долетает до прежнего места и остаётся там",
    },
    {
        check: "view-keep", file: "js/fs/FSView.js",
        old: "                            f.node = node;\n",
        new: "",
        why: "полёт кубика ведёт уничтоженный узел, а новый кубик стоит без полёта",
    },
    {
        check: "view-keep", file: "js/fs/FSView.js",
        old: "const low = view.material('tok-under-' + faceName + '-' + faction + '-' + tok.order + '-face', color);",
        new: "const low = view.material('tok-under-' + faceName + '-' + faction + '-face', color);",
        why: "жетоны разных приказов одной фракции делят нижний материал и показывают знак последнего",
    },
    // --- знамёна фракций: цвет и рисунок на жетонах
    {
        check: "faction-flags-1", file: "js/fs/FSView.js",
        old: "        const color = teamOwned ? this.teamObjectiveColor(team) : (this.factionColor(o.faction) || ownerColor || '#e3b64f');",
        new: "        const color = teamOwned ? this.teamObjectiveColor(team) : (ownerColor || this.factionColor(o.faction) || '#e3b64f');",
        why: "жетон цели красится краской игрока, а не цветом фракции",
    },
    {
        check: "faction-flags-1", file: "js/fs/FSView.js",
        old: "        plinth.parent = root; plinth.position.y = 1.5; plinth.material = base;",
        new: "        plinth.parent = root; plinth.position.y = 1.5; plinth.material = gold;",
        why: "подставка жетона цели осталась бронзовой, а флаг — цветной",
    },
    {
        check: "faction-flags-1", file: "js/fs/FSView.js",
        old: "        const tex = this.factionFlagTexture(view, factionId);\n        if (mat.diffuseTexture !== tex) {",
        new: "        const tex = this.factionFlagTexture(view, factionId);\n        if (false && mat.diffuseTexture !== tex) {",
        why: "полотно жетона цели осталось без герба фракции",
    },
    {
        check: "faction-flags-1", file: "js/fs/FSView.js",
        old: "                : this.factionTexture(view, faction);",
        new: "                : this.factionTexture(view, 'орки');",
        why: "закрытый жетон приказа показывает чужой флаг",
    },
    // --- Коалиция: лобби, матовые фигуры, краска меток
    {
        check: "coal-matte-1", file: "js/fs/FSView.js",
        old: "material.specularColor = new BABYLON.Color3(.34, .31, .25);",
        new: "material.specularColor = new BABYLON.Color3(.34, .31, .25);\n        material.emissiveColor = new BABYLON.Color3(.34, .31, .25);",
        why: "модели отрядов командной партии светятся",
    },
    {
        check: "coal-matte-1", file: "js/fs/FSView.js",
        old: "        const tex = this.factionFlagTexture(view, factionId);\n        if (mat.diffuseTexture !== tex) {\n            mat.diffuseTexture = tex;\n            mat.opacityTexture = null;\n            mat.useAlphaFromDiffuseTexture = false;\n            mat.backFaceCulling = false;\n            mat.emissiveColor = BABYLON.Color3.Black();",
        new: "        const tex = this.factionFlagTexture(view, factionId);\n        if (mat.diffuseTexture !== tex) {\n            mat.diffuseTexture = tex;\n            mat.opacityTexture = null;\n            mat.useAlphaFromDiffuseTexture = false;\n            mat.backFaceCulling = false;\n            mat.emissiveColor = BABYLON.Color3.FromHexString(color).scale(.6);",
        why: "полотна флагов целей светятся цветом фракции",
    },
    {
        check: "coal-matte-1", file: "js/fs/FSView.js",
        old: "        const gem = view.material('objective-' + identity + '-' + color, color);",
        new: "        const gem = view.material('objective-' + identity + '-' + color, color, { emissive: true });",
        why: "камни жетонов целей светятся",
    },
    {
        check: "coal-matte-1", file: "js/fs/FSView.js",
        old: "        cloth.material = teamOwned\n            ? this.teamObjectiveFlagMaterial(view, team, color)\n            : this.factionFlagMaterial(view, o.faction, color);",
        new: "        cloth.material = teamOwned\n            ? this.teamObjectiveFlagMaterial(view, team, color)\n            : this.factionFlagMaterial(view, o.faction, color);\n        cloth.material.emissiveColor = BABYLON.Color3.FromHexString(color).scale(.6);",
        why: "флаги жетонов целей светятся",
    },
    {
        check: "coal-matte-1", file: "js/fs/FSView.js",
        old: "            body.material = view.material('tok-body-' + color, color);",
        new: "            body.material = view.material('tok-body-' + color, color, { emissive: true });",
        why: "жетоны приказов светятся",
    },
    {
        check: "coal-matte-1", file: "js/fs/FSView.js",
        old: "        view.matte = Teams.of(state).active;",
        new: "        view.matte = false;",
        why: "командная партия не помечена матовой: всё светится",
    },
    {
        check: "coal-matte-1", file: "js/fs/FSView.js",
        old: "        view.matte = Teams.of(state).active;",
        new: "        view.matte = true;",
        why: "обычная партия тоже матовая: фигуры перестали светиться",
    },
    {
        check: "team-paint-1", file: "js/fs/FSUI.css",
        old: ".fs-shell{--team-a:#d4a034;",
        new: ".fs-shell{--team-a:#e0a94f;",
        why: "метка команды А — прежний жёлтый, а не оттенок краски партии",
    },
    {
        check: "team-paint-1", file: "js/fs/FSUI.css",
        old: ".fs-team-tag.is-team-b{color:var(--team-b);background:#6ba5d61c}",
        new: ".fs-team-tag.is-team-b{color:var(--team-b);background:#5aa6d81c}",
        why: "фон метки команды Б — другого цвета, чем сама метка",
    },
    {
        check: "coal-lobby-3", file: "js/fs/FSUI.js",
        old: "        const primaries = FS_CATALOG.autoPrimaries(lobbyPlayers, info.teams ? lobbyTeams : undefined);",
        new: "        const primaries = FS_CATALOG.autoPrimaries(lobbyPlayers, undefined);",
        why: "лобби красит места по фракциям, а партия — по командам: игрок видит одно, а получает другое",
    },
    {
        check: "coal-lobby-3", file: "js/fs/core/FSCatalog.js",
        old: "            if (chosen) { out.set(p.seat, chosen); continue; }\n            const paints",
        new: "            if (false) { out.set(p.seat, chosen); continue; }\n            const paints",
        why: "краска, выбранная игроком, перекрыта краской команды",
    },
    {
        check: "coal-lobby-3", file: "js/fs/core/FSCatalog.js",
        old: "            const paints = Array.isArray(teams) && Number.isInteger(teams[p.seat]) ? FS_RULES_CONFIG.TEAM_PAINTS[teams[p.seat]] : null;",
        new: "            const paints = null;",
        why: "краска команд пропала: все по цветам фракций",
    },
    {
        check: "coal-lobby-3", file: "js/fs/rules/SetupRules.js",
        old: "        const teamPaint = Teams.valid(opts.teams, count, !!opts.coalition) ? opts.teams : undefined;",
        new: "        const teamPaint = undefined;",
        why: "партия красит по фракциям, а лобби показало оттенки команд",
    },
    {
        check: "coal-lobby-1", file: "js/fs/FSUI.js",
        old: "        return (info.party || (info.teams ? 'teams' : 'ffa')) === 'coalition' ? FS_RULES_CONFIG.COALITION_TEAMS_MAX : 2;",
        new: "        return 2;",
        why: "в «Коалиции» только две команды: В и Г недоступны",
    },
    {
        check: "coal-lobby-1", file: "js/fs/FSUI.js",
        old: "        if (party === 'coalition') wrap.append(this.renderLobbyMap(info));",
        new: "        if (false) wrap.append(this.renderLobbyMap(info));",
        why: "в лобби «Коалиции» нет выбора карты",
    },
    {
        check: "coal-lobby-1", file: "js/fs/FSUI.js",
        old: "        const current = info.map === 2 ? 2 : 1;",
        new: "        const current = 1;",
        why: "подсвечена всегда первая карта",
    },
    {
        check: "coal-lobby-1", file: "js/fs/FSUI.js",
        old: "button.addEventListener('click', () => info.onMap && info.onMap(id));",
        new: "button.addEventListener('click', () => info.onMap && info.onMap(2));",
        why: "любая кнопка карты выбирает вторую",
    },
    {
        check: "coal-lobby-1", file: "js/fs/FSUI.js",
        old: "        if (info.isHost && info.mode === 'game' && lobbyPlayers.length < (info.maxSeats || 4)) {",
        new: "        if (info.isHost && info.mode === 'game' && lobbyPlayers.length < 4) {",
        why: "«Добавить бота» исчезает на пятом месте: в «Коалиции» мест восемь",
    },
    {
        check: "coal-lobby-2", file: "js/fs/FSGame.js",
        old: "            this.lobby.party = msg.party === 'coalition' || msg.party === 'teams' ? msg.party : msg.teams ? 'teams' : 'ffa';",
        new: "            this.lobby.party = msg.teams ? 'teams' : 'ffa';",
        why: "клиент не узнаёт «Коалицию» в списке комнаты: показывает «2×2»",
    },
    {
        check: "coal-lobby-2", file: "js/fs/FSGame.js",
        old: "            this.lobby.map = msg.map === 2 ? 2 : 1;",
        new: "            this.lobby.map = 1;",
        why: "клиент не видит выбранную карту комнаты",
    },
    {
        check: "coal-lobby-2", file: "js/fs/FSGame.js",
        old: "            map: this.lobby.map === 2 ? 2 : 1,",
        new: "            map: 1,",
        why: "экран лобби не получает карту комнаты",
    },
    {
        check: "coal-lobby-2", file: "js/fs/FSGame.js",
        old: "                this.net.options({ map });",
        new: "                this.net.options({ map: 1 });",
        why: "любая кнопка карты шлёт серверу первую",
    },
    {
        check: "coal-lobby-2", file: "js/fs/FSGame.js",
        old: "                this.net.options({ mode: party });",
        new: "                this.net.options({ mode: 'coalition' });",
        why: "любая кнопка режима шлёт серверу «Коалицию»",
    },
    {
        check: "coal-lobby-2", file: "js/fs/FSGame.js",
        old: "            this.lobby.maxSeats = Number(msg.maxSeats) || 4;",
        new: "            this.lobby.maxSeats = 4;",
        why: "клиент не знает число мест комнаты: в «Коалиции» бота дальше четвёртого места не добавить",
    },
    {
        check: "coal-lobby-2", file: "js/fs/FSGame.js",
        old: "            maxSeats: this.lobby.maxSeats || 4,",
        new: "            maxSeats: 4,",
        why: "экран лобби не получает число мест комнаты",
    },
    {
        check: "coal-hud-1", file: "js/fs/FSUI.js",
        old: "        const needed = teams.objectivesNeeded();\n        teams.sides().forEach(seats => {",
        new: "        const needed = 3;\n        teams.sides().forEach(seats => {",
        why: "в счёте всегда «из трёх»: при четырёх командах нужно четыре жетона",
    },
    {
        check: "coal-hud-1", file: "js/fs/FSUI.js",
        old: "        teams.sides().forEach(seats => {\n            const team = teams.teamOf(seats[0]);\n            const total",
        new: "        teams.sides().slice(0, 2).forEach(seats => {\n            const team = teams.teamOf(seats[0]);\n            const total",
        why: "в счёте только две команды: третья и четвёртая не показаны",
    },
    {
        check: "coal-hud-1", file: "js/fs/FSUI.js",
        old: "        return 'is-team-' + (Teams.LETTERS_LATIN[team] || 'a');",
        new: "        return 'is-team-' + (Teams.LETTERS_LATIN[team % 2] || 'a');",
        why: "у команд В и Г цвета команд А и Б",
    },
    {
        check: "team-strike-1", file: "js/fs/FSGame.js",
        old: "        const mine = s.units.filter(u => teams.sameTeam(u.seat, me) && st.aimedAt(u.system, u.area));",
        new: "        const mine = s.units.filter(u => u.seat === me && st.aimedAt(u.system, u.area));",
        why: "панель удара не показывает отряды союзника по стороне",
    },
    {
        check: "team-strike-1", file: "js/fs/FSGame.js",
        old: "        const bastions = s.structures.filter(x => teams.structureOnSide(me, x) && x.type === 'bastion' && st.aimedAt(x.system, x.area));",
        new: "        const bastions = s.structures.filter(x => x.seat === me && x.type === 'bastion' && st.aimedAt(x.system, x.area));",
        why: "панель удара не показывает бастион союзника",
    },
    {
        check: "team-strike-1", file: "js/fs/FSGame.js",
        old: "        if (!victim || !Teams.of(s).sameTeam(victim.seat, me) || !st.aimedAt(victim.system, victim.area)) {",
        new: "        if (!victim || victim.seat !== me || !st.aimedAt(victim.system, victim.area)) {",
        why: "клик по отряду союзника отвергается как чужой",
    },
    {
        check: "team-strike-1", file: "js/fs/FSGame.js",
        old: "        if (!victim || !Teams.of(s).sameTeam(victim.seat, me) || !st.aimedAt(victim.system, victim.area)) {",
        new: "        if (!victim || !st.aimedAt(victim.system, victim.area)) {",
        why: "под удар можно отдать отряд противника",
    },
    {
        check: "coal-deploy-1", file: "js/fs/FSGame.js",
        old: "            if (FS_RULES.canShareCity(s, 'city').ok) kinds.push({ type: 'city', shared: true });",
        new: "            kinds.push({ type: 'city', shared: true });",
        why: "общий город предлагают и в «2×2»",
    },
    {
        check: "coal-deploy-1", file: "js/fs/FSGame.js",
        old: "            if (FS_RULES.canShareCity(s, 'city').ok) kinds.push({ type: 'city', shared: true });",
        new: "            if (false) kinds.push({ type: 'city', shared: true });",
        why: "в «Коалиции» нет кнопки общего города",
    },
    {
        check: "coal-deploy-1", file: "js/fs/FSGame.js",
        old: "                const price = FS_RULES.structureCost(s, me, type, { cache: opts.cache, shared, free });",
        new: "                const price = FS_RULES.structureCost(s, me, type, { cache: opts.cache, shared: false, free });",
        why: "на кнопке общего города цена обычного города: 3 вместо 6",
    },
    {
        check: "coal-deploy-1", file: "js/fs/FSGame.js",
        old: "                const blocked = !can.ok || FS_RULES.structureBought(order) || (p.materiel - spent < price && !(free && !price));",
        new: "                const blocked = !can.ok || (p.materiel - spent < price && !(free && !price));",
        why: "кнопки построек открыты после того, как постройку команды уже купили",
    },
    {
        check: "coal-deploy-1", file: "js/fs/FSGame.js",
        old: "                const blocked = !can.ok || FS_RULES.structureBought(order) || (p.materiel - spent < price && !(free && !price));",
        new: "                const blocked = !can.ok || FS_RULES.structureBought(order) || false;",
        why: "кнопка общего города открыта, когда на неё не хватает материи",
    },
    {
        check: "coal-deploy-1", file: "js/fs/FSGame.js",
        old: "                        this.pending = { structure: type, shared, cache: opts.cache };",
        new: "                        this.pending = { structure: type, shared: false, cache: opts.cache };",
        why: "выбор общего города не запоминается: мир покупается личным городом",
    },
    {
        check: "coal-deploy-1", file: "js/fs/FSGame.js",
        old: "cache: !!this.pending.cache, shared: !!this.pending.shared });",
        new: "cache: !!this.pending.cache, shared: false });",
        why: "клик по миру не передаёт общий город: команда уходит без признака",
    },
    {
        check: "coal-deploy-1", file: "js/fs/FSGame.js",
        old: "cache: !!this.pending.cache, shared: !!this.pending.shared });",
        new: "cache: !!this.pending.cache, shared: true });",
        why: "каждый город уходит общим, даже выбранный личным",
    },
    {
        check: "coal-deploy-1", file: "js/fs/FSGame.js",
        old: "                    selected: this.mode === 'placeStructure' && this.pending && this.pending.structure === type && !!this.pending.shared === shared,",
        new: "                    selected: this.mode === 'placeStructure' && this.pending && this.pending.structure === type,",
        why: "подсвечены обе кнопки города: выбранную не отличить",
    },
    {
        check: "coal-deploy-1", file: "js/fs/FSGame.js",
        old: "        const coalition = Teams.of(s).coalition;\n        ctx.text = step === 'units'",
        new: "        const coalition = false;\n        ctx.text = step === 'units'",
        why: "панель «Коалиции» не говорит, что постройка одна на всю команду",
    },
    // --- Космос игры и сцена планет лобби --------------------------------------
    {
        check: 'space-ground-1', file: 'js/fs/FSView.js',
        old: "                tex.wrapU = BABYLON.Texture.CLAMP_ADDRESSMODE;",
        new: "                tex.wrapU = BABYLON.Texture.WRAP_ADDRESSMODE;",
        why: "небо продолжается за краем мира и снова читается как повторяющийся узор",
    },
    {
        check: 'space-ground-1', file: 'js/fs/FSView.js',
        old: "        const SIZE = 2048;",
        new: "        const SIZE = 512;",
        why: "небо снова маленькая плитка на весь стол: туманности и звёзды повторяются под доской",
    },
    {
        check: 'planet-stage-1', file: 'js/fs/FSView.js',
        old: "        const step = this.PLANET_D + 46;",
        new: "        const step = this.PLANET_D * 0.5;",
        why: "планеты сцены налезают друг на друга и не дают рассмотреть каждую",
    },
    {
        check: 'planet-stage-1', file: 'js/fs/FSView.js',
        old: "            if (!key.startsWith('stage:')) continue;",
        new: "            if (true) continue;",
        why: "очистка сцены планет оставляет фигуры на столе за окном лобби",
    },
    {
        check: 'lobby-faction-drawer-1', file: 'js/fs/FSUI.js',
        old: "[['faction', 'Фракция'], ['startdeck', 'Стартовая колода'], ['events', 'События']]",
        new: "[['faction', 'Фракция'], ['startdeck', 'Стартовая колода'], ['events', 'Колода событий']]",
        why: "вкладка событий в лобби снова названа «Колода событий» вместо короткого «События»",
    },
    {
        check: 'planet-view-ui-1', file: 'js/fs/FSUI.js',
        old: "(info.mode === 'models' || info.mode === 'planets' ? ' is-stage-mode' : '')",
        new: "(info.mode === 'models' ? ' is-stage-mode' : '')",
        why: "карточка планет снова накрывает сцену целиком: планеты не видно",
    },
    {
        check: 'planet-view-ui-1', file: 'js/fs/FSGame.js',
        old: "FSView.buildPlanetStage(this.app, this.view);",
        new: "FSView.buildModelStage(this.app, this.view, this.tuneFaction());",
        why: "режим «Все планеты» строит сцену моделей вместо планет",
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
