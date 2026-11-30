import { Board3D } from './board3d.js';
import { CHARACTERS } from '../shared/data/cards-catalog.mjs';

class AvalonClient {
  constructor() {
    this.ws = null;
    this.board3d = null;
    this.gameState = null;
    this.selectedHeroId = 'beor';
    this.mySeatIndex = 0;

    this.initElements();
    this.initWebSocket();
    this.init3D();
    this.bindEvents();
    this.renderLobbyHeroes();
  }

  initElements() {
    this.lobbyModal = document.getElementById('lobbyModal');
    this.gameUI = document.getElementById('gameUI');
    this.heroSelector = document.getElementById('heroSelector');
    this.heroDetails = document.getElementById('heroDetails');
    this.playerCountSelect = document.getElementById('playerCountSelect');
    this.startGameBtn = document.getElementById('startGameBtn');

    this.dayCounter = document.getElementById('dayCounter');
    this.missionTitle = document.getElementById('missionTitle');
    this.menhirsRow = document.getElementById('menhirsRow');
    this.eventBanner = document.getElementById('eventBanner');
    this.eventText = document.getElementById('eventText');
    this.partySidebar = document.getElementById('partySidebar');
    this.gameLog = document.getElementById('gameLog');

    this.journalModal = document.getElementById('journalModal');
    this.journalLocName = document.getElementById('journalLocName');
    this.journalLocNum = document.getElementById('journalLocNum');
    this.journalText = document.getElementById('journalText');
    this.journalChoices = document.getElementById('journalChoices');

    this.combatModal = document.getElementById('combatModal');
    this.enemyName = document.getElementById('enemyName');
    this.enemyToughness = document.getElementById('enemyToughness');
    this.enemyMarkers = document.getElementById('enemyMarkers');
    this.enemyTarget = document.getElementById('enemyTarget');
    this.enemyAttackTable = document.getElementById('enemyAttackTable');
    this.combatChain = document.getElementById('combatChain');
    this.combatHand = document.getElementById('combatHand');
    this.combatEndTurnBtn = document.getElementById('combatEndTurnBtn');
    this.combatRetreatBtn = document.getElementById('combatRetreatBtn');

    this.diplomacyModal = document.getElementById('diplomacyModal');
    this.dipOpponentName = document.getElementById('dipOpponentName');
    this.sympathyMarker = document.getElementById('sympathyMarker');
    this.diplomacyHand = document.getElementById('diplomacyHand');
    this.dipEndTurnBtn = document.getElementById('dipEndTurnBtn');

    this.undoBtn = document.getElementById('undoBtn');
    this.saveBtn = document.getElementById('saveBtn');

    this.actionExploreBtn = document.getElementById('actionExploreBtn');
    this.actionLocationBtn = document.getElementById('actionLocationBtn');
    this.actionHeroBtn = document.getElementById('actionHeroBtn');
    this.actionMenhirBtn = document.getElementById('actionMenhirBtn');
    this.actionPassBtn = document.getElementById('actionPassBtn');
  }

  init3D() {
    this.board3d = new Board3D('renderCanvas', (locId) => {
      // Location clicked -> Travel to it
      if (this.gameState && this.gameState.phase === 'day') {
        this.sendAction({ type: 'TRAVEL', targetLocationId: locId });
      }
    });
  }

  initWebSocket() {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${proto}//${window.location.host}/ws`;

    this.ws = new WebSocket(wsUrl);
    this.ws.onopen = () => {
      console.log('Connected to Avalon server');
      this.ws.send(JSON.stringify({ type: 'join', name: 'Игрок 1' }));
    };

    this.ws.onmessage = (evt) => {
      try {
        const msg = JSON.parse(evt.data);
        this.handleServerMessage(msg);
      } catch (err) {
        console.error('Failed to parse WebSocket frame:', err);
      }
    };

    this.ws.onclose = () => {
      console.log('Disconnected. Reconnecting in 2s...');
      setTimeout(() => this.initWebSocket(), 2000);
    };
  }

  sendAction(action) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'action', action }));
    }
  }

  handleServerMessage(msg) {
    if (msg.type === 'lobby_update') {
      if (msg.phase === 'playing') {
        this.lobbyModal.classList.add('hidden');
        this.gameUI.classList.remove('hidden');
      }
    } else if (msg.type === 'game_update') {
      this.lobbyModal.classList.add('hidden');
      this.gameUI.classList.remove('hidden');
      this.gameState = msg.view;
      this.renderGameState();
    } else if (msg.type === 'error') {
      alert(`Ошибка: ${msg.message}`);
    } else if (msg.type === 'notify') {
      alert(msg.message);
    }
  }

  bindEvents() {
    this.startGameBtn.addEventListener('click', () => {
      const count = parseInt(this.playerCountSelect.value, 10);
      this.ws.send(JSON.stringify({ type: 'set_player_count', count }));
      this.ws.send(JSON.stringify({ type: 'select_hero', heroId: this.selectedHeroId }));
      this.ws.send(JSON.stringify({ type: 'start_game' }));
    });

    this.actionExploreBtn.addEventListener('click', () => {
      this.sendAction({ type: 'EXPLORE' });
    });

    this.actionLocationBtn.addEventListener('click', () => {
      this.sendAction({ type: 'LOCATION_ACTION' });
    });

    this.actionHeroBtn.addEventListener('click', () => {
      this.sendAction({ type: 'HERO_ACTION' });
    });

    this.actionMenhirBtn.addEventListener('click', () => {
      this.sendAction({ type: 'ACTIVATE_MENHIR' });
    });

    this.actionPassBtn.addEventListener('click', () => {
      this.sendAction({ type: 'PASS' });
    });

    this.undoBtn.addEventListener('click', () => {
      this.ws.send(JSON.stringify({ type: 'undo' }));
    });

    this.saveBtn.addEventListener('click', () => {
      this.ws.send(JSON.stringify({ type: 'save_game' }));
    });

    this.combatEndTurnBtn.addEventListener('click', () => {
      this.sendAction({ type: 'COMBAT_END_TURN' });
    });

    this.combatRetreatBtn.addEventListener('click', () => {
      this.sendAction({ type: 'COMBAT_RETREAT' });
    });

    this.dipEndTurnBtn.addEventListener('click', () => {
      this.sendAction({ type: 'DIPLOMACY_END_TURN' });
    });
  }

  renderLobbyHeroes() {
    this.heroSelector.innerHTML = '';
    for (const [id, hero] of Object.entries(CHARACTERS)) {
      const btn = document.createElement('div');
      btn.className = `hero-btn ${id === this.selectedHeroId ? 'selected' : ''}`;
      btn.innerHTML = `
        <div style="font-size:24px;">🛡️</div>
        <b>${hero.name}</b>
        <span style="font-size:11px;color:#888;">${hero.title}</span>
      `;
      btn.addEventListener('click', () => {
        this.selectedHeroId = id;
        document.querySelectorAll('.hero-btn').forEach(b => b.classList.remove('selected'));
        btn.classList.add('selected');
        this.renderHeroDetails(hero);
      });
      this.heroSelector.appendChild(btn);
    }
    this.renderHeroDetails(CHARACTERS[this.selectedHeroId]);
  }

  renderHeroDetails(hero) {
    this.heroDetails.innerHTML = `
      <h4 style="color:#d4af37;margin-bottom:6px;">${hero.name} — ${hero.title}</h4>
      <p><b>Здоровье:</b> ${hero.health} &nbsp;|&nbsp; <b>Энергия:</b> ${hero.energy} &nbsp;|&nbsp; <b>Ужас:</b> 0</p>
      <p style="margin-top:4px;"><b>Характеристики:</b> Агрессия ${hero.traits.aggression}, Мужество ${hero.traits.courage}, Практичность ${hero.traits.practicality}, Сочувствие ${hero.traits.empathy}, Осторожность ${hero.traits.caution}, Духовность ${hero.traits.spirituality}</p>
      <p style="margin-top:6px;color:#7ed6df;"><b>Особое действие:</b> ${hero.action.name} — ${hero.action.desc}</p>
      <p style="margin-top:4px;color:#ff7675;"><b>Изъян:</b> ${hero.flaw.name} — ${hero.flaw.desc}</p>
    `;
  }

  renderGameState() {
    const s = this.gameState;
    if (!s) return;

    // Header info
    this.dayCounter.textContent = s.day;
    this.missionTitle.textContent = s.currentMission?.title || 'Исследование';

    // Event
    if (s.currentEvent) {
      this.eventText.textContent = `${s.currentEvent.name}: ${s.currentEvent.desc}`;
    }

    // Menhirs
    this.menhirsRow.innerHTML = '';
    for (const m of s.menhirs) {
      const badge = document.createElement('div');
      badge.className = 'badge';
      badge.innerHTML = `<span class="badge-label">МЕНГИР ${m.locationId}</span> <span class="badge-val">${m.dial} дн.</span>`;
      this.menhirsRow.appendChild(badge);
    }

    // Party Sidebar
    this.partySidebar.innerHTML = '';
    s.players.forEach((p, idx) => {
      const isTurn = idx === s.activePlayerIndex;
      const card = document.createElement('div');
      card.className = `party-hero-card ${isTurn ? 'active-turn' : ''}`;
      card.innerHTML = `
        <div class="hero-header-row">
          <span>${p.name} ${isTurn ? '★' : ''}</span>
          <span style="font-size:12px;color:#888;">${s.locations[p.locationId]?.name || ''}</span>
        </div>
        <div class="life-bars">
          <div class="life-bar">
            <span>❤ ${p.health}/${p.maxHealth}</span>
            <div class="bar-fill"><div class="bar-val hp" style="width:${(p.health/p.maxHealth)*100}%"></div></div>
          </div>
          <div class="life-bar">
            <span>⚡ ${p.energy}/${p.maxEnergy}</span>
            <div class="bar-fill"><div class="bar-val en" style="width:${(p.energy/p.maxEnergy)*100}%"></div></div>
          </div>
          <div class="life-bar">
            <span>💀 ${p.terror}/${p.maxTerror}</span>
            <div class="bar-fill"><div class="bar-val tr" style="width:${(p.terror/p.maxTerror)*100}%"></div></div>
          </div>
        </div>
        <div class="resources-grid">
          <div>🍖 ${p.resources.food || 0}</div>
          <div>💰 ${p.resources.wealth || 0}</div>
          <div>🔮 ${p.resources.magic || 0}</div>
          <div>⭐ ${p.resources.glory || 0}</div>
          <div>📖 ${p.resources.exp || 0}</div>
        </div>
      `;
      this.partySidebar.appendChild(card);
    });

    // Story Log
    this.gameLog.innerHTML = '';
    for (const line of s.log) {
      const el = document.createElement('div');
      el.className = 'log-entry';
      el.textContent = line;
      this.gameLog.appendChild(el);
    }
    this.gameLog.scrollTop = this.gameLog.scrollHeight;

    // Modals
    this.updateJournalModal();
    this.updateCombatModal();
    this.updateDiplomacyModal();

    // 3D Board sync
    if (this.board3d) {
      this.board3d.updateState(s);
    }
  }

  updateJournalModal() {
    const s = this.gameState;
    if (s.phase === 'journal' && s.activeJournal) {
      this.journalModal.classList.remove('hidden');
      const j = s.activeJournal;
      this.journalLocNum.textContent = j.locationId;
      const loc = s.locations[j.locationId];
      this.journalLocName.textContent = loc?.name || `Локация ${j.locationId}`;

      // In client view, strophe is retrieved from server or catalog
      import('../shared/data/journal-data.mjs').then(module => {
        const entry = module.JOURNAL_ENTRIES[j.locationId];
        const strophe = entry?.strophes[j.currentStropheId] || { text: 'Текст исследования...', choices: [] };

        this.journalText.textContent = strophe.text;
        this.journalChoices.innerHTML = '';

        if (strophe.choices) {
          strophe.choices.forEach((c, idx) => {
            const btn = document.createElement('button');
            btn.className = 'journal-choice-btn';
            btn.textContent = `• ${c.text}`;
            btn.addEventListener('click', () => {
              this.sendAction({ type: 'JOURNAL_CHOICE', choiceIndex: idx });
            });
            this.journalChoices.appendChild(btn);
          });
        }
      });
    } else {
      this.journalModal.classList.add('hidden');
    }
  }

  updateCombatModal() {
    const s = this.gameState;
    if (s.phase === 'combat' && s.activeCombat) {
      this.combatModal.classList.remove('hidden');
      const c = s.activeCombat;
      this.enemyName.textContent = c.enemy.name;
      this.enemyToughness.textContent = c.enemy.toughness;
      this.enemyMarkers.textContent = c.markers;
      this.enemyTarget.textContent = c.enemy.toughness;

      // Table brackets
      this.enemyAttackTable.innerHTML = '';
      (c.enemy.attackTable || []).forEach(row => {
        const isActive = c.markers >= row.min && c.markers <= row.max;
        const div = document.createElement('div');
        div.style.padding = '4px 8px';
        div.style.background = isActive ? 'rgba(212, 175, 55, 0.3)' : 'transparent';
        div.style.borderRadius = '4px';
        div.textContent = `[${row.min}-${row.max} маркеров]: Урон ${row.damage}, Ужас ${row.terror || 0}`;
        this.enemyAttackTable.appendChild(div);
      });

      // Chain
      this.combatChain.innerHTML = '';
      c.chain.forEach(card => {
        const el = document.createElement('div');
        el.className = 'combat-card-item';
        el.innerHTML = `<b>${card.name}</b><p>${card.text || ''}</p>`;
        this.combatChain.appendChild(el);
      });

      // Hand
      this.combatHand.innerHTML = '';
      const me = s.players[s.activePlayerIndex];
      (me.combatHand || []).forEach((card, idx) => {
        const el = document.createElement('div');
        el.className = 'combat-card-item';
        el.innerHTML = `
          <div><b>${card.name}</b></div>
          <div style="font-size:11px;color:#aaa;">${card.text || ''}</div>
          <button class="btn-primary" style="margin-top:6px;padding:4px 8px;font-size:11px;">Сыграть</button>
        `;
        el.querySelector('button').addEventListener('click', () => {
          this.sendAction({ type: 'COMBAT_PLAY_CARD', cardIndex: idx });
        });
        this.combatHand.appendChild(el);
      });
    } else {
      this.combatModal.classList.add('hidden');
    }
  }

  updateDiplomacyModal() {
    const s = this.gameState;
    if (s.phase === 'diplomacy' && s.activeDiplomacy) {
      this.diplomacyModal.classList.remove('hidden');
      const d = s.activeDiplomacy;
      this.dipOpponentName.textContent = d.opponent.name;

      // Hand
      this.diplomacyHand.innerHTML = '';
      const me = s.players[s.activePlayerIndex];
      (me.diplomacyHand || []).forEach((card, idx) => {
        const el = document.createElement('div');
        el.className = 'combat-card-item';
        el.innerHTML = `
          <div><b>${card.name}</b></div>
          <div style="font-size:11px;color:#aaa;">${card.text || ''}</div>
          <button class="btn-primary" style="margin-top:6px;padding:4px 8px;font-size:11px;">Привести довод</button>
        `;
        el.querySelector('button').addEventListener('click', () => {
          this.sendAction({ type: 'DIPLOMACY_PLAY_CARD', cardIndex: idx });
        });
        this.diplomacyHand.appendChild(el);
      });
    } else {
      this.diplomacyModal.classList.add('hidden');
    }
  }
}

// Instantiate on load
window.addEventListener('DOMContentLoaded', () => {
  window.app = new AvalonClient();
});
