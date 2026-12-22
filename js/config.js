(function (root) {
  'use strict';

  const SSM = (root.SSM = root.SSM || {});

  // Physics & World Constants
  const CONSTANTS = {
    GRAVITY: 9.81, // m/s^2
    BASE_AIR_DENSITY: 1.225, // kg/m^3 at sea level
    SCALE_HEIGHT: 8500, // m atmospheric scale height
    FIXED_DT: 1 / 60,
    BASE_MISSILE_MASS: 120, // kg
    MIN_ANGLE: 15,
    MAX_ANGLE: 75,
    DEFAULT_ANGLE: 45,
    SAVE_KEY: 'ssm_ballistic_incremental_v1',
    PRESTIGE_UNLOCK_DISTANCE: 25000, // 25 km
  };

  // Upgrade definitions across 3 required categories: missile, launcher, explosive
  const UPGRADES = [
    // ================= MISSILE =================
    {
      id: 'propellant',
      category: 'missile',
      name: 'Propellant Tank',
      shortLabel: 'Fuel',
      icon: '⛽',
      description: 'Extends rocket engine burn duration for longer sustained acceleration.',
      baseCost: 15,
      costMult: 1.62,
      maxLevel: 50,
      effectSummary: (lvl) => `${(1.3 + lvl * 0.18).toFixed(2)}s burn`,
    },
    {
      id: 'thruster',
      category: 'missile',
      name: 'Rocket Thruster',
      shortLabel: 'Thrust',
      icon: '🔥',
      description: 'Increases engine thrust force, dramatically boosting velocity and range.',
      baseCost: 22,
      costMult: 1.66,
      maxLevel: 50,
      effectSummary: (lvl) => `${formatNumber(Math.round(2200 * Math.pow(1.11, lvl)))} N`,
    },
    {
      id: 'aerodynamics',
      category: 'missile',
      name: 'Aero Nosecone',
      shortLabel: 'Aero',
      icon: '📐',
      description: 'Streamlines the airframe to slash atmospheric drag at high velocities.',
      baseCost: 55,
      costMult: 1.72,
      maxLevel: 30,
      effectSummary: (lvl) => `-${Math.round((1 - Math.pow(0.89, lvl)) * 100)}% drag`,
    },
    {
      id: 'stages',
      category: 'missile',
      name: 'Booster Stages',
      shortLabel: 'Stages',
      icon: '🚀',
      description: 'Adds detachable upper booster stages that ignite sequentially mid-flight.',
      baseCost: 500,
      costMult: 5.5,
      maxLevel: 6,
      effectSummary: (lvl) => `${1 + lvl} stage${lvl === 0 ? '' : 's'}`,
    },
    {
      id: 'guidance',
      category: 'missile',
      name: 'Guidance Fins',
      shortLabel: 'Guidance',
      icon: '🎯',
      description: 'Terminal homing adjusts descent toward nearby structures for bonus direct hits.',
      baseCost: 220,
      costMult: 1.85,
      maxLevel: 20,
      effectSummary: (lvl) =>
        lvl === 0 ? 'Unguided' : `${Math.round(lvl * 18)}m lock-on`,
    },
    {
      id: 'flares',
      category: 'missile',
      name: 'Chaff & Flares',
      shortLabel: 'Flares',
      icon: '✨',
      description: 'Automatically deploys decoy flares to spoof enemy SAM interceptor missiles.',
      baseCost: 380,
      costMult: 2.05,
      maxLevel: 12,
      effectSummary: (lvl) =>
        lvl === 0 ? 'No decoys' : `${Math.min(95, 35 + lvl * 6)}% evade · ${1 + Math.floor(lvl / 2)} flares`,
    },
    {
      id: 'glideWings',
      category: 'missile',
      name: 'Deployable Glide Wings',
      shortLabel: 'Glider',
      icon: '🪽',
      description: 'Spring-loaded wings unfold on descent to generate lift and surf much further downrange.',
      baseCost: 320,
      costMult: 1.9,
      maxLevel: 15,
      effectSummary: (lvl) => (lvl === 0 ? 'None' : `+${Math.round(lvl * 14)}% glide lift`),
    },
    {
      id: 'skipHull',
      category: 'missile',
      name: 'Skip-Bomb Warhead',
      shortLabel: 'Skips',
      icon: '🪨',
      description: 'Reinforced hull bounces across the terrain on impact, detonating on every skip!',
      baseCost: 900,
      costMult: 3.4,
      maxLevel: 5,
      effectSummary: (lvl) => (lvl === 0 ? 'No bounce' : `${lvl} ground skip${lvl === 1 ? '' : 's'}`),
    },

    // ================= LAUNCHER =================
    {
      id: 'launchRail',
      category: 'launcher',
      name: 'Hydraulic Rail',
      shortLabel: 'Rail',
      icon: '🏗️',
      description: 'Increases initial launch impulse straight off the pad.',
      baseCost: 20,
      costMult: 1.6,
      maxLevel: 40,
      effectSummary: (lvl) => `${Math.round(24 + lvl * 8)} m/s kick`,
    },
    {
      id: 'railAssist',
      category: 'launcher',
      name: 'EM Sabot Assist',
      shortLabel: 'EM Assist',
      icon: '⚡',
      description: 'Electromagnetic launch coils multiply launch exit velocity.',
      baseCost: 350,
      costMult: 2.25,
      maxLevel: 20,
      effectSummary: (lvl) => `${(1 + lvl * 0.18).toFixed(2)}x kick`,
    },
    {
      id: 'autoloader',
      category: 'launcher',
      name: 'Auto-Loader Crew',
      shortLabel: 'Reload',
      icon: '⚙️',
      description: 'Cuts reload cooldown between launches. Level 1 unlocks Auto-Fire!',
      baseCost: 85,
      costMult: 1.75,
      maxLevel: 15,
      effectSummary: (lvl) => `${Math.max(0.15, 2.2 * Math.pow(0.84, lvl)).toFixed(2)}s reload`,
    },
    {
      id: 'contracts',
      category: 'launcher',
      name: 'Range Telemetry',
      shortLabel: 'Contracts',
      icon: '📡',
      description: 'Improves defense contract payouts per kilometer and per damage dealt.',
      baseCost: 110,
      costMult: 1.82,
      maxLevel: 35,
      effectSummary: (lvl) => `${(Math.pow(1.26, lvl)).toFixed(2)}x pay`,
    },
    {
      id: 'salvoRack',
      category: 'launcher',
      name: 'Multi-Salvo Rack',
      shortLabel: 'Salvo',
      icon: '🎆',
      description: 'Fires multiple missiles in a rapid ripple salvo per launch!',
      baseCost: 1200,
      costMult: 5.5,
      maxLevel: 5,
      effectSummary: (lvl) => `${1 + lvl} missile${lvl === 0 ? '' : 's'}/salvo`,
    },
    {
      id: 'overclockCap',
      category: 'launcher',
      name: 'Overclock Capacitor',
      shortLabel: 'Overclock',
      icon: '⚡',
      description: 'Chance to supercharge a launch with +30% exit speed & +40% bonus warhead power!',
      baseCost: 260,
      costMult: 1.85,
      maxLevel: 15,
      effectSummary: (lvl) => (lvl === 0 ? '0% chance' : `${Math.min(75, 10 + lvl * 5)}% surge`),
    },
    {
      id: 'laserDesignator',
      category: 'launcher',
      name: 'Orbital Laser Paint',
      shortLabel: 'Laser',
      icon: '🛰️',
      description: 'Satellite fires a targeting laser onto nearby bases for massive painted-target damage!',
      baseCost: 750,
      costMult: 2.2,
      maxLevel: 12,
      effectSummary: (lvl) => (lvl === 0 ? 'Offline' : `+${lvl * 25}% painted dmg`),
    },

    // ================= EXPLOSIVE =================
    {
      id: 'warheadYield',
      category: 'explosive',
      name: 'HE Warhead',
      shortLabel: 'Yield',
      icon: '💣',
      description: 'Increases raw explosive yield for massive impact and structure damage.',
      baseCost: 18,
      costMult: 1.54,
      maxLevel: 50,
      effectSummary: (lvl) => `${formatNumber(Math.round(45 * Math.pow(1.36, lvl)))} DMG`,
    },
    {
      id: 'blastRadius',
      category: 'explosive',
      name: 'Fragmentation Shell',
      shortLabel: 'Radius',
      icon: '💥',
      description: 'Expands lethal shockwave radius to shred multiple targets at once.',
      baseCost: 45,
      costMult: 1.68,
      maxLevel: 30,
      effectSummary: (lvl) => `${Math.round(35 + lvl * 22 + Math.pow(lvl, 1.55) * 4)}m radius`,
    },
    {
      id: 'thermobaric',
      category: 'explosive',
      name: 'Thermobaric Core',
      shortLabel: 'Kinetic',
      icon: '☄️',
      description: 'Converts high-speed kinetic impact energy into devastating overpressure.',
      baseCost: 160,
      costMult: 1.78,
      maxLevel: 25,
      effectSummary: (lvl) => `+${Math.round(lvl * 32)}% kinetic dmg`,
    },
    {
      id: 'cluster',
      category: 'explosive',
      name: 'Cluster Submunitions',
      shortLabel: 'Cluster',
      icon: '🧨',
      description: 'Splits before impact to rain secondary bomblets across the target zone.',
      baseCost: 650,
      costMult: 2.8,
      maxLevel: 10,
      effectSummary: (lvl) => (lvl === 0 ? 'None' : `${2 + lvl * 2} bomblets`),
    },
    {
      id: 'tacticalCore',
      category: 'explosive',
      name: 'Fusion Core',
      shortLabel: 'Fusion',
      icon: '☢️',
      description: 'Next-gen fissile/fusion payload multiplying total warhead devastation.',
      baseCost: 4500,
      costMult: 4.2,
      maxLevel: 15,
      effectSummary: (lvl) => `${Math.pow(1.85, lvl).toFixed(1)}x yield`,
    },
    {
      id: 'nukeSilo',
      category: 'explosive',
      name: 'Nuke Enrichment',
      shortLabel: 'Nuke CD',
      icon: '☢️',
      description: 'Cuts Tactical Nuke re-arm cooldown and boosts atomic yield.',
      baseCost: 350,
      costMult: 2.05,
      maxLevel: 15,
      effectSummary: (lvl) =>
        `${Math.max(12, Math.round(90 * Math.pow(0.87, lvl)))}s CD · ${(6.5 + lvl * 0.75).toFixed(1)}x`,
    },
    {
      id: 'seismicCharge',
      category: 'explosive',
      name: 'Seismic Tremor Core',
      shortLabel: 'Quake',
      icon: '🌋',
      description: 'Impacts unleash rolling subterranean earthquake aftershocks across a wider radius!',
      baseCost: 520,
      costMult: 2.6,
      maxLevel: 8,
      effectSummary: (lvl) =>
        lvl === 0 ? 'None' : `${Math.min(4, 1 + Math.floor((lvl - 1) / 2))} tremor${lvl > 2 ? 's' : ''} · ${Math.round(25 + lvl * 10)}% dmg`,
    },
    {
      id: 'scrapSiphon',
      category: 'explosive',
      name: 'Salvage Scrap Siphon',
      shortLabel: 'Salvage',
      icon: '🧲',
      description: 'Harvests extra cash from destroyed debris with a chance for Supply Crate Jackpots!',
      baseCost: 290,
      costMult: 1.9,
      maxLevel: 15,
      effectSummary: (lvl) =>
        lvl === 0 ? '0% bonus' : `+${lvl * 18}% scrap · ${Math.min(45, lvl * 3)}% crate`,
    },
  ];

  // Distance Milestones (cumulative progress rewards)
  const MILESTONES = [
    { id: 'm_300', distance: 300, label: '300 m', title: 'Backyard Artillery', reward: 35 },
    { id: 'm_750', distance: 750, label: '750 m', title: 'Proving Grounds', reward: 110 },
    { id: 'm_1500', distance: 1500, label: '1.5 km', title: 'Beyond Visual Range', reward: 280 },
    { id: 'm_4000', distance: 4000, label: '4 km', title: 'Tactical Battery', reward: 850 },
    { id: 'm_10000', distance: 10000, label: '10 km', title: 'Short-Range Ballistic', reward: 2600 },
    { id: 'm_25000', distance: 25000, label: '25 km', title: 'Stratospheric Arc', reward: 8500 },
    { id: 'm_60000', distance: 60000, label: '60 km', title: 'Mesosphere Breacher', reward: 28000 },
    { id: 'm_150000', distance: 150000, label: '150 km', title: 'Karman Line Crosser', reward: 95000 },
    { id: 'm_400000', distance: 400000, label: '400 km', title: 'Theater Ballistic', reward: 350000 },
    { id: 'm_1000000', distance: 1000000, label: '1,000 km', title: 'Continental Strike', reward: 1400000 },
    { id: 'm_3000000', distance: 3000000, label: '3,000 km', title: 'Intercontinental', reward: 6000000 },
  ];

  // Target archetypes along the proving range
  const TARGET_ARCHETYPES = [
    {
      type: 'barricade',
      name: 'Timber Barricade',
      minDist: 100,
      maxDist: 1200,
      width: 24,
      height: 16,
      baseHp: 35,
      rewardFactor: 1.0,
      color: '#a37b52',
      accent: '#6e4e2e',
    },
    {
      type: 'outpost',
      name: 'Sandbag Outpost',
      minDist: 250,
      maxDist: 3500,
      width: 38,
      height: 24,
      baseHp: 90,
      rewardFactor: 1.35,
      color: '#c2a878',
      accent: '#78684b',
    },
    {
      type: 'fuelDepot',
      name: 'Fuel Depot',
      minDist: 500,
      maxDist: 15000,
      width: 44,
      height: 28,
      baseHp: 140,
      rewardFactor: 1.85,
      volatile: true,
      color: '#c94c38',
      accent: '#e8b339',
    },
    {
      type: 'radar',
      name: 'Radar Array',
      minDist: 1200,
      maxDist: 45000,
      width: 42,
      height: 44,
      baseHp: 340,
      rewardFactor: 2.1,
      color: '#8899a6',
      accent: '#38bdf8',
    },
    {
      type: 'bunker',
      name: 'Armored Bunker',
      minDist: 3000,
      maxDist: 180000,
      width: 64,
      height: 30,
      baseHp: 950,
      rewardFactor: 2.6,
      armored: true,
      color: '#64748b',
      accent: '#334155',
    },
    {
      type: 'hangar',
      name: 'Command Hangar',
      minDist: 12000,
      maxDist: 600000,
      width: 82,
      height: 42,
      baseHp: 3200,
      rewardFactor: 3.2,
      armored: true,
      color: '#52606d',
      accent: '#f59e0b',
    },
    {
      type: 'citadel',
      name: 'Fortress Citadel',
      minDist: 50000,
      maxDist: Infinity,
      width: 100,
      height: 62,
      baseHp: 12000,
      rewardFactor: 4.5,
      armored: true,
      color: '#3f4c59',
      accent: '#ef4444',
    },
  ];

  // Weather conditions that rotate dynamically across proving runs
  const WEATHER_TYPES = [
    {
      id: 'clear',
      name: 'CLEAR SKIES',
      short: 'CLEAR',
      windMin: -3,
      windMax: 4,
      highWindBonus: 0,
      dragMult: 1.0,
      payMult: 1.0,
      empBonus: 1.0,
      color: '#38bdf8',
      desc: 'Calm winds and standard ballistic drag.',
    },
    {
      id: 'tailwind',
      name: 'TAILWIND',
      short: 'TAILWIND',
      windMin: 12,
      windMax: 24,
      highWindBonus: 6,
      dragMult: 0.94,
      payMult: 1.05,
      empBonus: 1.0,
      color: '#4ade80',
      desc: 'Strong tailwind carries missiles further downrange.',
    },
    {
      id: 'headwind',
      name: 'HEADWIND GUSTS',
      short: 'HEADWIND',
      windMin: -18,
      windMax: -10,
      highWindBonus: -4,
      dragMult: 1.07,
      payMult: 1.25,
      empBonus: 1.0,
      color: '#f59e0b',
      desc: 'Heavy headwinds (+25% hazard contract pay!).',
    },
    {
      id: 'jetstream',
      name: 'JET STREAM',
      short: 'JET STREAM',
      windMin: 6,
      windMax: 12,
      highWindBonus: 34,
      dragMult: 0.92,
      payMult: 1.1,
      empBonus: 1.0,
      color: '#22d3ee',
      desc: 'Fierce upper-altitude tailwind above 1 km!',
    },
    {
      id: 'ionstorm',
      name: 'ION STORM',
      short: 'ION STORM',
      windMin: -5,
      windMax: 8,
      highWindBonus: 0,
      dragMult: 1.0,
      payMult: 1.28,
      empBonus: 1.45,
      color: '#c084fc',
      desc: 'Charged atmosphere (+28% pay, +45% EMP yield!).',
    },
  ];

  // Switchable tactical warhead ammo modes
  const AMMO_TYPES = [
    {
      id: 'he',
      name: 'STD HE',
      fullName: 'Standard HE',
      desc: 'Balanced explosive yield & blast radius.',
      color: '#f97316',
      damageMult: 1.0,
      radiusMult: 1.0,
      armorMult: 1.0,
      payMult: 1.0,
      shredsShield: false,
      burnTicks: 0,
      unlockText: 'Always unlocked',
      isUnlocked: () => true,
    },
    {
      id: 'bunkerBuster',
      name: 'BUSTER',
      fullName: 'Bunker Buster',
      desc: '2.5x armor damage & pierces Boss Shields. Tighter blast.',
      color: '#facc15',
      damageMult: 1.25,
      radiusMult: 0.65,
      armorMult: 2.5,
      payMult: 1.05,
      shredsShield: true,
      burnTicks: 0,
      unlockText: 'HE Warhead Lv 2',
      isUnlocked: (state) => (state.levels.warheadYield || 0) >= 2 || (state.prestigeCount || 0) >= 1,
    },
    {
      id: 'incendiary',
      name: 'NAPALM',
      fullName: 'Incendiary Napalm',
      desc: '1.4x wider blast + blazing ground fire deals DoT damage.',
      color: '#ef4444',
      damageMult: 0.85,
      radiusMult: 1.4,
      armorMult: 0.9,
      payMult: 1.1,
      shredsShield: false,
      burnTicks: 4,
      unlockText: 'Frag Shell Lv 2',
      isUnlocked: (state) => (state.levels.blastRadius || 0) >= 2 || (state.prestigeCount || 0) >= 1,
    },
    {
      id: 'emp',
      name: 'EMP',
      fullName: 'EMP Shockwave',
      desc: '1.75x radius, disables Boss Shields & +22% salvage pay.',
      color: '#38bdf8',
      damageMult: 0.92,
      radiusMult: 1.75,
      armorMult: 1.65,
      payMult: 1.22,
      shredsShield: true,
      burnTicks: 0,
      unlockText: 'Contracts Lv 2 or Kinetic Lv 1',
      isUnlocked: (state) =>
        (state.levels.contracts || 0) >= 2 ||
        (state.levels.thermobaric || 0) >= 1 ||
        (state.prestigeCount || 0) >= 1,
    },
  ];

  // Special cooldown-gated Tactical Nuke warhead definition
  const NUKE_AMMO = {
    id: 'nuke',
    name: 'NUKE',
    fullName: 'Tactical Nuke',
    desc: 'Overpowered atomic strike with massive mushroom cloud blast, shield shatter & +50% pay!',
    color: '#84cc16',
    damageMult: 6.5,
    radiusMult: 2.75,
    armorMult: 2.4,
    payMult: 1.5,
    shredsShield: true,
    burnTicks: 3,
  };

  // Persistent Armored Boss Fortresses placed at landmark ranges
  const BOSS_FORTRESSES = [
    { id: 'boss_1', name: 'IRON BASTION', x: 1000, maxHp: 1800, shield: 0.35, bounty: 950, width: 110, height: 64 },
    { id: 'boss_2', name: 'REDOUBT ALPHA', x: 5000, maxHp: 10500, shield: 0.4, bounty: 5200, width: 130, height: 74 },
    { id: 'boss_3', name: 'AEGIS COMMAND', x: 18000, maxHp: 62000, shield: 0.45, bounty: 26000, width: 150, height: 82 },
    { id: 'boss_4', name: 'TITAN CITADEL', x: 60000, maxHp: 360000, shield: 0.5, bounty: 130000, width: 170, height: 92 },
    { id: 'boss_5', name: 'ORBITAL BASTION', x: 200000, maxHp: 2200000, shield: 0.55, bounty: 700000, width: 190, height: 102 },
    { id: 'boss_6', name: 'OMEGA DREADNOUGHT', x: 750000, maxHp: 15000000, shield: 0.6, bounty: 4000000, width: 210, height: 112 },
  ];

  // Spendable Next-Gen R&D Patent Tech Tree
  const TECH_TREE = [
    {
      id: 'ballisticComp',
      name: 'Ballistic Computer',
      desc: 'Projects exact impact crosshair & target lock preview on the proving ground.',
      baseCost: 2,
      costMult: 1,
      maxLevel: 1,
      effectSummary: (lvl) => (lvl > 0 ? 'ACTIVE' : 'Impact reticle'),
    },
    {
      id: 'warChest',
      name: 'Surplus War Chest',
      desc: 'Start every Next-Gen R&D generation with instant seed capital.',
      baseCost: 2,
      costMult: 2.0,
      maxLevel: 5,
      effectSummary: (lvl) => (lvl === 0 ? '$0 start' : `${formatMoney(300 * Math.pow(4, lvl - 1))} start`),
    },
    {
      id: 'titaniumHull',
      name: 'Titanium Airframes',
      desc: 'Permanently cuts atmospheric drag -10% & boosts thrust +10% per level.',
      baseCost: 3,
      costMult: 1.75,
      maxLevel: 5,
      effectSummary: (lvl) => `+${lvl * 10}% thrust / -${Math.round((1 - Math.pow(0.9, lvl)) * 100)}% drag`,
    },
    {
      id: 'salvageDrones',
      name: 'Salvage Drones',
      desc: 'Increases destroyed structure & Boss Fortress bounties by +40% per level.',
      baseCost: 3,
      costMult: 1.75,
      maxLevel: 5,
      effectSummary: (lvl) => `+${lvl * 40}% bounties`,
    },
    {
      id: 'rapidTelemetry',
      name: 'Rapid Telemetry',
      desc: 'Unlocks Auto-Fire from Lv 0 on fresh runs & cuts reload time -20% per level.',
      baseCost: 4,
      costMult: 2.0,
      maxLevel: 3,
      effectSummary: (lvl) => (lvl === 0 ? 'Locked' : `Auto-Fire + -${Math.round((1 - Math.pow(0.8, lvl)) * 100)}% reload`),
    },
    {
      id: 'orbitalReentry',
      name: 'Orbital Re-Entry',
      desc: 'Missiles peaking above 10 km gain +35% damage & +25% range pay per level.',
      baseCost: 5,
      costMult: 1.85,
      maxLevel: 5,
      effectSummary: (lvl) => `+${lvl * 35}% dmg / +${lvl * 25}% pay`,
    },
    {
      id: 'tacticalOverdrive',
      name: 'Salvo Overdrive',
      desc: 'Permanently adds +1 extra bonus missile to every launch salvo.',
      baseCost: 6,
      costMult: 2.2,
      maxLevel: 3,
      effectSummary: (lvl) => `+${lvl} bonus missile${lvl === 1 ? '' : 's'}`,
    },
    {
      id: 'contractBroker',
      name: 'Contract Broker',
      desc: 'Boosts all Tactical Contract mission payouts by +50% per level.',
      baseCost: 4,
      costMult: 1.75,
      maxLevel: 5,
      effectSummary: (lvl) => `+${lvl * 50}% mission pay`,
    },
    {
      id: 'autoBuyer',
      name: 'Command Auto-Buyer',
      desc: 'Unlocks an AUTO-BUY toggle that automatically purchases affordable upgrades after every strike.',
      baseCost: 3,
      costMult: 1,
      maxLevel: 1,
      effectSummary: (lvl) => (lvl > 0 ? 'UNLOCKED' : 'Auto-upgrade'),
    },
  ];

  function getTechCost(techDef, currentLevel) {
    return Math.max(1, Math.round(techDef.baseCost * Math.pow(techDef.costMult, currentLevel)));
  }

  // Formatting utilities
  function formatNumber(n) {
    if (!Number.isFinite(n)) return '0';
    const abs = Math.abs(n);
    const sign = n < 0 ? '-' : '';
    if (abs < 1000) return sign + Math.round(abs).toString();
    const suffixes = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp'];
    const tier = Math.min(Math.floor(Math.log10(abs) / 3), suffixes.length - 1);
    const scaled = abs / Math.pow(1000, tier);
    const decimals = scaled >= 100 ? 0 : scaled >= 10 ? 1 : 2;
    return sign + scaled.toFixed(decimals) + suffixes[tier];
  }

  function formatMoney(n) {
    return '$' + formatNumber(n);
  }

  function formatDistance(meters) {
    if (!Number.isFinite(meters) || meters < 0) return '0 m';
    if (meters < 1000) return `${Math.round(meters)} m`;
    const km = meters / 1000;
    if (km < 100) return `${km.toFixed(2)} km`;
    if (km < 1000) return `${km.toFixed(1)} km`;
    return `${formatNumber(km)} km`;
  }

  function formatSpeed(mps) {
    if (!Number.isFinite(mps)) return '0 m/s';
    if (mps >= 343) {
      return `Mach ${(mps / 343).toFixed(1)}`;
    }
    return `${Math.round(mps)} m/s`;
  }

  function getUpgradeCost(upgradeDef, currentLevel) {
    return Math.floor(upgradeDef.baseCost * Math.pow(upgradeDef.costMult, currentLevel));
  }

  SSM.CONSTANTS = CONSTANTS;
  SSM.UPGRADES = UPGRADES;
  SSM.UPGRADE_MAP = Object.fromEntries(UPGRADES.map((u) => [u.id, u]));
  SSM.MILESTONES = MILESTONES;
  SSM.TARGET_ARCHETYPES = TARGET_ARCHETYPES;
  SSM.WEATHER_TYPES = WEATHER_TYPES;
  SSM.WEATHER_MAP = Object.fromEntries(WEATHER_TYPES.map((w) => [w.id, w]));
  SSM.AMMO_TYPES = AMMO_TYPES;
  SSM.AMMO_MAP = Object.fromEntries(AMMO_TYPES.map((a) => [a.id, a]));
  SSM.NUKE_AMMO = NUKE_AMMO;
  SSM.BOSS_FORTRESSES = BOSS_FORTRESSES;
  SSM.TECH_TREE = TECH_TREE;
  SSM.TECH_MAP = Object.fromEntries(TECH_TREE.map((t) => [t.id, t]));
  SSM.getTechCost = getTechCost;
  SSM.formatNumber = formatNumber;
  SSM.formatMoney = formatMoney;
  SSM.formatDistance = formatDistance;
  SSM.formatSpeed = formatSpeed;
  SSM.getUpgradeCost = getUpgradeCost;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = SSM;
  }
})(typeof window !== 'undefined' ? window : globalThis);
