(function (root) {
  'use strict';

  const SSM = (root.SSM = root.SSM || {});

  function createInitialBossProgress() {
    const bp = {};
    for (const b of SSM.BOSS_FORTRESSES) {
      bp[b.id] = { hp: b.maxHp, defeated: false, shieldActive: true };
    }
    return bp;
  }

  function createInitialTechLevels() {
    const tl = {};
    for (const t of SSM.TECH_TREE) {
      tl[t.id] = 0;
    }
    return tl;
  }

  function rollWeather(seedOffset = 0) {
    const list = SSM.WEATHER_TYPES;
    const def = list[Math.floor(Math.random() * list.length)];
    const wind = Math.round(def.windMin + Math.random() * (def.windMax - def.windMin));
    return {
      id: def.id,
      wind,
      launchesLeft: 3 + (seedOffset % 2),
    };
  }

  function createContract(state) {
    const bestDist = Math.max(250, state.bestDistance || 0);
    const completed = state.contractsCompleted || 0;
    const techBroker = (state.techLevels && state.techLevels.contractBroker) || 0;
    const brokerMult = 1 + techBroker * 0.5;
    const stats = computeStats(state);

    // Base contract payout scales cleanly with current range & contract multiplier
    const baseReward = Math.round(
      (55 + Math.pow(bestDist, 0.96) * 0.24) * stats.contractMult * brokerMult
    );

    const unlockedAmmos = SSM.AMMO_TYPES.filter((a) => a.id !== 'he' && a.isUnlocked(state));
    const nextBoss = SSM.BOSS_FORTRESSES.find(
      (b) => state.bossProgress && state.bossProgress[b.id] && !state.bossProgress[b.id].defeated && b.x <= bestDist * 1.9
    );

    const pool = ['range', 'destroy', 'damage'];
    if (unlockedAmmos.length > 0) pool.push('ammo');
    if (nextBoss) pool.push('boss');

    const pick = pool[completed % pool.length];

    if (pick === 'range') {
      const targetDist = Math.round((bestDist * 1.12 + 80) / 10) * 10;
      return {
        id: `c_${completed + 1}`,
        type: 'range',
        title: 'RANGE TRIAL',
        desc: `Reach ${SSM.formatDistance(targetDist)} in one launch`,
        goal: targetDist,
        progress: 0,
        reward: Math.round(baseReward * 1.25),
      };
    }

    if (pick === 'destroy') {
      const targetKills = Math.min(25, 3 + Math.floor(completed / 2));
      return {
        id: `c_${completed + 1}`,
        type: 'destroy',
        title: 'DEMOLITION ORDER',
        desc: `Destroy ${targetKills} targets`,
        goal: targetKills,
        progress: 0,
        reward: Math.round(baseReward * 1.15),
      };
    }

    if (pick === 'ammo') {
      const ammo = unlockedAmmos[completed % unlockedAmmos.length];
      return {
        id: `c_${completed + 1}`,
        type: 'ammo',
        ammoReq: ammo.id,
        title: `${ammo.name} FIELD TEST`,
        desc: `Fire 2 strikes using ${ammo.fullName}`,
        goal: 2,
        progress: 0,
        reward: Math.round(baseReward * 1.3),
      };
    }

    if (pick === 'boss' && nextBoss) {
      const dmgGoal = Math.max(150, Math.round(nextBoss.maxHp * 0.25));
      return {
        id: `c_${completed + 1}`,
        type: 'boss',
        bossId: nextBoss.id,
        title: `SIEGE: ${nextBoss.name}`,
        desc: `Deal ${SSM.formatNumber(dmgGoal)} DMG to ${nextBoss.name}`,
        goal: dmgGoal,
        progress: 0,
        reward: Math.round(baseReward * 1.6),
      };
    }

    // Default: damage quota
    const dmgTarget = Math.max(300, Math.round(Math.max(180, state.bestDamage || 180) * 2.2));
    return {
      id: `c_${completed + 1}`,
      type: 'damage',
      title: 'ORDNANCE QUOTA',
      desc: `Deal ${SSM.formatNumber(dmgTarget)} total damage`,
      goal: dmgTarget,
      progress: 0,
      reward: Math.round(baseReward * 1.2),
    };
  }

  function createInitialState() {
    const levels = {};
    for (const upg of SSM.UPGRADES) {
      levels[upg.id] = 0;
    }
    const state = {
      money: 0,
      totalMoneyEarned: 0,
      lifetimeMoneyEarned: 0,
      launches: 0,
      bestDistance: 0,
      lifetimeBestDistance: 0,
      bestDamage: 0,
      totalTargetsDestroyed: 0,
      bossesDestroyed: 0,
      contractsCompleted: 0,
      bestChainCombo: 0,
      totalCrits: 0,
      samsEvaded: 0,
      launchAngle: SSM.CONSTANTS.DEFAULT_ANGLE,
      throttle: 100, // 10..100% propulsion throttle for fine-grained range control
      lockedBossId: null, // Optional fire-control lock onto a specific Boss Fortress
      autoLaunch: false,
      autoBuy: false,
      simSpeed: 1,
      muted: false,
      musicEnabled: false,
      selectedAmmo: 'he',
      nukeArmed: false,
      nukeCooldownRemaining: 0,
      nukesLaunched: 0,
      weather: { id: 'clear', wind: 2, launchesLeft: 3 },
      patents: 0, // Currently spendable patents
      totalPatentsEarned: 0, // Lifetime earned patents (keeps baseline passive bonus even after spending!)
      prestigeCount: 0,
      levels,
      techLevels: createInitialTechLevels(),
      bossProgress: createInitialBossProgress(),
      claimedMilestones: {},
      hallOfFame: [], // Top 5 landmark strikes { distance, damage, pay, ammo, chain }
      lastSavedAt: Date.now(),
      activeContract: null,
      lastLaunch: null,
    };
    state.activeContract = createContract(state);
    return state;
  }

  function getPrestigeRequirement(state) {
    const count = Math.max(0, state.prestigeCount || 0);
    return Math.round(SSM.CONSTANTS.PRESTIGE_UNLOCK_DISTANCE * Math.pow(2.4, count));
  }

  function computeStats(state) {
    const L = state.levels;
    const T = state.techLevels || {};
    const lifetimePatents = Math.max(state.patents || 0, state.totalPatentsEarned || 0);

    // Passive bonuses from lifetime patents (so spending patents in Tech Tree never weakens you!)
    const prestigePayMult = 1 + Math.pow(lifetimePatents, 0.85) * 0.24;
    const prestigeThrustMult = 1 + Math.log2(1 + lifetimePatents) * 0.14;
    const prestigeYieldMult = 1 + lifetimePatents * 0.1;

    // Permanent R&D Tech Tree modifiers
    const titaniumLvl = T.titaniumHull || 0;
    const salvageLvl = T.salvageDrones || 0;
    const rapidLvl = T.rapidTelemetry || 0;
    const orbitalLvl = T.orbitalReentry || 0;
    const overdriveLvl = T.tacticalOverdrive || 0;
    const brokerLvl = T.contractBroker || 0;
    const hasBallisticComp = (T.ballisticComp || 0) >= 1;
    const hasAutoBuyer = (T.autoBuyer || 0) >= 1;

    // Active Weather & Ammo definitions (Tactical Nuke overrides standard ammo while armed!)
    const weatherState = state.weather || { id: 'clear', wind: 0, launchesLeft: 3 };
    const weatherDef = SSM.WEATHER_MAP[weatherState.id] || SSM.WEATHER_TYPES[0];
    const nukeLvl = L.nukeSilo || 0;
    const nukeCooldownMax = Math.max(12, Math.round(90 * Math.pow(0.87, nukeLvl)));
    const nukeYieldMult = 6.5 + nukeLvl * 0.75;
    const isNukeArmed = !!state.nukeArmed && (state.nukeCooldownRemaining || 0) <= 0;

    let ammoDef = SSM.AMMO_MAP[state.selectedAmmo] || SSM.AMMO_TYPES[0];
    if (!ammoDef.isUnlocked(state)) {
      ammoDef = SSM.AMMO_TYPES[0];
    }
    if (isNukeArmed) {
      ammoDef = Object.assign({}, SSM.NUKE_AMMO, { damageMult: nukeYieldMult });
    }

    // Missile stats (Tactical Nuke gets a +28% atomic booster thrust kick!)
    const nukeThrustMult = isNukeArmed ? 1.28 : 1.0;
    const burnTimePerStage = 1.3 + L.propellant * 0.18;
    const thrustForce =
      2200 * Math.pow(1.11, L.thruster) * prestigeThrustMult * (1 + titaniumLvl * 0.1) * nukeThrustMult;
    const dragCoeff =
      0.0032 * Math.pow(0.89, L.aerodynamics) * Math.pow(0.9, titaniumLvl) * weatherDef.dragMult;
    const stages = 1 + L.stages;
    const guidanceRange = L.guidance > 0 ? L.guidance * 18 : 0;
    const guidanceStrength = L.guidance > 0 ? 0.55 + L.guidance * 0.14 : 0;
    const flareLevel = L.flares || 0;
    const flareCharges = flareLevel > 0 ? 1 + Math.floor(flareLevel / 2) : 0;
    const flareEvadeChance = flareLevel > 0 ? Math.min(0.95, 0.35 + flareLevel * 0.06) : 0;
    const glideLevel = L.glideWings || 0;
    const glideLift = glideLevel > 0 ? Math.min(0.74, glideLevel * 0.065) : 0; // Counteracts fraction of gravity on powered-off descent
    const skipCount = L.skipHull || 0;

    // Launcher stats
    const baseLaunchSpeed = 24 + L.launchRail * 8;
    const railAssistMult = 1 + L.railAssist * 0.18;
    const launchSpeed = baseLaunchSpeed * railAssistMult;
    const reloadTime = Math.max(
      0.12,
      2.2 * Math.pow(0.84, L.autoloader) * Math.pow(0.8, rapidLvl)
    );
    const autoLaunchUnlocked = L.autoloader >= 1 || rapidLvl >= 1;
    const contractMult =
      Math.pow(1.26, L.contracts) * prestigePayMult * weatherDef.payMult * ammoDef.payMult;
    const salvoCount = 1 + L.salvoRack + overdriveLvl;
    const overclockChance = (L.overclockCap || 0) > 0 ? Math.min(0.75, 0.1 + L.overclockCap * 0.05) : 0;
    const laserLevel = L.laserDesignator || 0;
    const laserBonusMult = 1 + laserLevel * 0.25;

    // Explosive stats (incorporating active ammo mode & ion storm EMP bonus)
    const empStormMult = ammoDef.id === 'emp' ? weatherDef.empBonus : 1.0;
    const baseYield =
      45 * Math.pow(1.36, L.warheadYield) * prestigeYieldMult * ammoDef.damageMult * empStormMult;
    const fusionMult = Math.pow(1.85, L.tacticalCore);
    const warheadDamage = baseYield * fusionMult;
    const blastRadius =
      (35 + L.blastRadius * 22 + Math.pow(L.blastRadius, 1.55) * 4) * ammoDef.radiusMult;
    const kineticBonusFactor = L.thermobaric * 0.32;
    const clusterCount = L.cluster > 0 ? 2 + L.cluster * 2 : 0;
    const seismicLevel = L.seismicCharge || 0;
    const seismicWaves = seismicLevel > 0 ? Math.min(4, 1 + Math.floor((seismicLevel - 1) / 2)) : 0;
    const seismicDmgRatio = seismicLevel > 0 ? 0.25 + seismicLevel * 0.1 : 0;
    const scrapLevel = L.scrapSiphon || 0;
    const scrapBountyMult = 1 + scrapLevel * 0.18;
    const crateChance = scrapLevel > 0 ? Math.min(0.45, scrapLevel * 0.03) : 0;

    // Visual tiers (0..4)
    const launcherTier = Math.min(
      4,
      Math.floor((L.launchRail + L.railAssist * 2 + L.salvoRack * 3) / 6)
    );
    const missileTier = Math.min(
      4,
      Math.floor((L.thruster + L.propellant + L.aerodynamics + L.stages * 4) / 8)
    );
    const warheadTier = Math.min(
      4,
      Math.floor((L.warheadYield + L.blastRadius + L.cluster * 2 + L.tacticalCore * 4) / 8)
    );

    return {
      burnTimePerStage,
      thrustForce,
      dragCoeff,
      stages,
      guidanceRange,
      guidanceStrength,
      flareLevel,
      flareCharges,
      flareEvadeChance,
      glideLevel,
      glideLift,
      skipCount,
      launchSpeed,
      reloadTime,
      autoLaunchUnlocked,
      contractMult,
      salvoCount,
      overclockChance,
      laserLevel,
      laserBonusMult,
      warheadDamage,
      blastRadius,
      kineticBonusFactor,
      clusterCount,
      seismicLevel,
      seismicWaves,
      seismicDmgRatio,
      scrapLevel,
      scrapBountyMult,
      crateChance,
      prestigePayMult,
      prestigeThrustMult,
      prestigeYieldMult,
      salvageMult: (1 + salvageLvl * 0.4) * scrapBountyMult,
      orbitalDmgBonus: orbitalLvl * 0.35,
      orbitalPayBonus: orbitalLvl * 0.25,
      contractBrokerMult: 1 + brokerLvl * 0.5,
      hasBallisticComp,
      hasAutoBuyer,
      windSpeed: weatherState.wind || 0,
      highWindBonus: weatherDef.highWindBonus || 0,
      weatherDef,
      ammoDef,
      nukeCooldownMax,
      nukeYieldMult,
      isNukeArmed,
      launcherTier,
      missileTier,
      warheadTier,
    };
  }

  /**
   * Payout formula:
   * - Distance payout scales super-linearly with distance (further = MUCH more money!)
   * - Damage payout scales with total damage dealt, amplified by range
   * - Target & Boss bounties scaled by Salvage Drones tech + contract multiplier
   * - Orbital Re-Entry Tech bonus applies when maxAltitude >= 10 km!
   */
  function calculateLaunchPayout(distanceMeters, totalDamage, targetBonusValue, stats, maxAltitude = 0) {
    const safeDist = Math.max(0, distanceMeters);
    const safeDmg = Math.max(0, totalDamage);
    const orbitalPayMult = maxAltitude >= 10000 ? 1 + (stats.orbitalPayBonus || 0) : 1.0;

    const rangeMultiplier = 1 + Math.pow(safeDist / 600, 0.52);

    const distancePay =
      (Math.pow(safeDist, 1.07) * 0.045 + safeDist * 0.015) * stats.contractMult * orbitalPayMult;

    const damagePay =
      Math.pow(safeDmg, 0.78) * 0.22 * (0.65 + 0.35 * rangeMultiplier) * stats.contractMult;

    const targetPay = targetBonusValue * stats.contractMult * (stats.salvageMult || 1);

    const totalPay = Math.max(5, Math.round(distancePay + damagePay + targetPay));

    return {
      distancePay: Math.round(distancePay),
      damagePay: Math.round(damagePay),
      targetPay: Math.round(targetPay),
      rangeMultiplier,
      orbitalTriggered: maxAltitude >= 10000 && (stats.orbitalPayBonus || 0) > 0,
      totalPay,
    };
  }

  function calculatePendingPatents(state) {
    const req = getPrestigeRequirement(state);
    if (state.bestDistance < req) return 0;
    const ratio = state.bestDistance / req;
    const genFactor = 1 + (state.prestigeCount || 0) * 0.45;
    const distScore = Math.floor(Math.pow(ratio, 0.48) * 3 * genFactor);
    const moneyScore = Math.max(0, Math.floor(Math.log10(Math.max(1, state.totalMoneyEarned / 4000))));
    return Math.max(1, distScore + moneyScore);
  }

  function buyUpgrade(state, upgradeId) {
    const def = SSM.UPGRADE_MAP[upgradeId];
    if (!def) return false;
    const lvl = state.levels[upgradeId] || 0;
    if (lvl >= def.maxLevel) return false;
    const cost = SSM.getUpgradeCost(def, lvl);
    if (state.money < cost) return false;
    state.money -= cost;
    state.levels[upgradeId] = lvl + 1;
    return true;
  }

  function buyMaxUpgrade(state, upgradeId) {
    let bought = 0;
    while (buyUpgrade(state, upgradeId)) {
      bought++;
    }
    return bought;
  }

  function buyTechNode(state, techId) {
    const def = SSM.TECH_MAP[techId];
    if (!def) return false;
    state.techLevels = state.techLevels || createInitialTechLevels();
    const lvl = state.techLevels[techId] || 0;
    if (lvl >= def.maxLevel) return false;
    const cost = SSM.getTechCost(def, lvl);
    if (state.patents < cost) return false;
    state.patents -= cost;
    state.techLevels[techId] = lvl + 1;
    return true;
  }

  function performPrestige(state) {
    const gained = calculatePendingPatents(state);
    if (gained <= 0) return 0;
    const techLevels = Object.assign(createInitialTechLevels(), state.techLevels || {});
    const warChestLvl = techLevels.warChest || 0;
    const seedMoney = warChestLvl > 0 ? Math.round(300 * Math.pow(4, warChestLvl - 1)) : 0;

    const preserved = {
      money: seedMoney,
      patents: (state.patents || 0) + gained,
      totalPatentsEarned: Math.max(state.patents || 0, state.totalPatentsEarned || 0) + gained,
      prestigeCount: (state.prestigeCount || 0) + 1,
      lifetimeMoneyEarned: state.lifetimeMoneyEarned,
      lifetimeBestDistance: Math.max(state.lifetimeBestDistance, state.bestDistance),
      bossesDestroyed: state.bossesDestroyed || 0,
      contractsCompleted: state.contractsCompleted || 0,
      bestChainCombo: state.bestChainCombo || 0,
      totalCrits: state.totalCrits || 0,
      samsEvaded: state.samsEvaded || 0,
      hallOfFame: Array.isArray(state.hallOfFame) ? state.hallOfFame.slice() : [],
      claimedMilestones: Object.assign({}, state.claimedMilestones),
      techLevels,
      muted: state.muted,
      musicEnabled: !!state.musicEnabled,
      autoBuy: !!state.autoBuy,
      simSpeed: state.simSpeed,
      launchAngle: state.launchAngle,
      throttle: 100,
      lockedBossId: null,
      selectedAmmo: 'he',
      nukeArmed: false,
      nukeCooldownRemaining: 0,
      nukesLaunched: state.nukesLaunched || 0,
    };
    const fresh = createInitialState();
    Object.assign(state, fresh, preserved);
    state.bossProgress = createInitialBossProgress();
    state.activeContract = createContract(state);
    return gained;
  }

  function advanceContractProgress(state, runStats, usedAmmoId) {
    if (!state.activeContract) {
      state.activeContract = createContract(state);
    }
    const c = state.activeContract;
    if (c.type === 'range') {
      c.progress = Math.max(c.progress, Math.round(runStats.maxDistance));
    } else if (c.type === 'destroy') {
      c.progress += runStats.targetsDestroyed;
    } else if (c.type === 'damage') {
      c.progress += Math.round(runStats.totalDamage);
    } else if (c.type === 'ammo') {
      if (usedAmmoId === c.ammoReq) c.progress += 1;
    } else if (c.type === 'boss') {
      c.progress += Math.round(runStats.bossDamage || 0);
    }

    if (c.progress >= c.goal) {
      const completed = Object.assign({}, c);
      state.money += c.reward;
      state.totalMoneyEarned += c.reward;
      state.lifetimeMoneyEarned += c.reward;
      state.contractsCompleted = (state.contractsCompleted || 0) + 1;
      state.activeContract = createContract(state);
      return completed;
    }
    return null;
  }

  function advanceWeather(state) {
    if (!state.weather) {
      state.weather = rollWeather(0);
      return false;
    }
    state.weather.launchesLeft = (state.weather.launchesLeft || 1) - 1;
    if (state.weather.launchesLeft <= 0) {
      state.weather = rollWeather(state.launches || 0);
      return true;
    }
    return false;
  }

  /**
   * Auto-Buyer: greedily buys cheapest affordable upgrades (respecting all 3 categories).
   * Returns count of upgrades purchased.
   */
  function runAutoBuyer(state) {
    if (!state.autoBuy) return 0;
    const stats = computeStats(state);
    if (!stats.hasAutoBuyer) return 0;
    let bought = 0;
    let guard = 0;
    while (guard < 25) {
      guard++;
      let bestDef = null;
      let bestCost = Infinity;
      for (const u of SSM.UPGRADES) {
        const lvl = state.levels[u.id] || 0;
        if (lvl >= u.maxLevel) continue;
        const c = SSM.getUpgradeCost(u, lvl);
        if (c <= state.money && c < bestCost) {
          bestCost = c;
          bestDef = u;
        }
      }
      if (!bestDef) break;
      if (buyUpgrade(state, bestDef.id)) bought++;
      else break;
    }
    return bought;
  }

  /**
   * Record top 5 landmark strikes in the Strike Hall of Fame.
   */
  function recordHallOfFame(state, strike) {
    state.hallOfFame = Array.isArray(state.hallOfFame) ? state.hallOfFame : [];
    state.hallOfFame.push({
      distance: Math.round(strike.distance),
      damage: Math.round(strike.damage),
      pay: Math.round(strike.totalPay),
      ammo: strike.ammoId || 'he',
      chain: strike.maxChain || 0,
      at: Date.now(),
    });
    // Sort by composite score (distance & damage prominence), keeping top 5 unique-ish bests
    state.hallOfFame.sort((a, b) => b.pay - a.pay || b.distance - a.distance);
    if (state.hallOfFame.length > 5) {
      state.hallOfFame.length = 5;
    }
  }

  /**
   * Calculate offline/idle earnings if player returns after >= 45s away (capped at 8 hours).
   */
  function calculateOfflineEarnings(state, nowMs = Date.now()) {
    if (!state.lastSavedAt || state.launches < 3 || state.bestDistance < 150) return null;
    const elapsedSec = Math.floor((nowMs - state.lastSavedAt) / 1000);
    if (elapsedSec < 45) return null;
    const cappedSec = Math.min(8 * 3600, elapsedSec);

    const stats = computeStats(state);
    // Estimate average launch cycle (~10s) and conservative 35% idle efficiency (60% if Auto-Fire unlocked)
    const efficiency = stats.autoLaunchUnlocked ? 0.55 : 0.25;
    const cycles = cappedSec / Math.max(8, 7 + stats.reloadTime);
    const estDist = state.bestDistance * 0.72;
    const estDmg = Math.max(80, (state.bestDamage || 100) * 0.5);
    const singlePayout = calculateLaunchPayout(estDist, estDmg, 0, stats).totalPay;
    const earned = Math.max(10, Math.round(singlePayout * cycles * efficiency));

    return {
      elapsedSec: cappedSec,
      earned,
      simulatedLaunches: Math.max(1, Math.floor(cycles * efficiency)),
    };
  }

  function saveState(state) {
    if (typeof localStorage === 'undefined') return;
    try {
      state.lastSavedAt = Date.now();
      localStorage.setItem(SSM.CONSTANTS.SAVE_KEY, JSON.stringify(state));
    } catch (_) {}
  }

  function loadState() {
    const base = createInitialState();
    if (typeof localStorage === 'undefined') return base;
    try {
      const raw = localStorage.getItem(SSM.CONSTANTS.SAVE_KEY);
      if (!raw) return base;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return base;
      Object.assign(base, parsed);
      base.levels = Object.assign(createInitialState().levels, parsed.levels || {});
      base.techLevels = Object.assign(createInitialTechLevels(), parsed.techLevels || {});
      base.claimedMilestones = Object.assign({}, parsed.claimedMilestones || {});
      base.bossProgress = Object.assign(createInitialBossProgress(), parsed.bossProgress || {});
      // Backfill totalPatentsEarned for pre-Tech-Tree saves
      if (typeof parsed.totalPatentsEarned !== 'number') {
        base.totalPatentsEarned = base.patents || 0;
      }
      if (!base.weather || !SSM.WEATHER_MAP[base.weather.id]) {
        base.weather = { id: 'clear', wind: 2, launchesLeft: 3 };
      }
      if (!base.activeContract) {
        base.activeContract = createContract(base);
      }
      if (typeof base.throttle !== 'number' || !Number.isFinite(base.throttle)) {
        base.throttle = 100;
      }
      base.throttle = Math.max(10, Math.min(100, Math.round(base.throttle)));
      if (base.lockedBossId && (!base.bossProgress[base.lockedBossId] || base.bossProgress[base.lockedBossId].defeated)) {
        base.lockedBossId = null;
      }
      if (typeof base.nukeCooldownRemaining !== 'number' || !Number.isFinite(base.nukeCooldownRemaining)) {
        base.nukeCooldownRemaining = 0;
      }
      base.nukeCooldownRemaining = Math.max(0, base.nukeCooldownRemaining);
      if (base.nukeCooldownRemaining > 0) base.nukeArmed = false;
      if (!Array.isArray(base.hallOfFame)) base.hallOfFame = [];
      return base;
    } catch (_) {
      return base;
    }
  }

  function resetSave() {
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.removeItem(SSM.CONSTANTS.SAVE_KEY);
      } catch (_) {}
    }
    return createInitialState();
  }

  /**
   * Returns a shallow copy of stats scaled by propulsion powerFactor (0.005..1.0)
   * without reducing warhead yield, blast radius, salvo count, or payout multipliers.
   */
  function applyPropulsionPower(stats, powerFactor) {
    const p = Math.max(0.005, Math.min(1.0, powerFactor));
    if (p >= 0.999) return stats;

    // Below full throttle, gradually cut upper stages & scale thrust/burn cleanly
    const stages = Math.max(1, Math.min(stats.stages, Math.ceil(stats.stages * Math.pow(p, 0.75))));
    const launchSpeed = Math.max(18, stats.launchSpeed * Math.pow(p, 0.72));
    const thrustForce = stats.thrustForce * Math.pow(p, 1.35);
    const burnTimePerStage = Math.max(0.18, stats.burnTimePerStage * Math.pow(p, 0.9));

    return Object.assign({}, stats, {
      stages,
      launchSpeed,
      thrustForce,
      burnTimePerStage,
      propulsionPower: p,
    });
  }

  SSM.createInitialState = createInitialState;
  SSM.applyPropulsionPower = applyPropulsionPower;
  SSM.createInitialBossProgress = createInitialBossProgress;
  SSM.createInitialTechLevels = createInitialTechLevels;
  SSM.createContract = createContract;
  SSM.rollWeather = rollWeather;
  SSM.advanceWeather = advanceWeather;
  SSM.advanceContractProgress = advanceContractProgress;
  SSM.getPrestigeRequirement = getPrestigeRequirement;
  SSM.computeStats = computeStats;
  SSM.calculateLaunchPayout = calculateLaunchPayout;
  SSM.calculatePendingPatents = calculatePendingPatents;
  SSM.buyUpgrade = buyUpgrade;
  SSM.buyMaxUpgrade = buyMaxUpgrade;
  SSM.buyTechNode = buyTechNode;
  SSM.runAutoBuyer = runAutoBuyer;
  SSM.recordHallOfFame = recordHallOfFame;
  SSM.calculateOfflineEarnings = calculateOfflineEarnings;
  SSM.performPrestige = performPrestige;
  SSM.saveState = saveState;
  SSM.loadState = loadState;
  SSM.resetSave = resetSave;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = SSM;
  }
})(typeof window !== 'undefined' ? window : globalThis);
