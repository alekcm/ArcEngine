/* hud.js — the DOM overlay for the 3D Dune table. The layout follows the EU
   campaign table (f5f951b js/eu/EUView.js + assets/eu/overlay.css): a printed
   parchment sheet in the header with the round and the nine phases, a resource
   strip, a right sheet with the selected territory and the homeworld fields,
   a bottom-left sheet with the factions, a bottom sheet with the turn sheet
   (phase description, the phase's action card and the chronicle) and a
   compact centered lobby sheet. Styling is in dune/table.css; facts come from
   game.js. */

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
        <div id="dune-top-left">
          <div class="panel">
            <div id="dune-round">
              <div class="rlabel"><b id="roundValue">01 / 10</b><span>Раунд</span></div>
              <div id="dune-realm">
                <div class="swatch" data-swatch></div>
                <div>
                  <div class="rname" data-realm>Партия не начата</div>
                  <div class="ryear" data-epithet>Военный совет не собран</div>
                </div>
              </div>
            </div>
          </div>
          <div class="panel" style="display:flex;align-items:center;min-width:0">
            <div id="phaseTrack" role="tablist" aria-label="Фазы раунда"></div>
          </div>
        </div>
        <div id="dune-stats" class="panel">
          <div class="stat"><div class="v" id="spiceValue">—</div><div class="l">Пряность</div></div>
          <div class="stat"><div class="v" id="troopValue">—</div><div class="l">Войска</div></div>
          <div class="stat"><div class="v" id="reserveValue">—</div><div class="l">Резерв</div></div>
          <div class="stat"><div class="v" id="tankValue">—</div><div class="l">Баки</div></div>
          <div class="stat"><div class="v" id="bankValue">564</div><div class="l">Банк</div></div>
        </div>
      </div>

      <div id="dune-side">
      <div id="dune-info" class="panel">
        <h3 id="territoryName">Ничего не выбрано</h3>
        <p class="meta" id="territoryMeta">Укажите область на карте</p>
        <div id="territoryInfo"></div>
        <div id="territoryTags"></div>
        <small id="selectionNote"></small>
        <div class="section-rule"><span>Родные миры</span><small>порог · занятие</small></div>
        <div id="homeworldList"></div>
      </div>

      <div id="dune-hand" class="panel">
        <h3 class="eyebrow" style="margin-bottom:4px">Военный совет</h3>
        <h3>Фракции</h3>
        <div id="seatList"></div>
        <small id="activeSeatNote"></small>
      </div>

      <div id="dune-events" class="panel">
        <div id="dune-turn-head">
          <h3 id="phaseTitle">Подготовка</h3>
          <span class="phase-index" id="phaseIndex">01 / 09</span>
        </div>
        <p class="phase-desc" id="phaseDescription"></p>
        <div class="columns">
          <div>
            <div class="col-title" id="phaseActionTitle">Действия фазы</div>
            <div id="phaseActionPanel"></div>
          </div>
          <div>
            <div class="log-tabs">
              <button class="btn-quiet active" data-dock="log">Хроника <span id="logCount">0</span></button>
              <button class="btn-quiet" data-dock="reference">Памятка</button>
            </div>
            <div id="dockContent"></div>
          </div>
        </div>
      </div>
      </div>

      <div id="dune-actions" class="panel">
        <div class="action-row">
          <button id="handoff" class="btn-quiet">Передать ход</button>
          <button id="advancePhase" class="primary"><span>Завершить фазу</span></button>
          <button id="newGame" class="btn-quiet">Новая партия</button>
          <button id="centerMap" class="btn-quiet" title="Вернуть камеру на Арракис">Центр</button>
          <button id="saveGame" class="btn-quiet" title="Сохранить партию в файл">Сохранить</button>
          <button id="helpOpen" class="btn-quiet" title="Подсказка и клавиши">?</button>
        </div>
      </div>

      <div id="dune-legend">
        <b>ЛКМ</b> — поворот · <b>ПКМ</b> — панорама · <b>колесо</b> — зум · <b>клик</b> — выбрать · <b>Enter</b> — фаза · <b>Tab</b> — ход
      </div>

      <div id="toast" role="status" aria-live="polite"></div>

      <div id="lobbyOverlay" class="panel hidden" role="dialog" aria-modal="true" aria-label="Настройка стола">
        <span class="eyebrow">Настройка стола</span>
        <h2>Кто сядет за стол?</h2>
        <p class="lobby-status">Выберите фракции и число участников. Порядок выбора задаёт места вокруг карты и порядок бури; играть можно за одним устройством.</p>
        <div class="lobby-row">
          <label>Игроков</label>
          <button id="countMinus" class="btn-quiet" aria-label="Меньше игроков">−</button>
          <b id="playerCount">4</b>
          <button id="countPlus" class="btn-quiet" aria-label="Больше игроков">+</button>
          <span class="lobby-hint">2–6 мест</span>
        </div>
        <div class="lobby-row" style="align-items:flex-start">
          <label style="padding-top:6px">Фракции</label>
          <div class="faction-grid" id="factionGrid"></div>
        </div>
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
        <div class="section-rule"><span>Модули правил</span><small>необязательно</small></div>
        <div class="lobby-rules">
          <label class="act-check"><input id="advancedRulesToggle" type="checkbox"> Расширенный сбор: занятые Арракин и Кархаг дают по 2 пряности, Ситч Туэка — 1 из банка</label>
          <label class="act-check"><input id="advancedSpiceBlowsToggle" type="checkbox"> Продвинутая вспышка: два розыгрыша карт пряности за ход</label>
          <label class="act-check"><input id="stormDeckToggle" type="checkbox"> Колода бури: ход бури по картам вместо двух кубиков</label>
          <label class="act-check"><input id="homeworldsToggle" type="checkbox" checked> Родные миры: карты родных миров, поля на карте, пороги и второй мир Императора</label>
          <label class="act-check"><input id="discoveryToggle" type="checkbox" checked> Жетоны открытий: шесть карт-открытий в колоде пряности</label>
          <label class="act-check"><input id="leaderSkillsToggle" type="checkbox"> Карты навыков лидеров</label>
          <label class="act-check"><input id="treacheryExpansionToggle" type="checkbox"> Расширение предательства: Базилия, Артиллерийский удар, Наёмники и Амаль</label>
        </div>
        <div class="lobby-buttons">
          <button id="resumeGame" class="btn hidden">Продолжить</button>
          <button id="startGame" class="primary">Открыть стол →</button>
        </div>
      </div>

      <div id="helpOverlay" class="overlay hidden" role="dialog" aria-modal="true" aria-label="Управление">
        <section class="help-card panel">
          <button class="btn-quiet close" data-close="helpOverlay" aria-label="Закрыть">×</button>
          <span class="eyebrow">Памятка стола</span>
          <h2>Управление</h2>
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
