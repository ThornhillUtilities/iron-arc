(function (root) {
  'use strict';

  const SSM = (root.SSM = root.SSM || {});

  // Crisp 16x16 pixel-grid SVG icons for each of the 15 upgrades (zero OS emoji mismatch)
  const PIXEL_ICONS = {
    propellant: `<svg viewBox="0 0 16 16" shape-rendering="crispEdges"><rect x="4" y="2" width="8" height="2" fill="#94a3b8"/><rect x="3" y="4" width="10" height="10" fill="#dc2626"/><rect x="4" y="5" width="8" height="8" fill="#ef4444"/><rect x="5" y="7" width="6" height="4" fill="#fde047"/><rect x="7" y="8" width="2" height="2" fill="#dc2626"/></svg>`,
    thruster: `<svg viewBox="0 0 16 16" shape-rendering="crispEdges"><rect x="5" y="2" width="6" height="5" fill="#94a3b8"/><rect x="4" y="6" width="8" height="3" fill="#475569"/><rect x="5" y="9" width="6" height="3" fill="#f97316"/><rect x="6" y="10" width="4" height="4" fill="#fde047"/><rect x="7" y="12" width="2" height="3" fill="#ffffff"/></svg>`,
    aerodynamics: `<svg viewBox="0 0 16 16" shape-rendering="crispEdges"><rect x="7" y="1" width="2" height="3" fill="#38bdf8"/><rect x="6" y="4" width="4" height="3" fill="#e2e8f0"/><rect x="5" y="7" width="6" height="4" fill="#cbd5e1"/><rect x="3" y="11" width="10" height="3" fill="#475569"/><rect x="7" y="5" width="2" height="6" fill="#38bdf8"/></svg>`,
    stages: `<svg viewBox="0 0 16 16" shape-rendering="crispEdges"><rect x="6" y="1" width="4" height="4" fill="#ef4444"/><rect x="5" y="5" width="6" height="3" fill="#f8fafc"/><rect x="5" y="9" width="6" height="3" fill="#f59e0b"/><rect x="4" y="13" width="8" height="2" fill="#64748b"/><rect x="7" y="8" width="2" height="1" fill="#fde047"/></svg>`,
    guidance: `<svg viewBox="0 0 16 16" shape-rendering="crispEdges"><rect x="7" y="1" width="2" height="4" fill="#4ade80"/><rect x="7" y="11" width="2" height="4" fill="#4ade80"/><rect x="1" y="7" width="4" height="2" fill="#4ade80"/><rect x="11" y="7" width="4" height="2" fill="#4ade80"/><rect x="4" y="4" width="8" height="1" fill="#22c55e"/><rect x="4" y="11" width="8" height="1" fill="#22c55e"/><rect x="4" y="4" width="1" height="8" fill="#22c55e"/><rect x="11" y="4" width="1" height="8" fill="#22c55e"/><rect x="7" y="7" width="2" height="2" fill="#ef4444"/></svg>`,
    flares: `<svg viewBox="0 0 16 16" shape-rendering="crispEdges"><rect x="3" y="3" width="4" height="4" fill="#fde047"/><rect x="4" y="4" width="2" height="2" fill="#ffffff"/><rect x="9" y="5" width="4" height="4" fill="#f97316"/><rect x="10" y="6" width="2" height="2" fill="#fef08a"/><rect x="4" y="9" width="5" height="5" fill="#fde047"/><rect x="5" y="10" width="3" height="3" fill="#ffffff"/></svg>`,
    glideWings: `<svg viewBox="0 0 16 16" shape-rendering="crispEdges"><rect x="6" y="3" width="4" height="10" fill="#e2e8f0"/><rect x="7" y="1" width="2" height="2" fill="#ef4444"/><rect x="1" y="7" width="5" height="4" fill="#38bdf8"/><rect x="10" y="7" width="5" height="4" fill="#38bdf8"/><rect x="2" y="9" width="4" height="2" fill="#0284c7"/><rect x="10" y="9" width="4" height="2" fill="#0284c7"/></svg>`,
    skipHull: `<svg viewBox="0 0 16 16" shape-rendering="crispEdges"><rect x="1" y="12" width="14" height="2" fill="#78716c"/><rect x="2" y="8" width="3" height="3" fill="#94a3b8"/><rect x="6" y="4" width="4" height="4" fill="#fde047"/><rect x="11" y="7" width="4" height="4" fill="#ef4444"/><rect x="5" y="10" width="2" height="2" fill="#f97316"/></svg>`,
    overclockCap: `<svg viewBox="0 0 16 16" shape-rendering="crispEdges"><rect x="3" y="2" width="10" height="12" fill="#0c4a6e"/><rect x="4" y="3" width="8" height="10" fill="#0284c7"/><rect x="8" y="4" width="3" height="3" fill="#fde047"/><rect x="5" y="7" width="6" height="2" fill="#ffffff"/><rect x="6" y="9" width="3" height="3" fill="#fde047"/></svg>`,
    laserDesignator: `<svg viewBox="0 0 16 16" shape-rendering="crispEdges"><rect x="4" y="1" width="8" height="4" fill="#64748b"/><rect x="6" y="2" width="4" height="2" fill="#38bdf8"/><rect x="7" y="5" width="2" height="9" fill="#ef4444"/><rect x="7" y="5" width="1" height="9" fill="#fca5a5"/><rect x="4" y="12" width="8" height="2" fill="#fde047"/></svg>`,
    seismicCharge: `<svg viewBox="0 0 16 16" shape-rendering="crispEdges"><rect x="1" y="10" width="14" height="4" fill="#7c5d3a"/><rect x="4" y="9" width="8" height="2" fill="#eab308"/><rect x="6" y="5" width="4" height="5" fill="#f97316"/><rect x="2" y="11" width="3" height="2" fill="#fde047"/><rect x="11" y="11" width="3" height="2" fill="#fde047"/></svg>`,
    scrapSiphon: `<svg viewBox="0 0 16 16" shape-rendering="crispEdges"><rect x="3" y="3" width="3" height="8" fill="#dc2626"/><rect x="10" y="3" width="3" height="8" fill="#dc2626"/><rect x="3" y="9" width="10" height="4" fill="#dc2626"/><rect x="3" y="3" width="3" height="2" fill="#cbd5e1"/><rect x="10" y="3" width="3" height="2" fill="#cbd5e1"/><rect x="6" y="5" width="4" height="3" fill="#fde047"/></svg>`,
    launchRail: `<svg viewBox="0 0 16 16" shape-rendering="crispEdges"><rect x="2" y="12" width="12" height="3" fill="#64748b"/><rect x="3" y="9" width="4" height="3" fill="#94a3b8"/><rect x="6" y="7" width="4" height="3" fill="#f59e0b"/><rect x="9" y="4" width="4" height="3" fill="#f59e0b"/><rect x="11" y="2" width="3" height="3" fill="#fde047"/></svg>`,
    railAssist: `<svg viewBox="0 0 16 16" shape-rendering="crispEdges"><rect x="8" y="1" width="3" height="3" fill="#38bdf8"/><rect x="6" y="4" width="4" height="3" fill="#7dd3fc"/><rect x="4" y="7" width="8" height="2" fill="#ffffff"/><rect x="6" y="9" width="4" height="3" fill="#38bdf8"/><rect x="5" y="12" width="3" height="3" fill="#0284c7"/></svg>`,
    autoloader: `<svg viewBox="0 0 16 16" shape-rendering="crispEdges"><rect x="6" y="2" width="4" height="12" fill="#94a3b8"/><rect x="2" y="6" width="12" height="4" fill="#94a3b8"/><rect x="4" y="4" width="8" height="8" fill="#cbd5e1"/><rect x="6" y="6" width="4" height="4" fill="#0f172a"/><rect x="7" y="7" width="2" height="2" fill="#f59e0b"/></svg>`,
    contracts: `<svg viewBox="0 0 16 16" shape-rendering="crispEdges"><rect x="4" y="12" width="8" height="2" fill="#64748b"/><rect x="7" y="9" width="2" height="3" fill="#94a3b8"/><rect x="4" y="4" width="8" height="5" fill="#38bdf8"/><rect x="5" y="5" width="6" height="3" fill="#0ea5e9"/><rect x="9" y="2" width="4" height="2" fill="#fde047"/></svg>`,
    salvoRack: `<svg viewBox="0 0 16 16" shape-rendering="crispEdges"><rect x="2" y="3" width="3" height="10" fill="#e2e8f0"/><rect x="2" y="2" width="3" height="2" fill="#ef4444"/><rect x="6" y="3" width="4" height="10" fill="#e2e8f0"/><rect x="6" y="2" width="4" height="2" fill="#ef4444"/><rect x="11" y="3" width="3" height="10" fill="#e2e8f0"/><rect x="11" y="2" width="3" height="2" fill="#ef4444"/><rect x="1" y="11" width="14" height="3" fill="#f59e0b"/></svg>`,
    warheadYield: `<svg viewBox="0 0 16 16" shape-rendering="crispEdges"><rect x="6" y="2" width="4" height="3" fill="#ef4444"/><rect x="4" y="5" width="8" height="6" fill="#475569"/><rect x="5" y="6" width="6" height="4" fill="#f59e0b"/><rect x="3" y="11" width="10" height="3" fill="#dc2626"/></svg>`,
    blastRadius: `<svg viewBox="0 0 16 16" shape-rendering="crispEdges"><rect x="5" y="2" width="6" height="12" fill="#f97316"/><rect x="2" y="5" width="12" height="6" fill="#f97316"/><rect x="4" y="4" width="8" height="8" fill="#fde047"/><rect x="6" y="6" width="4" height="4" fill="#ffffff"/></svg>`,
    thermobaric: `<svg viewBox="0 0 16 16" shape-rendering="crispEdges"><rect x="9" y="2" width="5" height="5" fill="#f97316"/><rect x="6" y="5" width="6" height="6" fill="#ef4444"/><rect x="3" y="8" width="6" height="6" fill="#fde047"/><rect x="4" y="9" width="4" height="4" fill="#ffffff"/></svg>`,
    cluster: `<svg viewBox="0 0 16 16" shape-rendering="crispEdges"><rect x="2" y="3" width="4" height="4" fill="#ef4444"/><rect x="10" y="3" width="4" height="4" fill="#ef4444"/><rect x="6" y="7" width="4" height="4" fill="#f97316"/><rect x="2" y="10" width="4" height="4" fill="#fde047"/><rect x="10" y="10" width="4" height="4" fill="#fde047"/></svg>`,
    tacticalCore: `<svg viewBox="0 0 16 16" shape-rendering="crispEdges"><rect x="4" y="2" width="8" height="12" fill="#7e22ce"/><rect x="2" y="4" width="12" height="8" fill="#9333ea"/><rect x="5" y="5" width="6" height="6" fill="#c084fc"/><rect x="7" y="7" width="2" height="2" fill="#ffffff"/></svg>`,
    nukeSilo: `<svg viewBox="0 0 16 16" shape-rendering="crispEdges"><rect x="2" y="2" width="12" height="12" fill="#1a2e05"/><rect x="3" y="3" width="10" height="10" fill="#eab308"/><rect x="6" y="4" width="4" height="3" fill="#090d16"/><rect x="4" y="9" width="3" height="3" fill="#090d16"/><rect x="9" y="9" width="3" height="3" fill="#090d16"/><rect x="7" y="7" width="2" height="2" fill="#84cc16"/></svg>`,
  };

  class UIController {
    constructor(handlers) {
      this.handlers = handlers;
      this.activeTab = 'missile';
      this.upgradeCards = new Map();

      // Cache DOM elements
      this.el = {
        money: document.getElementById('hud-money'),
        bestDist: document.getElementById('hud-best-dist'),
        launches: document.getElementById('hud-launches'),
        patentsPill: document.getElementById('hud-patents-pill'),
        patents: document.getElementById('hud-patents'),
        btnSpeed: document.getElementById('btn-speed'),
        btnMilestones: document.getElementById('btn-milestones'),
        btnMusic: document.getElementById('btn-music'),
        btnMute: document.getElementById('btn-mute'),
        btnSettings: document.getElementById('btn-settings'),

        teleDist: document.getElementById('tele-dist'),
        teleAlt: document.getElementById('tele-alt'),
        teleVel: document.getElementById('tele-vel'),
        teleStage: document.getElementById('tele-stage'),
        teleFuelFill: document.getElementById('tele-fuel-fill'),
        teleWeather: document.getElementById('tele-weather'),
        weatherName: document.getElementById('weather-name'),
        weatherWind: document.getElementById('weather-wind'),
        bossRadar: document.getElementById('boss-radar'),
        bossRadarName: document.getElementById('boss-radar-name'),
        bossRadarDist: document.getElementById('boss-radar-dist'),
        bossRadarHp: document.getElementById('boss-radar-hp'),
        bossRadarFill: document.getElementById('boss-radar-fill'),
        btnBossPrev: document.getElementById('btn-boss-prev'),
        btnBossNext: document.getElementById('btn-boss-next'),
        btnBossLock: document.getElementById('btn-boss-lock'),

        strikeCard: document.getElementById('strike-card'),
        strikeTotal: document.getElementById('strike-total'),
        strikeDist: document.getElementById('strike-dist'),
        strikeMult: document.getElementById('strike-mult'),
        strikeDistPay: document.getElementById('strike-dist-pay'),
        strikeDmg: document.getElementById('strike-dmg'),
        strikeDmgPay: document.getElementById('strike-dmg-pay'),
        strikeTargets: document.getElementById('strike-targets'),
        strikeTargetPay: document.getElementById('strike-target-pay'),
        strikeTargetsRow: document.getElementById('strike-targets-row'),

        toastContainer: document.getElementById('toast-container'),

        btnFire: document.getElementById('btn-fire'),
        fireProgress: document.getElementById('fire-progress'),
        fireLabel: document.getElementById('fire-label'),
        angleSlider: document.getElementById('angle-slider'),
        angleVal: document.getElementById('angle-val'),
        estRange: document.getElementById('est-range'),
        throttleSlider: document.getElementById('throttle-slider'),
        throttleVal: document.getElementById('throttle-val'),
        ammoSelector: document.getElementById('ammo-selector'),
        btnNuke: document.getElementById('btn-nuke'),
        nukeProgress: document.getElementById('nuke-progress'),
        nukeLabel: document.getElementById('nuke-label'),
        btnAuto: document.getElementById('btn-auto'),
        autoLabel: document.getElementById('auto-label'),
        autoSub: document.getElementById('auto-sub'),

        tabButtons: Array.from(document.querySelectorAll('.tab-btn')),
        dotMissile: document.getElementById('dot-missile'),
        dotLauncher: document.getElementById('dot-launcher'),
        dotExplosive: document.getElementById('dot-explosive'),
        specsStrip: document.getElementById('specs-strip'),
        btnAutoBuy: document.getElementById('btn-autobuy'),
        contractTitle: document.getElementById('contract-title'),
        contractReward: document.getElementById('contract-reward'),
        contractDesc: document.getElementById('contract-desc'),
        contractFill: document.getElementById('contract-fill'),
        contractPct: document.getElementById('contract-pct'),
        upgradeList: document.getElementById('upgrade-list'),

        prestigeSub: document.getElementById('prestige-sub'),
        btnTechTree: document.getElementById('btn-tech-tree'),
        btnPrestige: document.getElementById('btn-prestige'),

        modalMilestones: document.getElementById('modal-milestones'),
        milestonesList: document.getElementById('milestones-list'),
        modalTechTree: document.getElementById('modal-techtree'),
        techPatentsAvail: document.getElementById('tech-patents-avail'),
        techPassiveInfo: document.getElementById('tech-passive-info'),
        techList: document.getElementById('tech-list'),
        modalSettings: document.getElementById('modal-settings'),
        settingsStats: document.getElementById('settings-stats'),
        hofList: document.getElementById('hof-list'),
        btnSaveNow: document.getElementById('btn-save-now'),
        btnResetSave: document.getElementById('btn-reset-save'),
      };

      this._bindEvents();
      this._renderAmmoSelector();
      this._renderUpgradeListStructure();
    }

    _renderAmmoSelector() {
      const wrap = this.el.ammoSelector;
      if (!wrap) return;
      wrap.innerHTML = '';
      this.ammoButtons = new Map();
      for (const a of SSM.AMMO_TYPES) {
        const btn = document.createElement('button');
        btn.className = 'btn-ammo';
        btn.style.setProperty('--ammo-col', a.color);
        btn.textContent = a.name;
        btn.addEventListener('click', () => this.handlers.onSelectAmmo(a.id));
        wrap.appendChild(btn);
        this.ammoButtons.set(a.id, btn);
      }
    }

    _bindEvents() {
      this.el.btnFire.addEventListener('click', () => this.handlers.onFire());

      this.el.angleSlider.addEventListener('input', (e) => {
        const val = parseInt(e.target.value, 10);
        this.handlers.onAngleChange(val);
      });

      this.el.throttleSlider.addEventListener('input', (e) => {
        const val = parseInt(e.target.value, 10);
        this.handlers.onThrottleChange(val);
      });

      this.el.btnBossPrev.addEventListener('click', () => this.handlers.onCycleBoss(-1));
      this.el.btnBossNext.addEventListener('click', () => this.handlers.onCycleBoss(1));
      this.el.btnBossLock.addEventListener('click', () => this.handlers.onToggleBossLock());
      this.el.btnNuke.addEventListener('click', () => this.handlers.onToggleNuke());

      this.el.btnAuto.addEventListener('click', () => this.handlers.onToggleAuto());
      this.el.btnAutoBuy.addEventListener('click', () => this.handlers.onToggleAutoBuy());
      this.el.btnSpeed.addEventListener('click', () => this.handlers.onCycleSpeed());
      this.el.btnMusic.addEventListener('click', () => this.handlers.onToggleMusic());
      this.el.btnMute.addEventListener('click', () => this.handlers.onToggleMute());
      this.el.btnPrestige.addEventListener('click', () => this.handlers.onPrestige());

      const openTech = () => {
        this.handlers.onOpenTechTree();
        this.el.modalTechTree.classList.remove('hidden');
      };
      this.el.btnTechTree.addEventListener('click', openTech);
      this.el.patentsPill.addEventListener('click', openTech);

      this.el.tabButtons.forEach((btn) => {
        btn.addEventListener('click', () => {
          this.setTab(btn.dataset.tab);
        });
      });

      this.el.btnMilestones.addEventListener('click', () => {
        this.handlers.onOpenMilestones();
        this.el.modalMilestones.classList.remove('hidden');
      });

      this.el.btnSettings.addEventListener('click', () => {
        this.handlers.onOpenSettings();
        this.el.modalSettings.classList.remove('hidden');
      });

      document.querySelectorAll('[data-close]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.getAttribute('data-close');
          document.getElementById(id).classList.add('hidden');
        });
      });

      [this.el.modalMilestones, this.el.modalSettings, this.el.modalTechTree].forEach((backdrop) => {
        backdrop.addEventListener('click', (e) => {
          if (e.target === backdrop) backdrop.classList.add('hidden');
        });
      });

      this.el.btnSaveNow.addEventListener('click', () => {
        this.handlers.onManualSave();
        this.showToast('PROGRESS SAVED LOCALLY!');
      });

      this.el.btnResetSave.addEventListener('click', () => {
        if (window.confirm('Hard reset ALL progress including Research Patents?')) {
          this.handlers.onHardReset();
          this.el.modalSettings.classList.add('hidden');
        }
      });
    }

    setTab(tab) {
      this.activeTab = tab;
      this.el.tabButtons.forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.tab === tab);
      });
      this._renderUpgradeListStructure();
      this.handlers.onRequestRefresh();
    }

    _renderUpgradeListStructure() {
      const list = this.el.upgradeList;
      list.innerHTML = '';
      this.upgradeCards.clear();

      const items = SSM.UPGRADES.filter((u) => u.category === this.activeTab);
      for (const def of items) {
        const iconHtml = PIXEL_ICONS[def.id] || def.icon;
        const card = document.createElement('div');
        card.className = 'upgrade-card';
        card.innerHTML = `
          <div class="upg-top">
            <div class="upg-title-wrap">
              <div class="upg-icon">${iconHtml}</div>
              <div class="upg-name">${def.name}</div>
            </div>
            <div class="upg-level" data-role="level">LV 0/${def.maxLevel}</div>
          </div>
          <p class="upg-desc">${def.description}</p>
          <div class="upg-bottom">
            <div class="upg-effect" data-role="effect"></div>
            <div class="upg-actions">
              <button class="btn-buy-max hidden" data-role="buy-max">MAX</button>
              <button class="btn-buy" data-role="buy">$0</button>
            </div>
          </div>
        `;

        const buyBtn = card.querySelector('[data-role="buy"]');
        const maxBtn = card.querySelector('[data-role="buy-max"]');
        buyBtn.addEventListener('click', () => this.handlers.onBuyUpgrade(def.id, false));
        maxBtn.addEventListener('click', () => this.handlers.onBuyUpgrade(def.id, true));

        list.appendChild(card);
        this.upgradeCards.set(def.id, {
          card,
          level: card.querySelector('[data-role="level"]'),
          effect: card.querySelector('[data-role="effect"]'),
          buyBtn,
          maxBtn,
        });
      }
    }

    showToast(message) {
      const el = document.createElement('div');
      el.className = 'toast';
      el.textContent = message;
      this.el.toastContainer.appendChild(el);
      setTimeout(() => {
        el.style.opacity = '0';
        el.style.transition = 'opacity 0.35s';
        setTimeout(() => el.remove(), 360);
      }, 2800);
    }

    updateAll(state, stats, sim, estimatedDistance, targetingInfo = {}) {
      // Top bar stats
      this.el.money.textContent = SSM.formatMoney(state.money);
      this.el.bestDist.textContent = SSM.formatDistance(state.bestDistance);
      this.el.launches.textContent = SSM.formatNumber(state.launches);

      if (
        state.patents > 0 ||
        (state.totalPatentsEarned || 0) > 0 ||
        state.bestDistance >= SSM.getPrestigeRequirement(state)
      ) {
        this.el.patentsPill.classList.remove('hidden');
        const payPct = Math.round((stats.prestigePayMult - 1) * 100);
        this.el.patents.textContent = `${state.patents} (+${payPct}%)`;
      } else {
        this.el.patentsPill.classList.add('hidden');
      }

      // Weather badge in telemetry HUD
      if (stats.weatherDef) {
        this.el.weatherName.textContent = stats.weatherDef.short;
        this.el.weatherName.style.color = stats.weatherDef.color;
        const wSign = stats.windSpeed > 0 ? '+' : '';
        this.el.weatherWind.textContent = `${wSign}${stats.windSpeed} M/S`;
        this.el.weatherWind.style.color = stats.weatherDef.color;
        this.el.teleWeather.title = `${stats.weatherDef.name}: ${stats.weatherDef.desc}`;
      }

      // Interactive Boss Fortress Radar & Target Lock Panel
      const focusedBoss = targetingInfo.focusedBoss || sim.rangeTargets.getNextUndefeatedBoss();
      const canReachFocused = !!targetingInfo.focusedBossReachable;
      const isLockedOnFocused = !!(focusedBoss && state.lockedBossId === focusedBoss.id);
      const undefeatedCount = sim.rangeTargets.bosses.filter((b) => !b.destroyed).length;

      if (focusedBoss) {
        this.el.bossRadar.classList.remove('hidden');
        this.el.bossRadar.classList.toggle('locked', isLockedOnFocused);
        this.el.bossRadarName.textContent = `${focusedBoss.name}${focusedBoss.shieldActive ? ' [SHIELD]' : ''}`;
        this.el.bossRadarDist.textContent = SSM.formatDistance(focusedBoss.x).toUpperCase();
        this.el.bossRadarHp.textContent = `${SSM.formatNumber(focusedBoss.hp)}/${SSM.formatNumber(focusedBoss.maxHp)}`;
        const bFrac = Math.max(0, Math.min(100, (focusedBoss.hp / Math.max(1, focusedBoss.maxHp)) * 100));
        this.el.bossRadarFill.style.width = `${bFrac.toFixed(1)}%`;
        this.el.bossRadarFill.classList.toggle('shielded', !!focusedBoss.shieldActive);

        this.el.btnBossPrev.style.visibility = undefeatedCount > 1 ? 'visible' : 'hidden';
        this.el.btnBossNext.style.visibility = undefeatedCount > 1 ? 'visible' : 'hidden';

        this.el.btnBossLock.classList.toggle('locked', isLockedOnFocused);
        if (isLockedOnFocused) {
          this.el.btnBossLock.disabled = false;
          this.el.btnBossLock.textContent = 'LOCKED (X)';
        } else if (canReachFocused) {
          this.el.btnBossLock.disabled = false;
          this.el.btnBossLock.textContent = 'LOCK BOSS';
        } else {
          this.el.btnBossLock.disabled = true;
          this.el.btnBossLock.textContent = `NEED ${SSM.formatDistance(focusedBoss.x).toUpperCase()}`;
        }
      } else {
        this.el.bossRadar.classList.add('hidden');
      }

      // Ammo selector buttons & Tactical Nuke cooldown button
      if (this.ammoButtons) {
        for (const a of SSM.AMMO_TYPES) {
          const btn = this.ammoButtons.get(a.id);
          if (!btn) continue;
          const unlocked = a.isUnlocked(state);
          btn.disabled = !unlocked;
          btn.classList.toggle(
            'active',
            !stats.isNukeArmed && stats.ammoDef && stats.ammoDef.id === a.id
          );
          btn.title = unlocked ? `${a.fullName}: ${a.desc}` : `LOCKED — Unlock at ${a.unlockText}`;
        }
      }

      const nukeCd = Math.max(0, state.nukeCooldownRemaining || 0);
      const nukeMax = Math.max(1, stats.nukeCooldownMax || 90);
      if (nukeCd > 0) {
        this.el.btnNuke.disabled = true;
        this.el.btnNuke.classList.remove('armed');
        const pct = Math.max(0, Math.min(100, (1 - nukeCd / nukeMax) * 100));
        this.el.nukeProgress.style.width = `${pct.toFixed(1)}%`;
        this.el.nukeLabel.textContent = `NUKE ${Math.ceil(nukeCd)}S`;
        this.el.btnNuke.title = `Re-arming Tactical Nuke (${Math.ceil(nukeCd)}s left). Upgrade Nuke Enrichment to shorten cooldown!`;
      } else if (stats.isNukeArmed) {
        this.el.btnNuke.disabled = false;
        this.el.btnNuke.classList.add('armed');
        this.el.nukeProgress.style.width = '100%';
        this.el.nukeLabel.textContent = 'NUKE ARMED!';
        this.el.btnNuke.title = `Tactical Nuke ARMED (${stats.nukeYieldMult.toFixed(1)}x yield, 2.75x blast)! Click to disarm.`;
      } else {
        this.el.btnNuke.disabled = false;
        this.el.btnNuke.classList.remove('armed');
        this.el.nukeProgress.style.width = '0%';
        this.el.nukeLabel.textContent = 'ARM NUKE';
        this.el.btnNuke.title = `Arm Tactical Nuke (${stats.nukeYieldMult.toFixed(1)}x yield, 2.75x blast, ${nukeMax}s cooldown). Key: N`;
      }

      // Active Tactical Contract Strip
      if (state.activeContract) {
        const c = state.activeContract;
        const pct = Math.max(0, Math.min(100, (c.progress / Math.max(1, c.goal)) * 100));
        this.el.contractTitle.textContent = `MISSION: ${c.title}`;
        this.el.contractReward.textContent = `+${SSM.formatMoney(c.reward)}`;
        this.el.contractDesc.textContent = c.desc;
        this.el.contractFill.style.width = `${pct.toFixed(1)}%`;
        const progTxt =
          c.type === 'range'
            ? `${SSM.formatDistance(c.progress)}/${SSM.formatDistance(c.goal)}`
            : `${SSM.formatNumber(c.progress)}/${SSM.formatNumber(c.goal)}`;
        this.el.contractPct.textContent = progTxt;
      }

      // Tech Tree button glow if player has unspent patents
      this.el.btnTechTree.classList.toggle('has-patents', (state.patents || 0) > 0);
      this.el.btnTechTree.textContent =
        (state.patents || 0) > 0 ? `TECH (${state.patents})` : 'TECH';

      this.el.btnSpeed.textContent = `${state.simSpeed}x`;
      this.el.btnSpeed.classList.toggle('active-speed', state.simSpeed > 1);
      this.el.btnMusic.textContent = state.musicEnabled ? 'BGM ON' : 'BGM OFF';
      this.el.btnMusic.classList.toggle('active-music', !!state.musicEnabled);
      this.el.btnMute.textContent = state.muted ? 'SFX OFF' : 'SFX ON';

      // R&D Auto-Buyer toggle button
      if (stats.hasAutoBuyer) {
        this.el.btnAutoBuy.classList.remove('hidden');
        this.el.btnAutoBuy.classList.toggle('active', !!state.autoBuy);
        this.el.btnAutoBuy.textContent = state.autoBuy ? 'AUTO-BUY: ON' : 'AUTO-BUY: OFF';
      } else {
        this.el.btnAutoBuy.classList.add('hidden');
      }

      // Angle & Throttle controls (reflect locked boss firing solution when active)
      const activeSol = targetingInfo.activeBossSolution;
      if (activeSol) {
        this.el.angleSlider.value = activeSol.angleDeg;
        this.el.angleVal.textContent = `${activeSol.angleDeg}°`;
        this.el.estRange.textContent = SSM.formatDistance(activeSol.targetX);
        this.el.throttleSlider.value = activeSol.throttlePct;
        this.el.throttleVal.innerHTML = `<strong>${activeSol.throttlePct}%</strong> · LOCK`;
      } else {
        this.el.angleSlider.value = state.launchAngle;
        this.el.angleVal.textContent = `${state.launchAngle}°`;
        this.el.estRange.textContent = SSM.formatDistance(estimatedDistance);
        const thr = state.throttle || 100;
        this.el.throttleSlider.value = thr;
        this.el.throttleVal.innerHTML =
          thr >= 100 ? `<strong>100%</strong> · MAX` : `<strong>${thr}%</strong> · TRIM`;
      }

      // Auto-launch toggle
      if (stats.autoLaunchUnlocked) {
        this.el.btnAuto.disabled = false;
        this.el.btnAuto.classList.toggle('active', state.autoLaunch);
        this.el.autoLabel.textContent = state.autoLaunch ? 'AUTO: ON' : 'AUTO: OFF';
        this.el.autoSub.textContent = `RELOAD ${stats.reloadTime.toFixed(2)}S`;
      } else {
        this.el.btnAuto.disabled = true;
        this.el.btnAuto.classList.remove('active');
        this.el.autoLabel.textContent = 'AUTO: LOCKED';
        this.el.autoSub.textContent = 'AUTO-LOADER LV 1';
      }

      // Fire button state
      this.el.btnFire.classList.toggle('nuke-ready', sim.phase === 'ready' && !!stats.isNukeArmed);
      if (sim.phase === 'ready') {
        this.el.btnFire.disabled = false;
        if (stats.isNukeArmed) {
          this.el.fireLabel.textContent = 'LAUNCH NUKE!';
        } else {
          this.el.fireLabel.textContent =
            stats.salvoCount > 1 ? `FIRE SALVO x${stats.salvoCount}` : 'FIRE MISSILE';
        }
        this.el.fireProgress.style.width = '0%';
      } else if (sim.phase === 'flying') {
        this.el.btnFire.disabled = true;
        this.el.fireLabel.textContent = 'IN FLIGHT...';
        this.el.fireProgress.style.width = '100%';
      } else if (sim.phase === 'impact_hold') {
        this.el.btnFire.disabled = true;
        this.el.fireLabel.textContent = 'TARGET IMPACT!';
        this.el.fireProgress.style.width = '100%';
      } else if (sim.phase === 'reloading') {
        this.el.btnFire.disabled = true;
        const pct = Math.max(
          0,
          Math.min(100, (1 - sim.phaseTimer / Math.max(0.05, sim.reloadDuration)) * 100)
        );
        this.el.fireLabel.textContent = `RELOAD ${sim.phaseTimer.toFixed(1)}S`;
        this.el.fireProgress.style.width = `${pct.toFixed(1)}%`;
      }

      // Live telemetry
      if (sim.phase === 'flying' && sim.leadMissile) {
        const m = sim.leadMissile;
        const spd = Math.hypot(m.vx, m.vy);
        this.el.teleDist.textContent = SSM.formatDistance(m.x);
        this.el.teleAlt.textContent = SSM.formatDistance(m.y);
        this.el.teleVel.textContent = SSM.formatSpeed(spd);
        this.el.teleStage.textContent = `${m.currentStage}/${m.totalStages}`;
        const fuelPct = m.burning
          ? Math.max(0, Math.min(100, (m.stageBurnRemaining / stats.burnTimePerStage) * 100))
          : 0;
        this.el.teleFuelFill.style.width = `${fuelPct.toFixed(1)}%`;
      } else {
        this.el.teleDist.textContent =
          sim.phase === 'impact_hold' ? SSM.formatDistance(sim.lastImpactX) : '0 m';
        this.el.teleAlt.textContent = '0 m';
        this.el.teleVel.textContent = '0 m/s';
        this.el.teleStage.textContent = `1/${stats.stages}`;
        this.el.teleFuelFill.style.width = sim.phase === 'ready' ? '100%' : '0%';
      }

      // Last Strike Card
      if (state.lastLaunch) {
        const L = state.lastLaunch;
        this.el.strikeCard.classList.remove('hidden');
        this.el.strikeTotal.textContent = `+${SSM.formatMoney(L.totalPay)}`;
        this.el.strikeDist.textContent = SSM.formatDistance(L.distance);
        this.el.strikeMult.textContent = `${L.rangeMultiplier.toFixed(1)}x`;
        this.el.strikeDistPay.textContent = `+${SSM.formatMoney(L.distancePay)}`;
        this.el.strikeDmg.textContent = SSM.formatNumber(L.damage);
        this.el.strikeDmgPay.textContent = `+${SSM.formatMoney(L.damagePay)}`;
        this.el.strikeTargets.textContent = `${L.targetsDestroyed}`;
        this.el.strikeTargetPay.textContent = `+${SSM.formatMoney(L.targetPay)}`;
        this.el.strikeTargetsRow.style.opacity = L.targetsDestroyed > 0 ? '1' : '0.55';
      } else {
        this.el.strikeCard.classList.add('hidden');
      }

      // Category specs strip
      this._updateSpecsStrip(stats);

      // Update upgrade cards + affordability dots across all 3 tabs
      const tabAffordable = { missile: false, launcher: false, explosive: false };
      for (const def of SSM.UPGRADES) {
        const lvl = state.levels[def.id] || 0;
        const isMax = lvl >= def.maxLevel;
        const cost = isMax ? Infinity : SSM.getUpgradeCost(def, lvl);
        const canAfford = !isMax && state.money >= cost;
        if (canAfford) tabAffordable[def.category] = true;

        const refs = this.upgradeCards.get(def.id);
        if (!refs) continue;

        refs.level.textContent = isMax ? `MAX ${lvl}` : `LV ${lvl}/${def.maxLevel}`;
        refs.card.classList.toggle('affordable', canAfford);

        const curEff = def.effectSummary(lvl);
        if (isMax) {
          refs.effect.innerHTML = `<span>${curEff}</span>`;
          refs.buyBtn.textContent = 'MAXED';
          refs.buyBtn.disabled = true;
          refs.maxBtn.classList.add('hidden');
        } else {
          const nextEff = def.effectSummary(lvl + 1);
          refs.effect.innerHTML = `${curEff} -> <span class="next-val">${nextEff}</span>`;
          refs.buyBtn.textContent = SSM.formatMoney(cost);
          refs.buyBtn.disabled = !canAfford;

          // Show Buy Max button when player can afford at least 2 levels
          const secondCost = lvl + 1 < def.maxLevel ? SSM.getUpgradeCost(def, lvl + 1) : Infinity;
          if (state.money >= cost + secondCost) {
            refs.maxBtn.classList.remove('hidden');
          } else {
            refs.maxBtn.classList.add('hidden');
          }
        }
      }

      this.el.dotMissile.classList.toggle('hidden', !tabAffordable.missile);
      this.el.dotLauncher.classList.toggle('hidden', !tabAffordable.launcher);
      this.el.dotExplosive.classList.toggle('hidden', !tabAffordable.explosive);

      // Prestige bar (escalating range target per R&D generation)
      const pending = SSM.calculatePendingPatents(state);
      const reqDist = SSM.getPrestigeRequirement(state);
      const genNum = (state.prestigeCount || 0) + 1;
      if (pending > 0) {
        const nextReq = Math.round(reqDist * 2.4);
        this.el.prestigeSub.textContent = `GEN ${genNum} READY: +${pending} PATENTS (NEXT: ${SSM.formatDistance(nextReq).toUpperCase()})`;
        this.el.btnPrestige.disabled = false;
        this.el.btnPrestige.textContent = `CLAIM +${pending}`;
      } else {
        const pct = Math.min(100, Math.floor((state.bestDistance / reqDist) * 100));
        this.el.prestigeSub.textContent = `GEN ${genNum} GOAL: ${SSM.formatDistance(reqDist).toUpperCase()} (${pct}%)`;
        this.el.btnPrestige.disabled = true;
        this.el.btnPrestige.textContent = 'LOCKED';
      }
    }

    _updateSpecsStrip(stats) {
      let chips = [];
      if (this.activeTab === 'missile') {
        chips = [
          `THRUST <strong>${SSM.formatNumber(stats.thrustForce)}N</strong>`,
          `BURN <strong>${stats.burnTimePerStage.toFixed(1)}S</strong>`,
          `STAGES <strong>${stats.stages}</strong>`,
          `MK.<strong>${stats.missileTier + 1}</strong>`,
        ];
      } else if (this.activeTab === 'launcher') {
        chips = [
          `KICK <strong>${Math.round(stats.launchSpeed)}M/S</strong>`,
          `SALVO <strong>x${stats.salvoCount}</strong>`,
          `PAY <strong>${stats.contractMult.toFixed(2)}x</strong>`,
          `MK.<strong>${stats.launcherTier + 1}</strong>`,
        ];
      } else {
        chips = [
          `YIELD <strong>${SSM.formatNumber(stats.warheadDamage)}</strong>`,
          `BLAST <strong>${Math.round(stats.blastRadius)}M</strong>`,
          `CLSTR <strong>${stats.clusterCount}</strong>`,
          `MK.<strong>${stats.warheadTier + 1}</strong>`,
        ];
      }
      this.el.specsStrip.innerHTML = chips.map((c) => `<span class="spec-chip">${c}</span>`).join('');
    }

    renderMilestonesModal(state) {
      this.el.milestonesList.innerHTML = SSM.MILESTONES.map((ms) => {
        const claimed = !!state.claimedMilestones[ms.id];
        return `
          <div class="milestone-row ${claimed ? 'claimed' : ''}">
            <div>
              <div class="ms-name">${claimed ? '[DONE] ' : ''}${ms.title}</div>
              <div class="ms-dist">REACH ${ms.label}</div>
            </div>
            <div class="ms-reward">${claimed ? 'CLAIMED' : '+' + SSM.formatMoney(ms.reward)}</div>
          </div>
        `;
      }).join('');
    }

    renderTechTreeModal(state, stats) {
      this.el.techPatentsAvail.textContent = `${state.patents || 0}`;
      const payPct = Math.round((stats.prestigePayMult - 1) * 100);
      const thrustPct = Math.round((stats.prestigeThrustMult - 1) * 100);
      this.el.techPassiveInfo.textContent = `LIFETIME BONUS: +${payPct}% PAY · +${thrustPct}% THRUST`;

      const list = this.el.techList;
      list.innerHTML = '';
      for (const def of SSM.TECH_TREE) {
        const lvl = (state.techLevels && state.techLevels[def.id]) || 0;
        const isMax = lvl >= def.maxLevel;
        const cost = isMax ? 0 : SSM.getTechCost(def, lvl);
        const canAfford = !isMax && (state.patents || 0) >= cost;

        const node = document.createElement('div');
        node.className = `tech-node ${isMax ? 'maxed' : canAfford ? 'affordable' : ''}`;
        node.innerHTML = `
          <div>
            <div class="tech-top">
              <div class="tech-name">${def.name}</div>
              <div class="tech-lvl">${isMax ? 'MAX' : `LV ${lvl}/${def.maxLevel}`}</div>
            </div>
            <p class="tech-desc">${def.desc}</p>
          </div>
          <div class="tech-foot">
            <span class="tech-eff">${def.effectSummary(lvl)}</span>
            <button class="btn-buy-tech" ${!canAfford ? 'disabled' : ''}>
              ${isMax ? 'MAXED' : `${cost} PAT`}
            </button>
          </div>
        `;
        const btn = node.querySelector('.btn-buy-tech');
        if (canAfford) {
          btn.addEventListener('click', () => this.handlers.onBuyTech(def.id));
        }
        list.appendChild(node);
      }
    }

    renderSettingsModal(state) {
      const items = [
        ['LAUNCHES', SSM.formatNumber(state.launches)],
        ['TARGETS KILLED', SSM.formatNumber(state.totalTargetsDestroyed)],
        ['BOSSES DESTROYED', SSM.formatNumber(state.bossesDestroyed || 0)],
        ['CONTRACTS DONE', SSM.formatNumber(state.contractsCompleted || 0)],
        ['BULLSEYE CRITS', SSM.formatNumber(state.totalCrits || 0)],
        ['MAX CHAIN COMBO', state.bestChainCombo ? `x${(1 + state.bestChainCombo * 0.55).toFixed(1)}` : 'NONE'],
        ['SAMS EVADED', SSM.formatNumber(state.samsEvaded || 0)],
        ['NUKES LAUNCHED', SSM.formatNumber(state.nukesLaunched || 0)],
        ['LIFETIME RANGE', SSM.formatDistance(Math.max(state.bestDistance, state.lifetimeBestDistance))],
      ];
      this.el.settingsStats.innerHTML = items
        .map(([k, v]) => `<div class="s-box"><div class="k">${k}</div><div class="v">${v}</div></div>`)
        .join('');

      const hof = state.hallOfFame || [];
      if (hof.length === 0) {
        this.el.hofList.innerHTML = `<div class="hof-row"><span>Launch strikes to record Hall of Fame entries!</span></div>`;
      } else {
        this.el.hofList.innerHTML = hof
          .map(
            (entry, i) => `
          <div class="hof-row">
            <span><span class="hof-rank">#${i + 1}</span>${SSM.formatDistance(entry.distance)} · ${SSM.formatNumber(entry.damage)} DMG · ${(entry.ammo || 'he').toUpperCase()}${entry.chain > 0 ? ` · CHAIN ${entry.chain}` : ''}</span>
            <span class="hof-pay">+${SSM.formatMoney(entry.pay)}</span>
          </div>`
          )
          .join('');
      }
    }
  }

  SSM.UIController = UIController;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = SSM;
  }
})(typeof window !== 'undefined' ? window : globalThis);
