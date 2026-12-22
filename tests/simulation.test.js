'use strict';

const assert = require('assert');

// Load modules in browser dependency order
require('../js/config.js');
require('../js/state.js');
require('../js/targets.js');
require('../js/physics.js');

const SSM = globalThis.SSM;

function runFullSalvo(state) {
  const stats = SSM.computeStats(state);
  const targets = new SSM.RangeTargets();
  let completedStats = null;

  const sim = new SSM.BallisticSimulation(targets, {
    onSalvoComplete(rs) {
      completedStats = rs;
    },
  });

  const ok = sim.launch(state, stats);
  assert.strictEqual(ok, true, 'Launch should succeed');

  let steps = 0;
  while (!completedStats && steps < 40000) {
    sim.step(1 / 60, 1);
    steps++;
  }

  assert.ok(completedStats, 'Salvo should complete and land on surface');
  assert.ok(Number.isFinite(completedStats.maxDistance), 'Distance must be finite');
  assert.ok(Number.isFinite(completedStats.totalDamage), 'Damage must be finite');
  return { completedStats, stats, simSeconds: steps / 60 };
}

console.log('--- Running Surface-to-Surface Missile Incremental Tests ---');

// 1. Starter launch sanity check
{
  const state = SSM.createInitialState();
  const { completedStats, stats, simSeconds } = runFullSalvo(state);
  const payout = SSM.calculateLaunchPayout(
    completedStats.maxDistance,
    completedStats.totalDamage,
    completedStats.targetBounty,
    stats
  );
  console.log(
    `Starter Launch: dist=${completedStats.maxDistance.toFixed(1)}m, dmg=${completedStats.totalDamage}, targets=${completedStats.targetsDestroyed}, payout=$${payout.totalPay}, realTime=${simSeconds.toFixed(2)}s`
  );
  assert.ok(completedStats.maxDistance > 120 && completedStats.maxDistance < 2500, 'Starter range should be reasonable');
  assert.ok(completedStats.totalDamage > 0, 'Starter launch should deal damage');
  assert.ok(payout.totalPay >= 15, 'First launch should earn enough for an initial upgrade!');
  assert.ok(simSeconds < 12, `Starter flight should feel snappy (<12s), got ${simSeconds.toFixed(2)}s`);
}

// 2. Further distance => strictly more money; more damage => strictly more money
{
  const state = SSM.createInitialState();
  const stats = SSM.computeStats(state);
  const p100 = SSM.calculateLaunchPayout(100, 100, 0, stats);
  const p500 = SSM.calculateLaunchPayout(500, 100, 0, stats);
  const p5000 = SSM.calculateLaunchPayout(5000, 100, 0, stats);
  assert.ok(p500.totalPay > p100.totalPay, '500m must pay more than 100m');
  assert.ok(p5000.totalPay > p500.totalPay, '5000m must pay more than 500m');
  assert.ok(p5000.distancePay > p500.distancePay, 'Distance pay must increase with distance');

  const pLowDmg = SSM.calculateLaunchPayout(1000, 100, 0, stats);
  const pHighDmg = SSM.calculateLaunchPayout(1000, 2000, 0, stats);
  assert.ok(pHighDmg.totalPay > pLowDmg.totalPay, 'Higher damage must pay more');
  assert.ok(pHighDmg.damagePay > pLowDmg.damagePay, 'Damage pay must increase with damage');
  console.log('✓ Payout monotonicity verified (distance & damage)');
}

// 3. Verify all 3 upgrade categories exist and function meaningfully
{
  const categories = new Set(SSM.UPGRADES.map((u) => u.category));
  assert.ok(categories.has('missile'), 'Must have missile upgrades');
  assert.ok(categories.has('launcher'), 'Must have launcher upgrades');
  assert.ok(categories.has('explosive'), 'Must have explosive upgrades');

  const baseState = SSM.createInitialState();
  const baseRun = runFullSalvo(baseState);

  // Missile upgrades improve range
  const missileState = SSM.createInitialState();
  missileState.levels.propellant = 3;
  missileState.levels.thruster = 3;
  missileState.levels.aerodynamics = 3;
  missileState.levels.stages = 2;
  const missileRun = runFullSalvo(missileState);
  assert.ok(
    missileRun.completedStats.maxDistance > baseRun.completedStats.maxDistance * 2.5,
    'Missile upgrades must substantially increase range'
  );
  console.log(
    `✓ Missile upgrades boosted range: ${baseRun.completedStats.maxDistance.toFixed(0)}m -> ${missileRun.completedStats.maxDistance.toFixed(0)}m (${missileRun.simSeconds.toFixed(2)}s flight)`
  );

  // Launcher upgrades improve launch speed, salvo count, reload, and contract pay
  const launcherState = SSM.createInitialState();
  launcherState.levels.launchRail = 4;
  launcherState.levels.railAssist = 2;
  launcherState.levels.salvoRack = 2;
  launcherState.levels.contracts = 3;
  launcherState.levels.autoloader = 2;
  const launcherRun = runFullSalvo(launcherState);
  assert.ok(launcherRun.stats.salvoCount === 3, 'Salvo rack lv2 should fire 3 missiles');
  assert.ok(launcherRun.completedStats.impacts >= 3, 'Multi-salvo should register >=3 impacts');
  assert.ok(launcherRun.stats.autoLaunchUnlocked, 'Auto-loader unlocks auto-launch');
  assert.ok(
    launcherRun.completedStats.maxDistance > baseRun.completedStats.maxDistance,
    'Launcher rail + EM assist should increase distance'
  );
  console.log(
    `✓ Launcher upgrades boosted salvo (${launcherRun.completedStats.impacts} impacts) & range -> ${launcherRun.completedStats.maxDistance.toFixed(0)}m`
  );

  // Explosive upgrades increase damage, blast radius, and cluster impacts
  const expState = SSM.createInitialState();
  expState.levels.warheadYield = 4;
  expState.levels.blastRadius = 4;
  expState.levels.thermobaric = 3;
  expState.levels.cluster = 2;
  expState.levels.tacticalCore = 1;
  const expRun = runFullSalvo(expState);
  assert.ok(
    expRun.completedStats.totalDamage > baseRun.completedStats.totalDamage * 8,
    'Explosive upgrades should massively multiply damage'
  );
  assert.ok(
    expRun.completedStats.impacts > 1,
    'Cluster submunitions should create multiple detonations'
  );
  console.log(
    `✓ Explosive upgrades boosted damage: ${baseRun.completedStats.totalDamage} -> ${expRun.completedStats.totalDamage} (${expRun.completedStats.impacts} detonations)`
  );
}

// 4. High-tier stress test (check finite flight & reasonable real-time warp at ICBM scale!)
{
  const highState = SSM.createInitialState();
  highState.levels.propellant = 12;
  highState.levels.thruster = 12;
  highState.levels.aerodynamics = 10;
  highState.levels.stages = 4;
  highState.levels.launchRail = 12;
  highState.levels.railAssist = 6;
  highState.levels.warheadYield = 12;
  highState.levels.blastRadius = 10;
  highState.levels.tacticalCore = 3;
  const highRun = runFullSalvo(highState);
  console.log(
    `✓ High-tier ICBM flight: dist=${SSM.formatDistance(highRun.completedStats.maxDistance)}, maxAlt=${SSM.formatDistance(highRun.completedStats.maxAltitude)}, dmg=${SSM.formatNumber(highRun.completedStats.totalDamage)}, realTime=${highRun.simSeconds.toFixed(2)}s`
  );
  assert.ok(highRun.completedStats.maxDistance > 25000, 'High-tier missile should exceed 25km prestige threshold');
  assert.ok(highRun.simSeconds < 35, `High-tier flight should remain crisp via warp (<35s), got ${highRun.simSeconds.toFixed(2)}s`);
}

// 5. Incremental progression loop check (25 launches buying cheapest upgrades greedily)
{
  const state = SSM.createInitialState();
  for (let i = 0; i < 25; i++) {
    const { completedStats, stats } = runFullSalvo(state);
    const payout = SSM.calculateLaunchPayout(
      completedStats.maxDistance,
      completedStats.totalDamage,
      completedStats.targetBounty,
      stats
    );
    state.money += payout.totalPay;
    state.totalMoneyEarned += payout.totalPay;
    if (completedStats.maxDistance > state.bestDistance) {
      state.bestDistance = completedStats.maxDistance;
    }
    for (const ms of SSM.MILESTONES) {
      if (!state.claimedMilestones[ms.id] && completedStats.maxDistance >= ms.distance) {
        state.claimedMilestones[ms.id] = true;
        state.money += ms.reward;
      }
    }
    // Greedily buy cheapest affordable upgrade
    let bought = true;
    while (bought) {
      bought = false;
      let bestDef = null;
      let bestCost = Infinity;
      for (const u of SSM.UPGRADES) {
        const lvl = state.levels[u.id];
        if (lvl >= u.maxLevel) continue;
        const c = SSM.getUpgradeCost(u, lvl);
        if (c <= state.money && c < bestCost) {
          bestCost = c;
          bestDef = u;
        }
      }
      if (bestDef) {
        SSM.buyUpgrade(state, bestDef.id);
        bought = true;
      }
    }
  }
  const totalLevels = Object.values(state.levels).reduce((a, b) => a + b, 0);
  console.log(
    `✓ 25-launch progression loop: bestDist=${SSM.formatDistance(state.bestDistance)}, upgradesBought=${totalLevels}, cashLeft=$${SSM.formatNumber(state.money)}`
  );
  assert.ok(totalLevels >= 12, 'Player should unlock a healthy pace of upgrades in 25 launches');
  assert.ok(state.bestDistance > 1500, 'Range should scale well past 1.5 km in 25 launches');
}

// 6. Prestige (Next-Gen R&D) balance & anti-exploit check
{
  const state = SSM.createInitialState();
  state.bestDistance = 30000;
  state.totalMoneyEarned = 80000;
  state.claimedMilestones['m_300'] = true;
  const req0 = SSM.getPrestigeRequirement(state);
  assert.strictEqual(req0, 25000, 'Gen 1 R&D requirement should start at 25 km');

  const gained1 = SSM.performPrestige(state);
  assert.ok(gained1 >= 3, 'First prestige should grant meaningful patents');
  assert.strictEqual(state.prestigeCount, 1);
  assert.strictEqual(state.claimedMilestones['m_300'], true, 'Milestones must persist across prestiges');

  const req1 = SSM.getPrestigeRequirement(state);
  assert.ok(req1 >= 55000, `Gen 2 R&D requirement should escalate significantly, got ${req1}`);

  // Launch 1 right after prestige must NOT immediately reach the next prestige requirement
  const postPrestigeLaunch = runFullSalvo(state);
  console.log(
    `✓ Post-prestige Gen 1 launch (patents=${state.patents}): dist=${SSM.formatDistance(postPrestigeLaunch.completedStats.maxDistance)} vs next goal ${SSM.formatDistance(req1)}`
  );
  assert.ok(
    postPrestigeLaunch.completedStats.maxDistance < req1 * 0.1,
    'Starter launch after prestige should never bypass the next R&D tier'
  );

  // Even with 100 patents after 5 prestiges, a starter Lv 0 missile must not bypass Gen 6 goal
  const highPrestige = SSM.createInitialState();
  highPrestige.patents = 100;
  highPrestige.prestigeCount = 5;
  const highReq = SSM.getPrestigeRequirement(highPrestige);
  const highStart = runFullSalvo(highPrestige);
  console.log(
    `✓ High-prestige (100 patents, Gen 6) starter launch: dist=${SSM.formatDistance(highStart.completedStats.maxDistance)} vs next goal ${SSM.formatDistance(highReq)}`
  );
  assert.ok(
    highStart.completedStats.maxDistance < highReq * 0.05,
    'High-patent starter rocket must still require upgrading to reach the next R&D goal'
  );
}

// 7. Weather wind physics check (Tailwind > Clear > Headwind)
{
  const sTail = SSM.createInitialState();
  sTail.weather = { id: 'tailwind', wind: 22, launchesLeft: 3 };
  const rTail = runFullSalvo(sTail);

  const sHead = SSM.createInitialState();
  sHead.weather = { id: 'headwind', wind: -16, launchesLeft: 3 };
  const rHead = runFullSalvo(sHead);

  assert.ok(
    rTail.completedStats.maxDistance > rHead.completedStats.maxDistance * 1.2,
    'Tailwind should carry missiles significantly further than headwind'
  );
  assert.ok(rHead.stats.contractMult > rTail.stats.contractMult, 'Headwind grants higher hazard pay');
  console.log(
    `✓ Weather physics verified: tailwind=${rTail.completedStats.maxDistance.toFixed(0)}m vs headwind=${rHead.completedStats.maxDistance.toFixed(0)}m`
  );
}

// 8. Special Ammo Modes + Boss Fortress persistence & shield shredding
{
  const state = SSM.createInitialState();
  state.levels.warheadYield = 4;
  state.levels.blastRadius = 4;
  state.levels.contracts = 3;
  state.selectedAmmo = 'emp';
  const stats = SSM.computeStats(state);
  assert.strictEqual(stats.ammoDef.id, 'emp', 'EMP ammo should be unlocked & active');

  const targets = new SSM.RangeTargets();
  targets.syncBossesFromState(state);
  const boss1 = targets.bosses[0]; // IRON BASTION at 1000m
  assert.strictEqual(boss1.shieldActive, true, 'Boss starts with shield active');

  // Directly test EMP impact at Boss #1 position (1000m)
  const sim = new SSM.BallisticSimulation(targets, {});
  sim.activeStats = stats;
  sim.runStats = { totalDamage: 0, bossDamage: 0, targetsDestroyed: 0, bossesDefeated: 0, targetBounty: 0, impacts: 0, impactPositions: [] };
  sim._handleImpact(boss1.x, 150, stats, 1.0, false, 300);
  targets.writeBossesToState(state);

  assert.strictEqual(boss1.shieldActive, false, 'EMP impact must shred Boss shield');
  assert.ok(boss1.hp < boss1.maxHp, 'Boss should take damage');
  assert.strictEqual(state.bossProgress[boss1.id].hp, Math.round(boss1.hp), 'Boss HP persists into state');

  // Test Incendiary spawns fireZones
  state.selectedAmmo = 'incendiary';
  const incStats = SSM.computeStats(state);
  sim._handleImpact(boss1.x, 150, incStats, 1.0, false, 300);
  assert.ok(sim.fireZones.length >= 1, 'Incendiary impact must spawn ground fireZones');
  console.log(`✓ Ammo modes & Boss Fortress shield/HP persistence verified (Boss HP: ${boss1.hp}/${boss1.maxHp})`);
}

// 9. Tactical Contracts & R&D Patent Tech Tree
{
  const state = SSM.createInitialState();
  assert.ok(state.activeContract, 'Initial state starts with an active contract');
  state.activeContract = { id: 'c_test', type: 'destroy', title: 'TEST', desc: 'Kill 2', goal: 2, progress: 0, reward: 500 };
  const done = SSM.advanceContractProgress(state, { maxDistance: 300, targetsDestroyed: 3, totalDamage: 500, bossDamage: 0 }, 'he');
  assert.ok(done && done.reward === 500, 'Completing contract should return reward');
  assert.strictEqual(state.money, 500, 'Contract reward added to money');
  assert.strictEqual(state.contractsCompleted, 1, 'Contract count incremented');
  assert.notStrictEqual(state.activeContract.id, 'c_test', 'New contract rolled automatically');

  // R&D Tech Tree purchase & prestige carryover
  state.patents = 12;
  state.totalPatentsEarned = 12;
  const payBefore = SSM.computeStats(state).prestigePayMult;
  assert.strictEqual(SSM.buyTechNode(state, 'ballisticComp'), true, 'Should buy Ballistic Computer (2 patents)');
  assert.strictEqual(SSM.buyTechNode(state, 'warChest'), true, 'Should buy Surplus War Chest (2 patents)');
  assert.strictEqual(SSM.buyTechNode(state, 'tacticalOverdrive'), true, 'Should buy Salvo Overdrive (6 patents)');
  const statsAfter = SSM.computeStats(state);
  assert.strictEqual(statsAfter.prestigePayMult, payBefore, 'Spending patents must preserve lifetime passive pay bonus');
  assert.strictEqual(statsAfter.hasBallisticComp, true, 'Ballistic Computer active');
  assert.strictEqual(statsAfter.salvoCount, 2, 'Salvo Overdrive adds +1 permanent missile');

  // Prestige with War Chest grants seed cash
  state.bestDistance = 30000;
  SSM.performPrestige(state);
  assert.strictEqual(state.money, 300, 'Surplus War Chest Lv 1 grants $300 start cash after prestige');
  console.log('✓ Tactical Contracts & R&D Patent Tech Tree verified!');
}

// 10. Boss Lock Firing-Solution & Throttle precision targeting for overpowered rockets!
{
  const state = SSM.createInitialState();
  // Wildly overpowered ~140 km ICBM
  state.levels.propellant = 12;
  state.levels.thruster = 12;
  state.levels.aerodynamics = 10;
  state.levels.stages = 4;
  state.levels.launchRail = 12;
  state.levels.railAssist = 6;
  state.levels.warheadYield = 8;
  state.levels.blastRadius = 4;
  state.levels.flares = 10; // Equipped with Chaff & Flares to evade Boss SAM air defenses
  state.selectedAmmo = 'bunkerBuster';
  const stats = SSM.computeStats(state);

  // Manual throttle reduces range smoothly while keeping 100% warhead yield
  state.throttle = 25;
  const throttled = SSM.applyPropulsionPower(stats, Math.pow(0.25, 1.85));
  assert.strictEqual(throttled.warheadDamage, stats.warheadDamage, 'Throttle must keep full warhead damage');
  const fullDist = SSM.BallisticSimulation.simulateTrajectoryPreview(45, stats, 40).estimatedDistance;
  const lowDist = SSM.BallisticSimulation.simulateTrajectoryPreview(45, throttled, 40).estimatedDistance;
  assert.ok(lowDist < fullDist * 0.2, '25% throttle must drastically shorten range');

  // Lock onto 1.0 km IRON BASTION, 5.0 km REDOUBT ALPHA, and 18.0 km AEGIS COMMAND with a 140 km ICBM!
  for (const boss of SSM.BOSS_FORTRESSES.slice(0, 3)) {
    const sol = SSM.BallisticSimulation.solveFiringSolution(boss.x, stats);
    assert.ok(sol, `140km ICBM must find a valid firing solution for ${boss.name} (${boss.x}m)`);

    const targets = new SSM.RangeTargets();
    targets.syncBossesFromState(state);
    let done = null;
    const sim = new SSM.BallisticSimulation(targets, { onSalvoComplete: (rs) => (done = rs) });
    sim.launch(state, stats, { bossSolution: sol });
    let steps = 0;
    while (!done && steps < 40000) {
      sim.step(1 / 60, 1);
      steps++;
    }
    assert.ok(done, `Locked strike on ${boss.name} must complete`);
    const err = Math.abs(done.maxDistance - boss.x);
    console.log(
      `✓ Boss Lock on ${boss.name} (${boss.x}m) using 140km ICBM: landed at ${done.maxDistance.toFixed(1)}m (err=${err.toFixed(1)}m), bossDmg=${done.bossDamage}, throttle=${sol.throttlePct}%`
    );
    assert.ok(err < Math.max(45, boss.width), `Locked strike must hit ${boss.name} accurately (err=${err.toFixed(1)}m)`);
    assert.ok(done.bossDamage > 0, `Locked strike must deal direct damage to ${boss.name}`);
  }
}

// 11. Tactical Nuke overpowered strike & upgradable cooldown check
{
  const state = SSM.createInitialState();
  const baseStats = SSM.computeStats(state);
  assert.strictEqual(baseStats.nukeCooldownMax, 90, 'Base nuke cooldown should be 90s');

  // Upgrading Nuke Enrichment reduces cooldown and boosts nuclear yield
  state.levels.nukeSilo = 8;
  const upgStats = SSM.computeStats(state);
  assert.ok(upgStats.nukeCooldownMax < 35, `Nuke Enrichment Lv 8 should cut cooldown below 35s, got ${upgStats.nukeCooldownMax}s`);
  assert.ok(upgStats.nukeYieldMult > baseStats.nukeYieldMult, 'Nuke Enrichment should boost nuclear yield');

  // Cannot arm nuke while on cooldown
  state.nukeCooldownRemaining = 20;
  state.nukeArmed = true;
  assert.strictEqual(SSM.computeStats(state).isNukeArmed, false, 'Nuke cannot arm while cooling down');

  // Arm nuke when ready & compare strike vs standard HE
  state.nukeCooldownRemaining = 0;
  state.nukeArmed = false;
  const heRun = runFullSalvo(state);

  state.nukeArmed = true;
  const nukeStats = SSM.computeStats(state);
  assert.strictEqual(nukeStats.isNukeArmed, true, 'Nuke should arm when cooldown is 0');
  assert.strictEqual(nukeStats.ammoDef.id, 'nuke');
  const nukeRun = runFullSalvo(state);
  console.log(
    `✓ Tactical Nuke strike vs HE: dist ${heRun.completedStats.maxDistance.toFixed(0)}m -> ${nukeRun.completedStats.maxDistance.toFixed(0)}m, dmg ${heRun.completedStats.totalDamage} -> ${nukeRun.completedStats.totalDamage}, CD Lv0=90s -> Lv8=${upgStats.nukeCooldownMax}s`
  );
  assert.ok(
    nukeRun.completedStats.totalDamage > heRun.completedStats.totalDamage * 8,
    'Tactical Nuke must deliver massive overpowered damage compared to standard HE'
  );
}

// 12. Regression: Steep high-altitude multi-salvo + cluster bombs must NEVER hang or take ages to fall!
{
  const state = SSM.createInitialState();
  state.launchAngle = 72; // Very steep high-arc launch!
  state.levels.propellant = 12;
  state.levels.thruster = 12;
  state.levels.aerodynamics = 6;
  state.levels.stages = 4;
  state.levels.salvoRack = 4; // 5-missile salvo with spread!
  state.levels.cluster = 4;   // Cluster submunitions on every missile!
  const res = runFullSalvo(state);
  console.log(
    `✓ Steep 72° 5-salvo + cluster flight: maxAlt=${SSM.formatDistance(res.completedStats.maxAltitude)}, dist=${SSM.formatDistance(res.completedStats.maxDistance)}, realTime=${res.simSeconds.toFixed(2)}s`
  );
  assert.ok(
    res.simSeconds < 12,
    `Steep multi-salvo + cluster flight must complete quickly (<12s), got ${res.simSeconds.toFixed(2)}s`
  );
}

// 13. Direct-Hit Crit, Volatile Fuel Depot Chain-Reaction, SAM Air Defenses, Auto-Buyer, Offline & Hall of Fame
{
  // Direct-Hit Crit & Chain-Reaction test
  const state = SSM.createInitialState();
  state.levels.warheadYield = 6;
  state.levels.blastRadius = 3;
  const stats = SSM.computeStats(state);
  const targets = new SSM.RangeTargets();
  targets.ensureGeneratedTo(3000);

  // Inject two neighboring fuel depots to guarantee a direct crit + chain reaction cascade
  const fd1 = { id: 9991, x: 800, type: 'fuelDepot', name: 'Fuel Depot', width: 44, height: 28, volatile: true, maxHp: 50, hp: 50, bounty: 100, destroyed: false, hitFlash: 0 };
  const fd2 = { id: 9992, x: 890, type: 'fuelDepot', name: 'Fuel Depot', width: 44, height: 28, volatile: true, maxHp: 50, hp: 50, bounty: 100, destroyed: false, hitFlash: 0 };
  targets.targets.push(fd1, fd2);
  targets.targets.sort((a, b) => a.x - b.x);

  const sim = new SSM.BallisticSimulation(targets, {});
  sim.activeStats = stats;
  sim.phase = 'flying';
  sim.runStats = { totalDamage: 0, bossDamage: 0, targetsDestroyed: 0, bossesDefeated: 0, targetBounty: 0, impacts: 0, crits: 0, maxChain: 0, samsFired: 0, samsEvaded: 0, samsIntercepted: 0, impactPositions: [] };
  sim._handleImpact(800, 140, stats, 1.0, false, 300);
  assert.ok(sim.runStats.crits >= 1, 'Direct impact on Fuel Depot must score a Bullseye Crit');
  assert.ok(sim.pendingChains.length >= 1, 'Destroying a volatile Fuel Depot must queue a chain explosion');
  // Step simulation so chain cascade resolves
  for (let i = 0; i < 60; i++) sim.step(1 / 60, 1);
  assert.strictEqual(fd2.destroyed, true, 'Chain explosion must destroy neighboring Fuel Depot');
  assert.ok(sim.runStats.maxChain >= 1, 'Chain combo counter should increment');
  console.log(`✓ Direct-Hit Crit (${sim.runStats.crits}) & Chain-Reaction (chain=${sim.runStats.maxChain}) verified!`);

  // Flare Upgrade, Auto-Buyer, Offline Earnings & Hall of Fame
  state.patents = 10;
  state.totalPatentsEarned = 10;
  assert.strictEqual(SSM.buyTechNode(state, 'autoBuyer'), true, 'Should unlock Auto-Buyer tech');
  state.autoBuy = true;
  state.money = 2000;
  const bought = SSM.runAutoBuyer(state);
  assert.ok(bought >= 3, 'Auto-Buyer should purchase multiple affordable upgrades');

  state.levels.flares = 5;
  const flareStats = SSM.computeStats(state);
  assert.ok(flareStats.flareCharges >= 3 && flareStats.flareEvadeChance >= 0.6, 'Chaff & Flares upgrade must grant decoy charges & evade chance');

  state.launches = 10;
  state.bestDistance = 2500;
  state.bestDamage = 1200;
  state.lastSavedAt = Date.now() - 600 * 1000; // 10 min ago
  const offline = SSM.calculateOfflineEarnings(state, Date.now());
  assert.ok(offline && offline.earned > 0, 'Offline earnings should compute positive reward after 10 min away');

  SSM.recordHallOfFame(state, { distance: 2500, damage: 1200, totalPay: 850, ammoId: 'emp', maxChain: 2 });
  assert.strictEqual(state.hallOfFame.length, 1, 'Hall of Fame records landmark strike');
  console.log(`✓ Flares (${flareStats.flareCharges} charges), Auto-Buyer (${bought} bought), Offline (+$${offline.earned}) & Hall of Fame verified!`);
}

// 14. Smooth time-warp transition test (zero discontinuous jump when rocket stops accelerating!)
{
  const state = SSM.createInitialState();
  state.levels.propellant = 5;
  state.levels.thruster = 6;
  const stats = SSM.computeStats(state);
  const targets = new SSM.RangeTargets();
  let done = false;
  const sim = new SSM.BallisticSimulation(targets, { onSalvoComplete: () => (done = true) });
  sim.launch(state, stats);

  let prevWarp = sim.currentWarp;
  let maxRatio = 1;
  while (!done) {
    sim.step(1 / 60, 1);
    const cur = sim.currentWarp;
    if (prevWarp > 0 && cur > 0) {
      const ratio = Math.max(cur / prevWarp, prevWarp / cur);
      if (ratio > maxRatio) maxRatio = ratio;
    }
    prevWarp = cur;
  }
  console.log(`✓ Time-warp smoothness verified: max single-frame warp ratio = ${maxRatio.toFixed(3)}x`);
  assert.ok(maxRatio < 1.35, `Time-warp must transition smoothly without jumps, got ${maxRatio.toFixed(3)}x`);
}

// 15. Creative upgrades check: Glide Wings, Skip-Bomb, Seismic Quakes, Laser Paint, Overclock & Scrap Siphon
{
  // Glide Wings extend range meaningfully
  const baseSt = SSM.createInitialState();
  baseSt.levels.thruster = 3;
  baseSt.levels.propellant = 3;
  const baseRes = runFullSalvo(baseSt);

  const glideSt = SSM.createInitialState();
  glideSt.levels.thruster = 3;
  glideSt.levels.propellant = 3;
  glideSt.levels.glideWings = 6;
  const glideRes = runFullSalvo(glideSt);
  assert.ok(
    glideRes.completedStats.maxDistance > baseRes.completedStats.maxDistance * 1.15,
    'Glide Wings must meaningfully extend range'
  );

  // Skip-Bomb Warhead skips across ground & triggers multiple detonations
  const skipSt = SSM.createInitialState();
  skipSt.levels.thruster = 4;
  skipSt.levels.skipHull = 3;
  skipSt.levels.seismicCharge = 3;
  skipSt.levels.laserDesignator = 3;
  skipSt.levels.scrapSiphon = 5;
  skipSt.levels.overclockCap = 5;
  const skipRes = runFullSalvo(skipSt);
  assert.ok(skipRes.completedStats.skips >= 2, `Skip-Bomb lv3 should bounce >=2 times, got ${skipRes.completedStats.skips}`);
  assert.ok(skipRes.completedStats.quakes >= 2, `Seismic Tremor Core lv3 should trigger >=2 aftershocks, got ${skipRes.completedStats.quakes}`);
  assert.ok(skipRes.stats.laserBonusMult > 1.5, 'Orbital Laser Paint should multiply painted target damage');
  assert.ok(skipRes.stats.scrapBountyMult > 1.5 && skipRes.stats.crateChance > 0, 'Scrap Siphon should boost bounties and crate chance');
  console.log(
    `✓ Creative upgrades verified: Glide ${baseRes.completedStats.maxDistance.toFixed(0)}m -> ${glideRes.completedStats.maxDistance.toFixed(0)}m | Skips=${skipRes.completedStats.skips} | Quakes=${skipRes.completedStats.quakes}`
  );
}

console.log('ALL TESTS PASSED!');
