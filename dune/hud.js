/* hud.js — the screen interface of the 3D Dune table, modeled on the EU client:
   a top bar with the active house, its resources and the phase track; a left
   column with the seats and the current action prompt; a right column with the
   turn inspector and the chronicle; a bottom action bar; the setup lobby, help
   and toast. All visuals live in dune/table.css, all game facts in game.js. */

const DuneHud = {
  root: null,
  labels: null,
  _els: {},

  init() {
    if (this.root) return;
    const hud = document.createElement('div');
    hud.id = 'dune-hud';
    hud.innerHTML = `
      <div id="dune-labels"></div>

      <div id="dune-top">
        <div id="dune-realm" class="panel">
          <div class="swatch" data-swatch></div>
          <div>
            <div class="rname" data-realm>Стол Арракиса</div>
            <div class="ryear"><span data-epithet>Военный совет не собран</span> · раунд <b id="roundValue">01 / 10</b> · фаза <span id="phaseIndex">01 / 09</span></div>
          </div>
        </div>
        <div id="dune-stats" class="panel">
          <div class="stat"><div class="v" id="spiceValue">—</div><div class="l">Пряность</div></div>
          <div class="stat"><div class="v" id="troopValue">—</div><div class="l">Войска</div></div>
          <div class="stat"><div class="v" id="reserveValue">—</div><div class="l">Резерв</div></div>
          <div class="stat"><div class="v" id="tankValue">—</div><div class="l">Баки</div></div>
          <div class="stat"><div class="v" id="bankValue">564</div><div class="l">Банк</div></div>
        </div>
        <div id="dune-phases" class="panel"><nav class="phase-track" id="phaseTrack" aria-label="Фазы раунда"></nav></div>
        <div id="dune-tools" class="panel">
          <button id="centerMap" class="btn-quiet" title="Вернуть камеру на Арракис" aria-label="Центр карты">Центр</button>
          <button id="helpOpen" class="btn-quiet" title="Подсказка и клавиши" aria-label="Помощь">?</button>
          <button id="saveGame" class="btn-quiet" title="Сохранить партию в файл" aria-label="Сохранить">Файл</button>
        </div>
      </div>

      <div id="dune-left">
        <section id="dune-seats" class="panel">
          <h3>Фракции</h3>
          <div id="seatList"></div>
          <small id="activeSeatNote"></small>
        </section>
        <section id="dune-prompt" class="panel">
          <div id="phaseActionPanel"></div>
        </section>
      </div>

      <div id="dune-right">
        <section id="dune-info" class="panel">
          <div class="turn-head"><h3 id="phaseTitle">Подготовка</h3></div>
          <p class="turn-desc" id="phaseDescription"></p>
          <div class="info-head"><b id="territoryName">Ничего не выбрано</b><small id="territoryMeta">Укажите область на карте</small></div>
          <div id="territoryInfo"></div>
          <div class="tags" id="territoryTags"></div>
          <p class="act-hint" id="selectionNote"></p>
          <div class="sect-title">Родные миры</div>
          <div id="homeworldList" class="hw-list"></div>
        </section>
        <section id="dune-log" class="panel">
          <div class="log-head">
            <div class="tabs">
              <button class="tab active" data-dock="log">Хроника <span id="logCount">0</span></button>
              <button class="tab" data-dock="reference">Памятка</button>
            </div>
          </div>
          <div id="dockContent"></div>
        </section>
      </div>

      <div id="dune-actions" class="panel">
        <button id="handoff">Передать ход</button>
        <button id="advancePhase" class="primary"><span>Завершить фазу</span></button>
        <button id="newGame" class="btn-quiet">Новая партия</button>
      </div>

      <div id="dune-legend" class="panel">
        <b>ЛКМ</b> — поворот · <b>ПКМ</b> — панорама · <b>колесо</b> — зум<br>
        <b>Клик по территории</b> — выбрать · <b>Enter</b> — фаза · <b>Tab</b> — ход
      </div>

      <div id="toast" class="panel" role="status" aria-live="polite"></div>

      <div id="lobbyOverlay" class="panel hidden" role="dialog" aria-modal="true" aria-label="Настройка стола">
        <div class="lobby-head">
          <h2>Стол Арракиса</h2>
          <span class="lobby-hint">Соберите военный совет: порядок выбора задаёт места вокруг карты и очередь бури.</span>
        </div>
        <div class="lobby-row">
          <label>Игроков</label>
          <button id="countMinus" class="btn-quiet" aria-label="Меньше игроков">−</button>
          <b id="playerCount">4</b>
          <button id="countPlus" class="btn-quiet" aria-label="Больше игроков">+</button>
          <span class="lobby-hint">2–6 мест</span>
        </div>
        <div class="faction-grid" id="factionGrid"></div>
        <div class="lobby-row">
          <label for="roundLimit">Длительность</label>
          <select id="roundLimit" aria-label="Количество раундов">
            <option value="10">10 раундов · стандартная</option>
            <option value="9">9 раундов</option>
            <option value="8">8 раундов</option>
            <option value="7">7 раундов</option>
            <option value="6">6 раундов</option>
            <option value="5">5 раундов</option>
            <option value="4">4 раунда</option>
            <option value="3">3 раунда</option>
            <option value="2">2 раунда</option>
            <option value="1">1 раунд</option>
          </select>
        </div>
        <div class="sect-title">Модули правил</div>
        <div class="lobby-rules">
          <label class="act-check"><input id="advancedRulesToggle" type="checkbox"> Расширенный сбор: занятые Арракин и Кархаг дают по 2 пряности, Ситч Туэка — 1 из банка</label>
          <label class="act-check"><input id="advancedSpiceBlowsToggle" type="checkbox"> Продвинутая вспышка: два розыгрыша карт пряности за ход с отдельными стопками сброса</label>
          <label class="act-check"><input id="stormDeckToggle" type="checkbox"> Колода бури: ход бури по картам вместо двух кубиков</label>
          <label class="act-check"><input id="homeworldsToggle" type="checkbox" checked> Родные миры: карты родных миров, поля на карте, пороги, оккупанты и второй мир Императора</label>
          <label class="act-check"><input id="discoveryToggle" type="checkbox" checked> Жетоны открытий: шесть карт-открытий в колоде пряности</label>
          <label class="act-check"><input id="leaderSkillsToggle" type="checkbox"> Карты навыков лидеров: у каждого лидера свой навык и бонус к диску</label>
          <label class="act-check"><input id="treacheryExpansionToggle" type="checkbox"> Расширение предательства: карты Базилии, Артиллерийского удара, Наёмников и Амаля</label>
        </div>
        <div class="lobby-foot">Стол рассчитывает ресурсы, события карты, сбор пряности и победу по игровому состоянию. Решения остаются за игроками; партия сохраняется на этом устройстве.</div>
        <div class="lobby-buttons">
          <button id="resumeGame" class="btn hidden">Продолжить</button>
          <button id="startGame" class="primary">Открыть стол →</button>
        </div>
      </div>

      <div id="helpOverlay" class="overlay hidden" role="dialog" aria-modal="true" aria-label="Управление">
        <section class="help-card panel">
          <button class="btn-quiet close" data-close="helpOverlay" aria-label="Закрыть">×</button>
          <h2>Управление столом</h2>
          <div class="help-grid">
            <p><kbd>ЛКМ + мышь</kbd><span>повернуть камеру вокруг Арракиса</span></p>
            <p><kbd>ПКМ + мышь</kbd><span>сдвинуть карту</span></p>
            <p><kbd>Колесо</kbd><span>приблизить или отдалить стол</span></p>
            <p><kbd>Клик</kbd><span>выбрать территорию или родной мир</span></p>
            <p><kbd>Enter</kbd><span>завершить текущую фазу</span></p>
            <p><kbd>Tab</kbd><span>передать ход следующей фракции</span></p>
            <p><kbd>Esc</kbd><span>закрыть окно или вернуться к карте</span></p>
          </div>
          <p class="help-note">События стола автоматически обновляют войска, запасы, лежащую пряность, Баки и условие победы. Выбор тактики и действий остаётся за игроками.</p>
          <button class="primary" data-close="helpOverlay">Понятно →</button>
        </section>
      </div>
    `;
    document.body.appendChild(hud);
    this.root = hud;
    this.labels = hud.querySelector('#dune-labels');
    this._els = {
      swatch: hud.querySelector('[data-swatch]'),
      realm: hud.querySelector('[data-realm]'),
      epithet: hud.querySelector('[data-epithet]'),
      info: hud.querySelector('#territoryInfo'),
      tags: hud.querySelector('#territoryTags'),
    };
  },

  setRealm(name, epithet, color) {
    if (!this.root) return;
    this._els.realm.textContent = name;
    this._els.epithet.textContent = epithet;
    this._els.swatch.style.background = color;
  },

  showInfo(rows, tags) {
    if (!this.root) return;
    this._els.info.replaceChildren();
    for (const [key, value] of rows) {
      const row = document.createElement('div');
      row.className = 'row';
      const left = document.createElement('span'); left.textContent = key;
      const right = document.createElement('span'); right.textContent = value;
      row.append(left, right);
      this._els.info.appendChild(row);
    }
    this._els.tags.replaceChildren();
    for (const text of tags) {
      const tag = document.createElement('span');
      tag.className = 'tag';
      tag.textContent = text;
      this._els.tags.appendChild(tag);
    }
  },
};

if (typeof window !== 'undefined') window.DuneHud = DuneHud;
if (typeof module !== 'undefined') module.exports = DuneHud;
