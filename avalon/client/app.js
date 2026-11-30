import { Board3D } from './board3d.js';
import { CHARACTERS } from '../shared/data/cards-catalog.mjs';

class AvalonClient {
  constructor() {
    this.ws = null;
    this.board3d = null;
    this.gameState = null;
    this.selectedHeroId = 'beor';
    this.previewEngine = null;
    this.previewScene = null;
    this.previewMesh = null;

    this.initElements();
    this.initWebSocket();
    this.init3D();
    this.bindEvents();
    this.renderLobby();
  }

  initElements() {
    this.lobbyModal = document.getElementById('lobbyModal');
    this.gameUI = document.getElementById('gameUI');
    this.heroCardsList = document.getElementById('heroCardsList');
    this.dossierInfo = document.getElementById('dossierInfo');
    this.dossierBottom = document.getElementById('dossierBottom');
    this.heroPreviewCanvas = document.getElementById('heroPreviewCanvas');
    this.playerCountSelect = document.getElementById('playerCountSelect');
    this.startGameBtn = document.getElementById('startGameBtn');

    this.dayCounter = document.getElementById('dayCounter');
    this.missionTitle = document.getElementById('missionTitle');
    this.menhirsRow = document.getElementById('menhirsRow');
    this.eventBanner = document.getElementById('eventBanner');
    this.eventName = document.getElementById('eventName');
    this.eventDesc = document.getElementById('eventDesc');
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
      this.ws.send(JSON.stringify({ type: 'join', name: 'Игрок 1' }));
    };

    this.ws.onmessage = (evt) => {
      try {
        const msg = JSON.parse(evt.data);
        this.handleServerMessage(msg);
      } catch (err) {
        console.error('WebSocket parse error:', err);
      }
    };

    this.ws.onclose = () => {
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

  // --------------------------------------------------------------------------
  // LOBBY & HERO SELECTION (COMPARISON INFOGRAPHICS)
  // --------------------------------------------------------------------------
  renderLobby() {
    this.heroCardsList.innerHTML = '';

    const heroIcons = {
      beor: '⚒️',
      ailei: '🌿',
      maggot: '🔮',
      arev: '🏹',
      niamh: '🧭'
    };

    for (const [id, hero] of Object.entries(CHARACTERS)) {
      const card = document.createElement('div');
      card.className = `hero-select-card ${id === this.selectedHeroId ? 'selected' : ''}`;
      card.innerHTML = `
        <div class="hero-card-header">
          <div class="hero-avatar-circle">${heroIcons[id] || '🛡️'}</div>
          <div class="hero-meta">
            <div class="hero-meta-name">${hero.name}</div>
            <div class="hero-meta-role">${hero.role}</div>
          </div>
        </div>
        <div class="hero-vitals-mini">
          <span>❤ <b>${hero.health}</b></span>
          <span>⚡ <b>${hero.energy}</b></span>
          <span>🍖 <b>${hero.resources.food}</b></span>
          <span>💰 <b>${hero.resources.wealth}</b></span>
        </div>
      `;

      card.addEventListener('click', () => {
        this.selectedHeroId = id;
        document.querySelectorAll('.hero-select-card').forEach(c => c.classList.remove('selected'));
        card.classList.add('selected');
        this.renderDossier(hero);
      });

      this.heroCardsList.appendChild(card);
    }

    this.renderDossier(CHARACTERS[this.selectedHeroId]);
  }

  renderDossier(hero) {
    const makePips = (val, max = 5, cls = '') => {
      let html = '<div class="trait-pips-bar">';
      for (let i = 1; i <= max; i++) {
        html += `<div class="pip ${i <= val ? 'filled ' + cls : ''}"></div>`;
      }
      html += '</div>';
      return html;
    };

    this.dossierInfo.innerHTML = `
      <div class="dossier-title-row">
        <div class="dossier-hero-name">${hero.name}</div>
        <div class="dossier-hero-title">${hero.title} · <span style="color:#d4af37;">${hero.role}</span></div>
      </div>

      <div class="traits-matrix">
        <div class="trait-meter">
          <div class="trait-meter-label"><span>⚔️ Агрессия</span> <b>${hero.traits.aggression}</b></div>
          ${makePips(hero.traits.aggression, 5, 'aggression')}
        </div>
        <div class="trait-meter">
          <div class="trait-meter-label"><span>🕊️ Сочувствие</span> <b>${hero.traits.empathy}</b></div>
          ${makePips(hero.traits.empathy, 5, 'empathy')}
        </div>
        <div class="trait-meter">
          <div class="trait-meter-label"><span>🛡️ Мужество</span> <b>${hero.traits.courage}</b></div>
          ${makePips(hero.traits.courage, 5, 'courage')}
        </div>
        <div class="trait-meter">
          <div class="trait-meter-label"><span>👁️ Осторожность</span> <b>${hero.traits.caution}</b></div>
          ${makePips(hero.traits.caution, 5, 'caution')}
        </div>
        <div class="trait-meter">
          <div class="trait-meter-label"><span>⚙️ Практичность</span> <b>${hero.traits.practicality}</b></div>
          ${makePips(hero.traits.practicality, 5, 'practicality')}
        </div>
        <div class="trait-meter">
          <div class="trait-meter-label"><span>🔮 Духовность</span> <b>${hero.traits.spirituality}</b></div>
          ${makePips(hero.traits.spirituality, 5, 'spirituality')}
        </div>
      </div>

      <div class="dossier-resources-row">
        <div class="res-chip">❤ Здоровье: <b>${hero.health}</b></div>
        <div class="res-chip">⚡ Энергия: <b>${hero.energy}</b></div>
        <div class="res-chip">🍖 Еда: <b>${hero.resources.food}</b></div>
        <div class="res-chip">💰 Золото: <b>${hero.resources.wealth}</b></div>
        <div class="res-chip">🔮 Магия: <b>${hero.resources.magic}</b></div>
      </div>
    `;

    this.dossierBottom.innerHTML = `
      <div class="trait-box action">
        <div class="trait-box-title">✨ Особое действие: ${hero.action.name}</div>
        <div class="trait-box-desc">${hero.action.desc}</div>
      </div>
      <div class="trait-box flaw">
        <div class="trait-box-title">🩸 Изъян: ${hero.flaw.name}</div>
        <div class="trait-box-desc">${hero.flaw.desc}</div>
      </div>
    `;

    this.updateHero3DPreview(hero);
  }

  updateHero3DPreview(hero) {
    if (!this.previewEngine) {
      this.previewEngine = new BABYLON.Engine(this.heroPreviewCanvas, true);
      this.previewScene = new BABYLON.Scene(this.previewEngine);
      this.previewScene.clearColor = new BABYLON.Color4(0.06, 0.08, 0.11, 1.0);

      const camera = new BABYLON.ArcRotateCamera('prevCam', -Math.PI / 2, Math.PI / 2.8, 6.5, new BABYLON.Vector3(0, 1.3, 0), this.previewScene);
      camera.attachControl(this.heroPreviewCanvas, false);

      const light = new BABYLON.HemisphericLight('prevLight', new BABYLON.Vector3(0, 1, 0), this.previewScene);
      light.intensity = 0.9;
      const dir = new BABYLON.DirectionalLight('prevDir', new BABYLON.Vector3(1, -2, 1), this.previewScene);
      dir.intensity = 0.8;

      this.previewEngine.runRenderLoop(() => {
        if (this.previewMesh) {
          this.previewMesh.rotation.y += 0.01;
        }
        this.previewScene.render();
      });
    }

    if (this.previewMesh) {
      this.previewMesh.dispose();
      this.previewMesh = null;
    }

    // Procedural cylinder miniature base
    const group = new BABYLON.TransformNode('prevGroup', this.previewScene);

    const colors = {
      brown: new BABYLON.Color3(0.65, 0.35, 0.15),
      green: new BABYLON.Color3(0.2, 0.65, 0.3),
      blue: new BABYLON.Color3(0.2, 0.45, 0.8),
      gray: new BABYLON.Color3(0.55, 0.55, 0.55),
      red: new BABYLON.Color3(0.75, 0.2, 0.2)
    };

    const cyl = BABYLON.MeshBuilder.CreateCylinder('miniBase', {
      height: 2.6,
      diameterTop: 0.9,
      diameterBottom: 1.4
    }, this.previewScene);
    cyl.position.y = 1.3;
    cyl.parent = group;

    const mat = new BABYLON.StandardMaterial('miniMat', this.previewScene);
    mat.diffuseColor = colors[hero.color] || new BABYLON.Color3(0.8, 0.8, 0.8);
    cyl.material = mat;

    const base = BABYLON.MeshBuilder.CreateCylinder('baseDisc', { height: 0.2, diameter: 2.2 }, this.previewScene);
    base.position.y = 0.1;
    base.parent = group;
    const baseMat = new BABYLON.StandardMaterial('baseMat', this.previewScene);
    baseMat.diffuseColor = new BABYLON.Color3(0.2, 0.2, 0.2);
    base.material = baseMat;

    this.previewMesh = group;
  }

  // --------------------------------------------------------------------------
  // IN-GAME HUD & GAMEPLAY
  // --------------------------------------------------------------------------
  renderGameState() {
    const s = this.gameState;
    if (!s) return;

    this.dayCounter.textContent = s.day;
    this.missionTitle.textContent = s.currentMission?.title || 'Исследование';

    if (s.currentEvent) {
      this.eventName.textContent = s.currentEvent.name;
      this.eventDesc.textContent = s.currentEvent.desc;
    }

    // Active Menhirs Dials
    this.menhirsRow.innerHTML = '';
    for (const m of s.menhirs) {
      const chip = document.createElement('div');
      chip.className = 'celtic-chip menhir-chip';
      chip.innerHTML = `<span>🗿</span> <span>Менгир #${m.locationId}:</span> <b>${m.dial} дн.</b>`;
      this.menhirsRow.appendChild(chip);
    }

    // Party Sidebar Dashboard
    this.partySidebar.innerHTML = '';
    s.players.forEach((p, idx) => {
      const isTurn = idx === s.activePlayerIndex;
      const card = document.createElement('div');
      card.className = `hero-dashboard-mat ${isTurn ? 'active-turn' : ''}`;
      card.innerHTML = `
        <div class="dashboard-hero-title">
          <span class="dashboard-hero-name">${p.name} ${isTurn ? '★' : ''}</span>
          <span class="dashboard-loc-tag">${s.locations[p.locationId]?.name || `Локация ${p.locationId}`}</span>
        </div>
        <div class="life-gauges">
          <div class="gauge-row">
            <span class="gauge-icon">❤</span>
            <div class="gauge-track"><div class="gauge-bar hp" style="width:${(p.health/p.maxHealth)*100}%"></div></div>
            <span class="gauge-num">${p.health}/${p.maxHealth}</span>
          </div>
          <div class="gauge-row">
            <span class="gauge-icon">⚡</span>
            <div class="gauge-track"><div class="gauge-bar energy" style="width:${(p.energy/p.maxEnergy)*100}%"></div></div>
            <span class="gauge-num">${p.energy}/${p.maxEnergy}</span>
          </div>
          <div class="gauge-row">
            <span class="gauge-icon">💀</span>
            <div class="gauge-track"><div class="gauge-bar terror" style="width:${(p.terror/p.maxTerror)*100}%"></div></div>
            <span class="gauge-num">${p.terror}/${p.maxTerror}</span>
          </div>
        </div>
        <div class="dashboard-res-grid">
          <div>🍖 ${p.resources.food || 0}</div>
          <div>💰 ${p.resources.wealth || 0}</div>
          <div>🔮 ${p.resources.magic || 0}</div>
          <div>⭐ ${p.resources.glory || 0}</div>
          <div>📖 ${p.resources.exp || 0}</div>
        </div>
      `;
      this.partySidebar.appendChild(card);
    });

    // Story Chronicle
    this.gameLog.innerHTML = '';
    for (const line of s.log) {
      const el = document.createElement('div');
      el.className = 'chronicle-entry';
      el.textContent = line;
      this.gameLog.appendChild(el);
    }
    this.gameLog.scrollTop = this.gameLog.scrollHeight;

    // Modals
    this.updateJournalModal();
    this.updateCombatModal();
    this.updateDiplomacyModal();

    // 3D Tabletop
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

      import('../shared/data/journal-data.mjs').then(mod => {
        const entry = mod.JOURNAL_ENTRIES[j.locationId];
        const strophe = entry?.strophes[j.currentStropheId] || { text: 'Текст исследований...', choices: [] };

        this.journalText.textContent = strophe.text;
        this.journalChoices.innerHTML = '';

        if (strophe.choices) {
          strophe.choices.forEach((c, idx) => {
            const btn = document.createElement('button');
            btn.className = 'folio-choice-card';
            btn.innerHTML = `<span>• ${c.text}</span> <span style="font-size:12px;color:#7a2818;">➔</span>`;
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

      this.enemyAttackTable.innerHTML = '';
      (c.enemy.attackTable || []).forEach(row => {
        const isActive = c.markers >= row.min && c.markers <= row.max;
        const div = document.createElement('div');
        div.style.padding = '4px 8px';
        div.style.background = isActive ? 'rgba(212, 175, 55, 0.3)' : 'transparent';
        div.style.borderRadius = '4px';
        div.textContent = `[${row.min}-${row.max}]: Урон ${row.damage}, Ужас ${row.terror || 0}`;
        this.enemyAttackTable.appendChild(div);
      });

      this.combatChain.innerHTML = '';
      c.chain.forEach(card => {
        const el = document.createElement('div');
        el.className = 'combat-card-box';
        el.innerHTML = `<b>${card.name}</b><p style="font-size:11px;color:#aaa;">${card.text || ''}</p>`;
        this.combatChain.appendChild(el);
      });

      this.combatHand.innerHTML = '';
      const me = s.players[s.activePlayerIndex];
      (me.combatHand || []).forEach((card, idx) => {
        const el = document.createElement('div');
        el.className = 'combat-card-box';
        el.innerHTML = `
          <div><b>${card.name}</b></div>
          <div style="font-size:11px;color:#aaa;">${card.text || ''}</div>
          <button class="celtic-btn small primary" style="margin-top:6px;">Сыграть</button>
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

      this.diplomacyHand.innerHTML = '';
      const me = s.players[s.activePlayerIndex];
      (me.diplomacyHand || []).forEach((card, idx) => {
        const el = document.createElement('div');
        el.className = 'combat-card-box';
        el.innerHTML = `
          <div><b>${card.name}</b></div>
          <div style="font-size:11px;color:#aaa;">${card.text || ''}</div>
          <button class="celtic-btn small primary" style="margin-top:6px;">Привести</button>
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

window.addEventListener('DOMContentLoaded', () => {
  window.app = new AvalonClient();
});
