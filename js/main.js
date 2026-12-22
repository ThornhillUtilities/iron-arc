(function (root) {
  'use strict';

  const SSM = (root.SSM = root.SSM || {});

  function boot() {
    const canvas = document.getElementById('game-canvas');
    if (!canvas) return;

    let state = SSM.loadState();
    let stats = SSM.computeStats(state);
    const rangeTargets = new SSM.RangeTargets();
    rangeTargets.syncBossesFromState(state);
    const audio = new SSM.SoundEngine();
    audio.setMuted(state.muted);
    audio.setMusicEnabled(!!state.musicEnabled);
    const renderer = new SSM.GameRenderer(canvas);

    let previewData = { points: [], estimatedDistance: 0 };
    let focusedBossIdx = 0;
    let activeBossSolution = null;
    let maxPowerRange = 0;

    function getUndefeatedBosses() {
      return rangeTargets.bosses.filter((b) => !b.destroyed);
    }

    function getFocusedBoss() {
      const list = getUndefeatedBosses();
      if (list.length === 0) return null;
      if (state.lockedBossId) {
        const lockedIdx = list.findIndex((b) => b.id === state.lockedBossId);
        if (lockedIdx >= 0) {
          focusedBossIdx = lockedIdx;
          return list[lockedIdx];
        }
        state.lockedBossId = null;
      }
      focusedBossIdx = ((focusedBossIdx % list.length) + list.length) % list.length;
      return list[focusedBossIdx];
    }

    function getTargetingInfo() {
      const focusedBoss = getFocusedBoss();
      const focusedBossReachable = !!(focusedBoss && maxPowerRange >= focusedBoss.x * 0.96);
      return {
        focusedBoss,
        focusedBossReachable,
        activeBossSolution,
      };
    }

    function refreshPreview() {
      // Compute full-power max range at 45° to determine which Boss Fortresses are reachable
      const fullPreview = SSM.BallisticSimulation.simulateTrajectoryPreview(45, stats, 35);
      maxPowerRange = fullPreview.estimatedDistance;

      // If locked onto a Boss Fortress, compute exact precision firing solution
      activeBossSolution = null;
      if (state.lockedBossId) {
        const boss = rangeTargets.bosses.find((b) => b.id === state.lockedBossId && !b.destroyed);
        if (boss) {
          const sol = SSM.BallisticSimulation.solveFiringSolution(boss.x, stats);
          if (sol) {
            activeBossSolution = sol;
            previewData = sol.preview;
          } else {
            state.lockedBossId = null;
          }
        } else {
          state.lockedBossId = null;
        }
      }

      if (!activeBossSolution) {
        const thr = Math.max(10, Math.min(100, state.throttle || 100));
        const pStats =
          thr < 100
            ? SSM.applyPropulsionPower(stats, Math.pow(thr / 100, 1.85))
            : stats;
        previewData = SSM.BallisticSimulation.simulateTrajectoryPreview(state.launchAngle, pStats);
      }

      rangeTargets.ensureGeneratedTo(
        Math.max(5000, state.bestDistance + 3000, previewData.estimatedDistance + 2000)
      );
    }

    const sim = new SSM.BallisticSimulation(rangeTargets, {
      onMissileFired(missile, activeStats) {
        const ammoId = activeStats.ammoDef ? activeStats.ammoDef.id : 'he';
        audio.playLaunch(activeStats.launcherTier, ammoId);
        renderer.spawnLaunchBurst(missile.angle, activeStats.launcherTier);
      },
      onStageSeparate(missile) {
        audio.playStageSeparate();
        renderer.spawnStageSeparation(missile);
      },
      onStageIgnite(missile) {
        renderer.spawnStageSeparation(missile);
      },
      onClusterDeploy(missile) {
        audio.playClusterDeploy();
        renderer.spawnStageSeparation(missile);
      },
      onImpact(info) {
        if (info.isQuake) {
          audio.playSeismicQuake();
        } else {
          audio.playExplosion(info.warheadTier, info.isSubmunition, info.ammoId || 'he');
        }
        if (info.isChain) {
          audio.playChainBlast(info.chainStep || 1);
        } else if (info.isCrit) {
          audio.playCritHit();
        }
        if (info.hitTargets && info.hitTargets.some((h) => h.shieldBroken)) {
          audio.playShieldBreak();
        } else if (info.destroyedCount > 0 && !info.isSubmunition && !info.isQuake) {
          audio.playTargetDestroy();
        }
        renderer.spawnExplosion(info);
      },
      onOverclockLaunch() {
        audio.playOverclock();
        ui.showToast('⚡ OVERCLOCKED LAUNCH! (+30% SPEED, +40% YIELD)');
      },
      onSkipBounce(missile) {
        audio.playSkipBounce(missile.skipNumber);
      },
      onCrateJackpot(x, bonus) {
        audio.playCrateJackpot();
        renderer.spawnMidAirBlast(x, 38, `CRATE +${SSM.formatMoney(bonus)}!`);
      },
      onSamLaunched() {
        audio.playSamLaunch();
      },
      onFlareEvade(missile) {
        audio.playFlarePop();
        renderer.spawnMidAirBlast(missile.x - 12, missile.y - 8, 'FLARE DECOY!');
      },
      onSamDecoyBlast(x, y) {
        renderer.spawnMidAirBlast(x, y, 'SAM SPOOFED!');
      },
      onSamIntercept(missile) {
        renderer.spawnMidAirBlast(missile.x, missile.y, 'SAM INTERCEPT!');
      },
      onBossDefeated(boss) {
        audio.playBossDestroyed();
        if (state.lockedBossId === boss.id) {
          state.lockedBossId = null;
          state.throttle = 100;
        }
        ui.showToast(`BOSS DESTROYED: ${boss.name}! +${SSM.formatMoney(boss.bounty)} BOUNTY!`);
      },
      onSalvoComplete(runStats) {
        handleSalvoComplete(runStats);
      },
      onReady() {
        if (state.autoLaunch && stats.autoLaunchUnlocked) {
          fireMissile();
        }
      },
    });

    const ui = new SSM.UIController({
      onFire: () => fireMissile(),
      onAngleChange: (deg) => {
        state.launchAngle = deg;
        state.lockedBossId = null;
        refreshPreview();
        ui.updateAll(state, stats, sim, previewData.estimatedDistance, getTargetingInfo());
      },
      onThrottleChange: (pct) => {
        state.throttle = Math.max(10, Math.min(100, pct));
        state.lockedBossId = null;
        refreshPreview();
        ui.updateAll(state, stats, sim, previewData.estimatedDistance, getTargetingInfo());
      },
      onCycleBoss: (delta) => {
        const list = getUndefeatedBosses();
        if (list.length <= 1) return;
        state.lockedBossId = null;
        focusedBossIdx = ((focusedBossIdx + delta) % list.length + list.length) % list.length;
        refreshPreview();
        ui.updateAll(state, stats, sim, previewData.estimatedDistance, getTargetingInfo());
      },
      onToggleBossLock: () => {
        const boss = getFocusedBoss();
        if (!boss) return;
        if (state.lockedBossId === boss.id) {
          state.lockedBossId = null;
          state.throttle = 100;
          audio.playTargetLock(false);
          ui.showToast('BOSS LOCK DISENGAGED — FULL POWER');
        } else {
          const sol = SSM.BallisticSimulation.solveFiringSolution(boss.x, stats);
          if (!sol) {
            ui.showToast(`${boss.name} IS OUT OF RANGE!`);
            return;
          }
          state.lockedBossId = boss.id;
          audio.playTargetLock(true);
          ui.showToast(`TARGET LOCKED: ${boss.name} (${SSM.formatDistance(boss.x)})`);
        }
        refreshPreview();
        SSM.saveState(state);
        ui.updateAll(state, stats, sim, previewData.estimatedDistance, getTargetingInfo());
      },
      onToggleAuto: () => {
        if (!stats.autoLaunchUnlocked) return;
        state.autoLaunch = !state.autoLaunch;
        SSM.saveState(state);
        ui.updateAll(state, stats, sim, previewData.estimatedDistance, getTargetingInfo());
        if (state.autoLaunch && sim.canLaunch()) {
          fireMissile();
        }
      },
      onToggleAutoBuy: () => {
        if (!stats.hasAutoBuyer) return;
        state.autoBuy = !state.autoBuy;
        if (state.autoBuy) {
          const bought = SSM.runAutoBuyer(state);
          if (bought > 0) {
            stats = SSM.computeStats(state);
            refreshPreview();
            audio.playUpgrade();
          }
        }
        SSM.saveState(state);
        ui.updateAll(state, stats, sim, previewData.estimatedDistance, getTargetingInfo());
      },
      onCycleSpeed: () => {
        const speeds = [1, 2, 4];
        const idx = speeds.indexOf(state.simSpeed);
        state.simSpeed = speeds[(idx + 1) % speeds.length];
        SSM.saveState(state);
        ui.updateAll(state, stats, sim, previewData.estimatedDistance, getTargetingInfo());
      },
      onToggleMusic: () => {
        state.musicEnabled = !state.musicEnabled;
        audio.setMusicEnabled(state.musicEnabled);
        SSM.saveState(state);
        ui.updateAll(state, stats, sim, previewData.estimatedDistance, getTargetingInfo());
      },
      onToggleMute: () => {
        state.muted = !state.muted;
        audio.setMuted(state.muted);
        SSM.saveState(state);
        ui.updateAll(state, stats, sim, previewData.estimatedDistance, getTargetingInfo());
      },
      onBuyUpgrade: (id, buyMax) => {
        const changed = buyMax ? SSM.buyMaxUpgrade(state, id) > 0 : SSM.buyUpgrade(state, id);
        if (!changed) return;
        audio.playUpgrade();
        stats = SSM.computeStats(state);
        refreshPreview();
        SSM.saveState(state);
        ui.updateAll(state, stats, sim, previewData.estimatedDistance, getTargetingInfo());
      },
      onSelectAmmo: (ammoId) => {
        const def = SSM.AMMO_MAP[ammoId];
        if (!def || !def.isUnlocked(state)) return;
        state.selectedAmmo = ammoId;
        state.nukeArmed = false;
        stats = SSM.computeStats(state);
        refreshPreview();
        audio.playAmmoSwitch(ammoId);
        SSM.saveState(state);
        ui.updateAll(state, stats, sim, previewData.estimatedDistance, getTargetingInfo());
      },
      onToggleNuke: () => {
        if ((state.nukeCooldownRemaining || 0) > 0) return;
        state.nukeArmed = !state.nukeArmed;
        stats = SSM.computeStats(state);
        refreshPreview();
        audio.playNukeArm(state.nukeArmed);
        if (state.nukeArmed) {
          ui.showToast(`TACTICAL NUKE ARMED! (${stats.nukeYieldMult.toFixed(1)}x YIELD)`);
        }
        SSM.saveState(state);
        ui.updateAll(state, stats, sim, previewData.estimatedDistance, getTargetingInfo());
      },
      onOpenTechTree: () => ui.renderTechTreeModal(state, stats),
      onBuyTech: (techId) => {
        if (!SSM.buyTechNode(state, techId)) return;
        audio.playMilestone();
        stats = SSM.computeStats(state);
        refreshPreview();
        SSM.saveState(state);
        ui.renderTechTreeModal(state, stats);
        ui.updateAll(state, stats, sim, previewData.estimatedDistance, getTargetingInfo());
      },
      onPrestige: () => {
        const pending = SSM.calculatePendingPatents(state);
        if (pending <= 0) return;
        const previewState = Object.assign({}, state, {
          patents: state.patents + pending,
          prestigeCount: (state.prestigeCount || 0) + 1,
        });
        const nextStats = SSM.computeStats(previewState);
        const nextReq = SSM.getPrestigeRequirement(previewState);
        const payPct = Math.round((nextStats.prestigePayMult - 1) * 100);
        const thrustPct = Math.round((nextStats.prestigeThrustMult - 1) * 100);
        const yieldPct = Math.round((nextStats.prestigeYieldMult - 1) * 100);
        const ok = window.confirm(
          `Authorize Next-Gen R&D Program (Gen ${previewState.prestigeCount})?\n\nReset funds & upgrades to gain +${pending} Patents.\nNew Total Bonuses: +${payPct}% Pay, +${thrustPct}% Thrust, +${yieldPct}% Warhead Yield.\nNext R&D Goal: ${SSM.formatDistance(nextReq)}.`
        );
        if (!ok) return;
        const gained = SSM.performPrestige(state);
        if (gained > 0) {
          audio.playMilestone();
          stats = SSM.computeStats(state);
          rangeTargets.syncBossesFromState(state);
          sim.phase = 'ready';
          sim.missiles = [];
          sim.submunitions = [];
          sim.boosters = [];
          sim.fireZones = [];
          refreshPreview();
          SSM.saveState(state);
          ui.showToast(`NEXT-GEN R&D GEN ${state.prestigeCount}! +${gained} PATENTS`);
          ui.updateAll(state, stats, sim, previewData.estimatedDistance, getTargetingInfo());
        }
      },
      onOpenMilestones: () => ui.renderMilestonesModal(state),
      onOpenSettings: () => ui.renderSettingsModal(state),
      onManualSave: () => SSM.saveState(state),
      onHardReset: () => {
        state = SSM.resetSave();
        stats = SSM.computeStats(state);
        rangeTargets.syncBossesFromState(state);
        sim.phase = 'ready';
        sim.missiles = [];
        sim.submunitions = [];
        sim.boosters = [];
        sim.fireZones = [];
        rangeTargets.craters = [];
        refreshPreview();
        ui.showToast('Save data cleared.');
        ui.updateAll(state, stats, sim, previewData.estimatedDistance, getTargetingInfo());
      },
      onRequestRefresh: () => ui.updateAll(state, stats, sim, previewData.estimatedDistance, getTargetingInfo()),
    });

    function fireMissile() {
      if (!sim.canLaunch()) return;
      stats = SSM.computeStats(state);
      refreshPreview();
      const firingNuke = !!stats.isNukeArmed;
      const nukeCooldown = stats.nukeCooldownMax;
      sim.launch(state, stats, { bossSolution: activeBossSolution });
      state.launches += 1;

      if (firingNuke) {
        state.nukeArmed = false;
        state.nukeCooldownRemaining = nukeCooldown;
        state.nukesLaunched = (state.nukesLaunched || 0) + 1;
        stats = SSM.computeStats(state);
        refreshPreview();
        SSM.saveState(state);
      }

      ui.updateAll(state, stats, sim, previewData.estimatedDistance, getTargetingInfo());
    }

    function handleSalvoComplete(runStats) {
      const dist = runStats.maxDistance;
      const dmg = runStats.totalDamage;
      const payout = SSM.calculateLaunchPayout(
        dist,
        dmg,
        runStats.targetBounty,
        stats,
        runStats.maxAltitude
      );

      // Persist damaged/defeated Boss Fortress HP
      rangeTargets.writeBossesToState(state);
      if (runStats.bossesDefeated > 0) {
        state.bossesDestroyed = (state.bossesDestroyed || 0) + runStats.bossesDefeated;
      }

      const isNewRecord = dist > state.bestDistance + 1;
      if (dist > state.bestDistance) state.bestDistance = dist;
      if (dist > state.lifetimeBestDistance) state.lifetimeBestDistance = dist;
      if (dmg > state.bestDamage) state.bestDamage = dmg;

      state.totalTargetsDestroyed += runStats.targetsDestroyed;
      state.totalCrits = (state.totalCrits || 0) + (runStats.crits || 0);
      state.samsEvaded = (state.samsEvaded || 0) + (runStats.samsEvaded || 0);
      if ((runStats.maxChain || 0) > (state.bestChainCombo || 0)) {
        state.bestChainCombo = runStats.maxChain;
      }

      state.money += payout.totalPay;
      state.totalMoneyEarned += payout.totalPay;
      state.lifetimeMoneyEarned += payout.totalPay;

      SSM.recordHallOfFame(state, {
        distance: dist,
        damage: dmg,
        totalPay: payout.totalPay,
        ammoId: runStats.ammoId,
        maxChain: runStats.maxChain || 0,
      });

      state.lastLaunch = {
        distance: dist,
        damage: dmg,
        targetsDestroyed: runStats.targetsDestroyed,
        distancePay: payout.distancePay,
        damagePay: payout.damagePay,
        targetPay: payout.targetPay,
        rangeMultiplier: payout.rangeMultiplier,
        totalPay: payout.totalPay,
      };

      renderer.spawnPayoutFloater(sim.lastImpactX, payout, isNewRecord);

      // Advance active Tactical Contract
      const completedContract = SSM.advanceContractProgress(state, runStats, runStats.ammoId);
      if (completedContract) {
        audio.playMilestone();
        ui.showToast(
          `CONTRACT COMPLETE: ${completedContract.title} — +${SSM.formatMoney(completedContract.reward)}!`
        );
      }

      // Check milestones
      let milestoneHit = false;
      for (const ms of SSM.MILESTONES) {
        if (!state.claimedMilestones[ms.id] && dist >= ms.distance) {
          state.claimedMilestones[ms.id] = true;
          state.money += ms.reward;
          state.totalMoneyEarned += ms.reward;
          state.lifetimeMoneyEarned += ms.reward;
          milestoneHit = true;
          ui.showToast(`MILESTONE: ${ms.title} (${ms.label}) — +${SSM.formatMoney(ms.reward)}!`);
        }
      }
      if (milestoneHit) {
        audio.playMilestone();
      }

      // Rotate weather every few launches & refresh trajectory preview with new wind
      if (SSM.advanceWeather(state)) {
        stats = SSM.computeStats(state);
        ui.showToast(`WEATHER SHIFT: ${stats.weatherDef.name} (${stats.windSpeed >= 0 ? '+' : ''}${stats.windSpeed} M/S)`);
      }

      // Run R&D Auto-Buyer if unlocked and enabled
      if (state.autoBuy && stats.hasAutoBuyer) {
        const autoBought = SSM.runAutoBuyer(state);
        if (autoBought > 0) {
          stats = SSM.computeStats(state);
        }
      }

      refreshPreview();
      SSM.saveState(state);
      ui.updateAll(state, stats, sim, previewData.estimatedDistance, getTargetingInfo());
    }

    // Keyboard shortcuts
    window.addEventListener('keydown', (e) => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        fireMissile();
      } else if (e.key === 'n' || e.key === 'N') {
        if ((state.nukeCooldownRemaining || 0) <= 0) {
          state.nukeArmed = !state.nukeArmed;
          stats = SSM.computeStats(state);
          refreshPreview();
          audio.playNukeArm(state.nukeArmed);
          ui.updateAll(state, stats, sim, previewData.estimatedDistance, getTargetingInfo());
        }
      } else if (e.key === '1') {
        ui.setTab('missile');
      } else if (e.key === '2') {
        ui.setTab('launcher');
      } else if (e.key === '3') {
        ui.setTab('explosive');
      }
    });

    window.addEventListener('resize', () => renderer.resize());
    window.addEventListener('orientationchange', () => {
      setTimeout(() => renderer.resize(), 150);
    });
    if (typeof ResizeObserver !== 'undefined' && canvas.parentElement) {
      const ro = new ResizeObserver(() => renderer.resize());
      ro.observe(canvas.parentElement);
    }

    // Initial setup & Offline/Idle Earnings check
    const offline = SSM.calculateOfflineEarnings(state);
    if (offline) {
      state.money += offline.earned;
      state.totalMoneyEarned += offline.earned;
      state.lifetimeMoneyEarned += offline.earned;
      const mins = Math.max(1, Math.round(offline.elapsedSec / 60));
      ui.showToast(
        `WELCOME BACK! IDLE RANGE OPS (${mins}M): +${SSM.formatMoney(offline.earned)}!`
      );
      SSM.saveState(state);
    }

    refreshPreview();
    ui.updateAll(state, stats, sim, previewData.estimatedDistance, getTargetingInfo());

    // Periodic autosave
    setInterval(() => SSM.saveState(state), 8000);

    // Main loop
    let lastTime = performance.now();
    let uiTimer = 0;

    function frame(now) {
      const rawDt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      // Real-time Tactical Nuke cooldown timer
      if (state.nukeCooldownRemaining > 0) {
        state.nukeCooldownRemaining = Math.max(0, state.nukeCooldownRemaining - rawDt);
        if (state.nukeCooldownRemaining === 0) {
          audio.playTargetLock(true);
          ui.showToast('TACTICAL NUKE RE-ARMED & READY!');
        }
      }

      // Intensify 16-bit chiptune BGM during active flight or armed Nuke
      audio.setMusicIntense(sim.phase === 'flying' || !!stats.isNukeArmed);

      sim.step(rawDt, state.simSpeed);
      renderer.update(rawDt, sim, state, stats);
      renderer.render(sim, state, stats, previewData.points, activeBossSolution);

      uiTimer += rawDt;
      if (uiTimer >= 0.08) {
        uiTimer = 0;
        ui.updateAll(state, stats, sim, previewData.estimatedDistance, getTargetingInfo());
      }

      requestAnimationFrame(frame);
    }

    requestAnimationFrame(frame);
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', boot);
    } else {
      boot();
    }
  }
})(typeof window !== 'undefined' ? window : globalThis);
