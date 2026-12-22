(function (root) {
  'use strict';

  const SSM = (root.SSM = root.SSM || {});

  class BallisticSimulation {
    constructor(rangeTargets, callbacks = {}) {
      this.rangeTargets = rangeTargets;
      this.callbacks = callbacks;

      this.phase = 'ready'; // 'ready' | 'flying' | 'impact_hold' | 'reloading'
      this.phaseTimer = 0;
      this.reloadDuration = 1.5;

      this.missiles = [];
      this.submunitions = [];
      this.boosters = [];
      this.samMissiles = []; // Enemy SAM interceptors
      this.flares = [];      // Player chaff/flare decoys
      this.pendingChains = []; // Cascading chain-reaction blasts
      this.pendingQuakes = []; // Seismic Tremor Core aftershocks
      this.laserTarget = null; // Orbital Laser Designator painted target
      this.firedSamSites = new Set();
      this.fireZones = []; // Incendiary napalm ground pools
      this.pendingSalvo = [];
      this.salvoTimer = 0;

      this.runStats = null;
      this.activeStats = null;
      this.leadMissile = null;
      this.lastImpactX = 0;
      this.lastTrail = [];
    }

    canLaunch() {
      return this.phase === 'ready';
    }

    launch(state, stats, launchOptions = {}) {
      if (!this.canLaunch()) return false;

      this.rangeTargets.resetTargetsForLaunch(state);
      this.missiles = [];
      this.submunitions = [];
      this.boosters = [];
      this.samMissiles = [];
      this.flares = [];
      this.pendingChains = [];
      this.pendingQuakes = [];
      this.laserTarget = null;
      this.firedSamSites = new Set();
      this.fireZones = [];
      this.pendingSalvo = [];
      this.salvoTimer = 0;
      this.lastTrail = [];

      // Apply manual throttle or exact Boss Lock fire-control solution
      let effectiveStats = stats;
      let angleDeg = Math.max(
        SSM.CONSTANTS.MIN_ANGLE,
        Math.min(SSM.CONSTANTS.MAX_ANGLE, state.launchAngle)
      );
      this.lockedBossTargetX = null;

      if (launchOptions.bossSolution) {
        effectiveStats = SSM.applyPropulsionPower(stats, launchOptions.bossSolution.powerFactor);
        angleDeg = launchOptions.bossSolution.angleDeg;
        this.lockedBossTargetX = launchOptions.bossSolution.targetX;
      } else if (typeof state.throttle === 'number' && state.throttle < 100) {
        // Quadratic slider mapping gives fine control at shorter ranges while keeping 100% = full power
        const norm = Math.max(0.1, Math.min(1, state.throttle / 100));
        const powerFactor = Math.pow(norm, 1.85);
        effectiveStats = SSM.applyPropulsionPower(stats, powerFactor);
      }

      // Overclock Capacitor: chance to supercharge this launch (+30% exit speed & +40% warhead power!)
      let overclocked = false;
      if (effectiveStats.overclockChance > 0 && Math.random() < effectiveStats.overclockChance) {
        overclocked = true;
        effectiveStats = Object.assign({}, effectiveStats, {
          // Keep Boss Lock launch speed accurate while still boosting warhead yield!
          launchSpeed: this.lockedBossTargetX !== null ? effectiveStats.launchSpeed : effectiveStats.launchSpeed * 1.3,
          warheadDamage: effectiveStats.warheadDamage * 1.4,
        });
      }

      this.activeStats = effectiveStats;

      this.runStats = {
        maxDistance: 0,
        maxAltitude: 0,
        maxSpeed: 0,
        totalDamage: 0,
        bossDamage: 0,
        targetsDestroyed: 0,
        bossesDefeated: 0,
        targetBounty: 0,
        impacts: 0,
        crits: 0,
        maxChain: 0,
        skips: 0,
        quakes: 0,
        cratesFound: 0,
        overclocked,
        samsFired: 0,
        samsEvaded: 0,
        samsIntercepted: 0,
        expectedMissiles: effectiveStats.salvoCount,
        ammoId: effectiveStats.ammoDef ? effectiveStats.ammoDef.id : 'he',
        impactPositions: [],
      };

      if (overclocked && this.callbacks.onOverclockLaunch) {
        this.callbacks.onOverclockLaunch();
      }

      for (let i = 0; i < effectiveStats.salvoCount; i++) {
        // Tighter spread when locked onto a Boss Fortress so the entire salvo hammers the target!
        const spreadFactor = this.lockedBossTargetX !== null ? 0.35 : 1.45;
        const spreadDeg =
          effectiveStats.salvoCount > 1 ? (i - (effectiveStats.salvoCount - 1) / 2) * spreadFactor : 0;
        this.pendingSalvo.push({
          delay: i * 0.16,
          angleRad: ((angleDeg + spreadDeg) * Math.PI) / 180,
          index: i,
        });
      }

      this.phase = 'flying';
      this.phaseTimer = 0;
      this.flightElapsedReal = 0;
      this.currentWarp = 1.45;
      this._spawnDueSalvo(0);
      return true;
    }

    _spawnDueSalvo(dt) {
      this.salvoTimer += dt;
      while (this.pendingSalvo.length > 0 && this.pendingSalvo[0].delay <= this.salvoTimer) {
        const item = this.pendingSalvo.shift();
        const s = this.activeStats;
        const speed = s.launchSpeed;
        const vx = Math.cos(item.angleRad) * speed;
        const vy = Math.sin(item.angleRad) * speed;

        const missile = {
          id: item.index + 1,
          x: 0,
          y: 3.5,
          vx,
          vy,
          angle: item.angleRad,
          mass: SSM.CONSTANTS.BASE_MISSILE_MASS,
          currentStage: 1,
          totalStages: s.stages,
          stageBurnRemaining: s.burnTimePerStage,
          stageIgnitionDelay: 0,
          burning: true,
          clusterDeployed: false,
          alive: true,
          flaresLeft: s.flareCharges || 0,
          nukeArmorHits: s.ammoDef && s.ammoDef.id === 'nuke' ? 1 : 0,
          wingsDeployed: false,
          skipsLeft: s.skipCount || 0,
          skipNumber: 0,
          maxAltitude: 3.5,
          maxSpeed: speed,
          trail: [{ x: 0, y: 3.5, burning: true }],
          trailAccum: 0,
        };

        this.missiles.push(missile);
        if (!this.leadMissile || !this.leadMissile.alive) {
          this.leadMissile = missile;
        }
        if (this.callbacks.onMissileFired) {
          this.callbacks.onMissileFired(missile, s);
        }
      }
    }

    _computeTargetTimeWarp() {
      if (this.phase !== 'flying') return 1;
      const g = SSM.CONSTANTS.GRAVITY;
      let highestY = 0;
      let maxEstRemSim = 0;
      let aliveMissiles = 0;

      for (const m of this.missiles) {
        if (!m.alive) continue;
        aliveMissiles++;
        if (m.y > highestY) highestY = m.y;

        // Estimate true remaining simulation seconds (accounting for both ballistic arc AND terminal-velocity air drag)
        let estRem;
        if (m.vy > 0) {
          const tApex = m.vy / g;
          const apexY = m.y + (m.vy * m.vy) / (2 * g);
          estRem = tApex + Math.sqrt((2 * Math.max(10, apexY)) / g);
        } else {
          const freeFall = Math.sqrt((2 * Math.max(10, m.y)) / g);
          const dragDrift = m.y / Math.max(22, -m.vy);
          estRem = Math.max(freeFall, dragDrift);
        }
        if (estRem > maxEstRemSim) maxEstRemSim = estRem;
      }

      const hasAliveSubs = this.submunitions.some((sub) => sub.alive);
      if (aliveMissiles === 0 && hasAliveSubs) return 1.25;

      // Smoothly ramp warp with altitude (0 -> 1 between 35m and 320m) so liftoff, engine cutoff, and landing have ZERO sudden jumps!
      const rawBlend = Math.max(0, Math.min(1, (highestY - 35) / 285));
      const smoothBlend = rawBlend * rawBlend * (3 - 2 * rawBlend);

      const elapsedBoost = 1 + Math.max(0, (this.flightElapsedReal || 0) - 4.5) * 0.55;
      const targetRealSec = 4.2;
      const cruiseWarp = Math.min(12000, Math.max(1.45, (maxEstRemSim / targetRealSec) * elapsedBoost));

      return 1.45 + (cruiseWarp - 1.45) * smoothBlend;
    }

    getDynamicTimeWarp(dt = 0) {
      if (this.phase !== 'flying') return 1;
      const target = this._computeTargetTimeWarp();
      if (!this.currentWarp || !Number.isFinite(this.currentWarp)) {
        this.currentWarp = 1.45;
      }
      if (dt > 0) {
        // Log-space exponential smoothing guarantees buttery-smooth acceleration & deceleration with zero teleport lurch
        const rate = target > this.currentWarp ? 4.2 : 7.5;
        const alpha = 1 - Math.exp(-dt * rate);
        const logCur = Math.log(Math.max(1, this.currentWarp));
        const logTgt = Math.log(Math.max(1, target));
        this.currentWarp = Math.exp(logCur + (logTgt - logCur) * alpha);
      }
      return this.currentWarp;
    }

    step(dt, userSpeedMult = 1) {
      // Decay hit flashes on targets and bosses
      for (const t of this.rangeTargets.targets) {
        if (t.hitFlash > 0) t.hitFlash = Math.max(0, t.hitFlash - dt * 4);
      }
      for (const b of this.rangeTargets.bosses) {
        if (b.hitFlash > 0) b.hitFlash = Math.max(0, b.hitFlash - dt * 4);
      }

      // Decay visual napalm fire zones
      for (let i = this.fireZones.length - 1; i >= 0; i--) {
        this.fireZones[i].life -= dt;
        if (this.fireZones[i].life <= 0) {
          this.fireZones.splice(i, 1);
        }
      }

      // Step visual flares & SAMs during impact_hold / reloading too
      this._stepFlares(dt);

      if (this.phase === 'ready') return;

      if (this.phase === 'impact_hold') {
        this._stepBoosters(dt);
        this.phaseTimer -= dt * Math.min(2, userSpeedMult);
        if (this.phaseTimer <= 0) {
          this.phase = 'reloading';
          this.reloadDuration = this.activeStats ? this.activeStats.reloadTime : 1.0;
          this.phaseTimer = this.reloadDuration;
        }
        return;
      }

      if (this.phase === 'reloading') {
        this._stepBoosters(dt);
        this.phaseTimer -= dt;
        if (this.phaseTimer <= 0) {
          this.phase = 'ready';
          this.phaseTimer = 0;
          if (this.callbacks.onReady) {
            this.callbacks.onReady();
          }
        }
        return;
      }

      // Process real-time delayed chain-reaction explosions & seismic tremor aftershocks!
      if (this.pendingChains.length > 0) {
        for (let i = this.pendingChains.length - 1; i >= 0; i--) {
          const ch = this.pendingChains[i];
          ch.delay -= dt;
          if (ch.delay <= 0) {
            this.pendingChains.splice(i, 1);
            this._triggerChainExplosion(ch);
          }
        }
      }

      if (this.pendingQuakes.length > 0) {
        for (let i = this.pendingQuakes.length - 1; i >= 0; i--) {
          const q = this.pendingQuakes[i];
          q.delay -= dt;
          if (q.delay <= 0) {
            this.pendingQuakes.splice(i, 1);
            this._triggerSeismicWave(q);
          }
        }
      }

      this.flightElapsedReal = (this.flightElapsedReal || 0) + dt;
      const warp = this.getDynamicTimeWarp(dt);
      const totalSimDt = dt * warp * userSpeedMult;
      const maxSubStep = warp > 20 ? Math.min(0.6, warp * 0.01) : 1 / 45;
      const subSteps = Math.max(1, Math.min(48, Math.ceil(totalSimDt / maxSubStep)));
      const subDt = totalSimDt / subSteps;

      for (let i = 0; i < subSteps; i++) {
        if (this.phase !== 'flying') break;
        this._physicsTick(subDt);
      }
    }

    _physicsTick(dt) {
      const s = this.activeStats;
      this._spawnDueSalvo(dt);
      this._stepBoosters(dt);

      let activeCount = 0;
      let lead = null;

      for (const m of this.missiles) {
        if (!m.alive) continue;
        activeCount++;
        if (!lead || m.x > lead.x) lead = m;

        // Stage management
        if (m.stageIgnitionDelay > 0) {
          m.stageIgnitionDelay -= dt;
          m.burning = false;
          if (m.stageIgnitionDelay <= 0) {
            m.burning = true;
            if (this.callbacks.onStageIgnite) {
              this.callbacks.onStageIgnite(m, s);
            }
          }
        } else if (m.burning) {
          m.stageBurnRemaining -= dt;
          if (m.stageBurnRemaining <= 0) {
            if (m.currentStage < m.totalStages) {
              this.boosters.push({
                x: m.x,
                y: m.y,
                vx: m.vx * 0.85 - Math.cos(m.angle) * 18,
                vy: m.vy * 0.85 - Math.sin(m.angle) * 18,
                angle: m.angle,
                angVel: (Math.random() > 0.5 ? 1 : -1) * (2.5 + Math.random() * 3),
                alive: true,
              });
              m.currentStage++;
              m.stageBurnRemaining = s.burnTimePerStage * 0.68;
              m.stageIgnitionDelay = 0.2;
              m.burning = false;
              m.mass = Math.max(55, m.mass * 0.9);
              if (this.callbacks.onStageSeparate) {
                this.callbacks.onStageSeparate(m, s);
              }
            } else {
              m.burning = false;
            }
          }
        }

        const speed = Math.hypot(m.vx, m.vy);
        const airDensity =
          SSM.CONSTANTS.BASE_AIR_DENSITY *
          Math.exp(-Math.max(0, m.y) / SSM.CONSTANTS.SCALE_HEIGHT);

        // Effective wind including high-altitude Jet Stream above 1 km
        const effWind = (s.windSpeed || 0) + (m.y >= 1000 ? s.highWindBonus || 0 : 0);
        const relVx = m.vx - effWind;
        const relVy = m.vy;
        const relSpeed = Math.hypot(relVx, relVy);

        let ax = 0;
        let ay = -SSM.CONSTANTS.GRAVITY;

        // Aerodynamic drag against relative wind velocity
        if (relSpeed > 0.1) {
          const dragMag = (s.dragCoeff * airDensity * relSpeed * relSpeed) / m.mass;
          const clampedDrag = Math.min(dragMag, relSpeed * 12);
          ax -= (relVx / relSpeed) * clampedDrag;
          ay -= (relVy / relSpeed) * clampedDrag;
        }

        // Direct wind drift contribution in atmosphere
        if (effWind !== 0 && airDensity > 0.02) {
          ax += effWind * airDensity * 0.18;
        }

        // Rocket thrust along flight heading
        if (m.burning) {
          const stageBoost = 1 + (m.currentStage - 1) * 0.08;
          const accel = (s.thrustForce * stageBoost) / m.mass;
          const thrustAngle = speed > 5 ? Math.atan2(m.vy, m.vx) : m.angle;
          ax += Math.cos(thrustAngle) * accel;
          ay += Math.sin(thrustAngle) * accel;
        }

        // Deployable Glide Wings: pop open near apex after burnout to generate aerodynamic lift & glide further!
        if (
          s.glideLift > 0 &&
          !m.burning &&
          m.currentStage === m.totalStages &&
          m.vy < 12 &&
          airDensity > 0.025
        ) {
          m.wingsDeployed = true;
          const atmoFactor = Math.min(1, airDensity / 0.45);
          ay += SSM.CONSTANTS.GRAVITY * s.glideLift * atmoFactor;
          ax += Math.min(140, Math.abs(m.vy) + 18) * s.glideLift * atmoFactor * 0.36;
        }

        // Terminal guidance homing: Boss Lock precision guidance OR Guidance Fins upgrade
        if (this.lockedBossTargetX !== null && m.vy < 0 && m.y < Math.max(450, this.lockedBossTargetX * 0.35)) {
          const timeToGround = m.y / Math.max(15, -m.vy);
          const predictedImpactX = m.x + m.vx * timeToGround;
          const errX = this.lockedBossTargetX - predictedImpactX;
          const steerAx = Math.max(-180, Math.min(180, errX * 1.8));
          ax += steerAx;
        } else if (s.guidanceRange > 0 && m.vy < 0 && m.y < Math.max(350, s.guidanceRange * 2.2)) {
          const timeToGround = m.y / Math.max(15, -m.vy);
          const predictedImpactX = m.x + m.vx * timeToGround;
          const target = this.rangeTargets.findNearestIntact(predictedImpactX, s.guidanceRange);
          if (target) {
            const errX = target.x - predictedImpactX;
            const steerAx = Math.max(-120, Math.min(120, errX * s.guidanceStrength * 0.45));
            ax += steerAx;
          }
        }

        m.vx += ax * dt;
        m.vy += ay * dt;
        m.x = Math.max(0, m.x + m.vx * dt);
        m.y += m.vy * dt;

        if (m.vx !== 0 || m.vy !== 0) {
          m.angle = Math.atan2(m.vy, m.vx);
        }

        const newSpeed = Math.hypot(m.vx, m.vy);
        if (m.y > m.maxAltitude) m.maxAltitude = m.y;
        if (newSpeed > m.maxSpeed) m.maxSpeed = newSpeed;
        if (m.y > this.runStats.maxAltitude) this.runStats.maxAltitude = m.y;
        if (newSpeed > this.runStats.maxSpeed) this.runStats.maxSpeed = newSpeed;

        this.rangeTargets.ensureGeneratedTo(m.x + Math.max(1500, Math.abs(m.vx) * 8));

        m.trailAccum += dt;
        if (m.trailAccum >= 0.045) {
          m.trailAccum = 0;
          m.trail.push({ x: m.x, y: Math.max(0, m.y), burning: m.burning });
          if (m.trail.length > 420) m.trail.shift();
        }

        // Deploy cluster submunitions on descent
        if (
          s.clusterCount > 0 &&
          !m.clusterDeployed &&
          m.vy < -15 &&
          m.y <= Math.max(95, Math.min(450, s.blastRadius * 2.2))
        ) {
          m.clusterDeployed = true;
          this._deployCluster(m, s);
        }

        // Ground impact detection (+ Skip-Bomb Warhead bouncing!)
        if (m.y <= 0) {
          m.y = 0;
          const isSkipHit = m.skipNumber > 0;
          const scale = isSkipHit ? Math.max(0.45, 0.78 - (m.skipNumber - 1) * 0.08) : 1.0;
          this._handleImpact(m.x, newSpeed, s, scale, false, m.maxAltitude, false, m.skipNumber);
          if (m.x > this.runStats.maxDistance) {
            this.runStats.maxDistance = m.x;
          }
          this.lastImpactX = m.x;
          this.lastTrail = m.trail.slice();

          if (m.skipsLeft > 0 && m.vx > 24) {
            // Bounce forward across the terrain like a stone-skipping bomb!
            m.skipsLeft--;
            m.skipNumber++;
            this.runStats.skips++;
            m.y = 3;
            m.vx = m.vx * 0.76;
            m.vy = Math.max(26, Math.min(78, Math.abs(m.vy) * 0.52 + 22));
            m.wingsDeployed = false;
            m.angle = Math.atan2(m.vy, m.vx);
            if (this.callbacks.onSkipBounce) {
              this.callbacks.onSkipBounce(m);
            }
          } else {
            m.alive = false;
          }
        }
      }

      // Update cluster submunitions (remove dead ones cleanly)
      for (let i = this.submunitions.length - 1; i >= 0; i--) {
        const sub = this.submunitions[i];
        if (!sub.alive) {
          this.submunitions.splice(i, 1);
          continue;
        }
        activeCount++;
        sub.vy -= SSM.CONSTANTS.GRAVITY * dt;
        sub.x = Math.max(0, sub.x + sub.vx * dt);
        sub.y += sub.vy * dt;
        sub.angle = Math.atan2(sub.vy, sub.vx);

        if (sub.y <= 0) {
          sub.y = 0;
          sub.alive = false;
          const spd = Math.hypot(sub.vx, sub.vy);
          this._handleImpact(sub.x, spd, s, 0.36, true, sub.peakAltitude || 0);
          if (sub.x > this.runStats.maxDistance) {
            this.runStats.maxDistance = sub.x;
          }
          this.submunitions.splice(i, 1);
        }
      }

      if (lead) {
        this.leadMissile = lead;
        // Orbital Laser Paint: acquire nearest intact structure or Boss near predicted landing zone!
        if (s.laserLevel > 0 && lead.vy < 0 && lead.y < 1400) {
          const tGround = lead.y / Math.max(15, -lead.vy);
          const predX = lead.x + lead.vx * tGround;
          const searchR = Math.max(240, s.blastRadius * 1.8);
          const painted = this.rangeTargets.findNearestIntact(predX, searchR);
          if (painted) this.laserTarget = painted;
        }
      }

      // Step enemy SAM Air Defenses (active past 2 km; jammed by EMP ammo!)
      this._stepAirDefense(dt, s);

      if (
        activeCount === 0 &&
        this.pendingSalvo.length === 0 &&
        this.pendingChains.length === 0 &&
        this.pendingQuakes.length === 0
      ) {
        this.phase = 'impact_hold';
        this.laserTarget = null;
        const wasNuke = this.runStats && this.runStats.ammoId === 'nuke';
        this.phaseTimer = wasNuke ? 2.4 : this.fireZones.length > 0 ? 1.5 : 1.15;
        if (this.callbacks.onSalvoComplete) {
          this.callbacks.onSalvoComplete(this.runStats);
        }
      }
    }

    _stepFlares(dt) {
      for (let i = this.flares.length - 1; i >= 0; i--) {
        const f = this.flares[i];
        f.life -= dt;
        if (f.life <= 0 || f.y <= 0) {
          this.flares.splice(i, 1);
          continue;
        }
        f.vy -= SSM.CONSTANTS.GRAVITY * 1.4 * dt;
        f.vx *= 0.96;
        f.x += f.vx * dt;
        f.y = Math.max(0, f.y + f.vy * dt);
      }
    }

    _stepAirDefense(dt, stats) {
      const ammoId = stats.ammoDef ? stats.ammoDef.id : 'he';

      // Launch SAM interceptors from intact Bosses & Radar/Citadel sites past 2,000m (jammed by EMP!)
      if (ammoId !== 'emp') {
        for (const m of this.missiles) {
          if (!m.alive || m.vy >= 0 || m.y < 110 || m.y > 1600 || m.x < 1600) continue;
          const nearby = this.rangeTargets.queryRange(m.x - 200, m.x + 1200);
          for (const site of nearby) {
            if (site.destroyed) continue;
            const isAirDef = site.isBoss || site.type === 'radar' || site.type === 'citadel';
            if (!isAirDef || site.x < 1800) continue;
            const siteKey = `${site.isBoss ? 'B' : 'T'}_${site.id}`;
            if (this.firedSamSites.has(siteKey)) continue;

            const dist = Math.hypot(m.x - site.x, m.y);
            if (dist <= 1350 && dist >= 160) {
              this.firedSamSites.add(siteKey);
              this.runStats.samsFired++;
              const dirX = (m.x - site.x) / dist;
              const dirY = m.y / dist;
              const samSpeed = Math.max(180, Math.min(460, Math.hypot(m.vx, m.vy) * 0.92));
              const sam = {
                x: site.x,
                y: 12,
                vx: dirX * samSpeed,
                vy: dirY * samSpeed,
                speed: samSpeed,
                angle: Math.atan2(dirY, dirX),
                targetMissile: m,
                spoofed: false,
                spoofFlare: null,
                life: 4.5,
                alive: true,
                trail: [{ x: site.x, y: 12 }],
              };
              this.samMissiles.push(sam);
              if (this.callbacks.onSamLaunched) {
                this.callbacks.onSamLaunched(sam, site);
              }
              break;
            }
          }
        }
      }

      // Guide active SAM missiles & trigger Flare Decoys or Mid-Air Intercepts
      for (let i = this.samMissiles.length - 1; i >= 0; i--) {
        const sam = this.samMissiles[i];
        sam.life -= dt;
        if (!sam.alive || sam.life <= 0 || sam.y <= 0) {
          this.samMissiles.splice(i, 1);
          continue;
        }

        const target = sam.spoofed ? sam.spoofFlare : sam.targetMissile;
        if (target && (sam.spoofed ? target.life > 0 : target.alive)) {
          const dx = target.x - sam.x;
          const dy = target.y - sam.y;
          const dist = Math.hypot(dx, dy);

          // Auto-deploy Chaff & Flares when SAM closes within 220m!
          if (!sam.spoofed && dist < 220 && target.flaresLeft > 0) {
            target.flaresLeft--;
            const flare = {
              x: target.x,
              y: target.y,
              vx: target.vx * 0.4 - 45 + (Math.random() - 0.5) * 40,
              vy: target.vy * 0.3 - 35,
              life: 1.8,
            };
            this.flares.push(flare);
            // Spawn 2 extra visual decoy sparks
            this.flares.push({
              x: target.x,
              y: target.y,
              vx: target.vx * 0.35 + 35,
              vy: target.vy * 0.25 - 50,
              life: 1.5,
            });

            const evadeRoll = Math.random();
            const evadeThreshold = Math.min(0.97, (stats.flareEvadeChance || 0.4) + (ammoId === 'nuke' ? 0.25 : 0));
            if (evadeRoll <= evadeThreshold) {
              sam.spoofed = true;
              sam.spoofFlare = flare;
              this.runStats.samsEvaded++;
              if (this.callbacks.onFlareEvade) {
                this.callbacks.onFlareEvade(target, sam);
              }
            }
          }

          // Steer toward target (or spoofed flare)
          if (dist > 1) {
            const desiredVx = (dx / dist) * sam.speed;
            const desiredVy = (dy / dist) * sam.speed;
            const turn = Math.min(1, dt * 3.8);
            sam.vx += (desiredVx - sam.vx) * turn;
            sam.vy += (desiredVy - sam.vy) * turn;
          }

          // Proximity detonation check
          if (dist < 24) {
            sam.alive = false;
            this.samMissiles.splice(i, 1);
            if (sam.spoofed) {
              // Harmless mid-air decoy detonation!
              if (this.callbacks.onSamDecoyBlast) {
                this.callbacks.onSamDecoyBlast(sam.x, sam.y);
              }
            } else if (target.nukeArmorHits > 0) {
              // Heavy armored Tactical Nuke shrugs off 1 SAM hit!
              target.nukeArmorHits--;
              this.runStats.samsEvaded++;
              if (this.callbacks.onSamDecoyBlast) {
                this.callbacks.onSamDecoyBlast(sam.x, sam.y);
              }
            } else {
              // Mid-Air Intercept -> dramatic Airburst (still deals 55% blast damage below + distance credit!)
              target.alive = false;
              this.runStats.samsIntercepted++;
              const spd = Math.hypot(target.vx, target.vy);
              this._handleImpact(target.x, spd, stats, 0.55, false, target.maxAltitude, true);
              if (target.x > this.runStats.maxDistance) {
                this.runStats.maxDistance = target.x;
              }
              this.lastImpactX = target.x;
              this.lastTrail = target.trail.slice();
              if (this.callbacks.onSamIntercept) {
                this.callbacks.onSamIntercept(target, sam);
              }
            }
            continue;
          }
        }

        sam.x += sam.vx * dt;
        sam.y += sam.vy * dt;
        sam.angle = Math.atan2(sam.vy, sam.vx);
        sam.trail.push({ x: sam.x, y: sam.y });
        if (sam.trail.length > 26) sam.trail.shift();
      }
    }

    _triggerChainExplosion(ch) {
      const s = this.activeStats;
      const chainStep = ch.step;
      const chainMult = Math.min(2.6, 1 + chainStep * 0.35);
      if (chainStep > this.runStats.maxChain) {
        this.runStats.maxChain = chainStep;
      }

      const radius = Math.max(95, Math.min(340, s.blastRadius * 1.15));
      const baseDmg = ch.sourceDamage * chainMult;
      let dealtDamage = Math.round(baseDmg * 0.45);
      let destroyedHere = 0;
      let bountyHere = Math.round((25 + ch.x * 0.04) * chainMult);
      let bossDmgHere = 0;

      const nearby = this.rangeTargets.queryRange(ch.x - radius, ch.x + radius);
      for (const t of nearby) {
        if (t.destroyed) continue;
        const dist = Math.abs(t.x - ch.x);
        if (dist > radius + t.width * 0.5) continue;
        const falloff = 1 - 0.55 * (dist / Math.max(1, radius + t.width * 0.5));
        const dmg = Math.round(baseDmg * falloff);
        t.hp -= dmg;
        t.hitFlash = 1.0;
        dealtDamage += dmg;
        if (t.isBoss) bossDmgHere += dmg;
        if (t.hp <= 0) {
          t.hp = 0;
          t.destroyed = true;
          destroyedHere++;
          bountyHere += Math.round(t.bounty * chainMult);
          if (t.volatile && chainStep < 6) {
            this.pendingChains.push({
              x: t.x,
              sourceDamage: Math.max(baseDmg * 0.75, t.maxHp * 1.1),
              step: chainStep + 1,
              delay: 0.16,
            });
          }
          if (t.isBoss) {
            this.runStats.bossesDefeated++;
            if (this.callbacks.onBossDefeated) {
              this.callbacks.onBossDefeated(t);
            }
          }
        }
      }

      this.rangeTargets.addCrater(ch.x, radius * 0.35);
      this.runStats.totalDamage += dealtDamage;
      this.runStats.bossDamage += bossDmgHere;
      this.runStats.targetsDestroyed += destroyedHere;
      this.runStats.targetBounty += bountyHere;
      this.runStats.impacts++;

      if (this.callbacks.onImpact) {
        this.callbacks.onImpact({
          x: ch.x,
          radius,
          damage: dealtDamage,
          peakDamage: baseDmg,
          destroyedCount: destroyedHere,
          bounty: bountyHere,
          hitTargets: [],
          isSubmunition: false,
          isChain: true,
          chainStep,
          chainMult,
          ammoId: 'incendiary',
          ammoColor: '#fde047',
          warheadTier: s.warheadTier,
        });
      }
    }

    _deployCluster(missile, stats) {
      const count = stats.clusterCount;
      for (let i = 0; i < count; i++) {
        const frac = count > 1 ? (i / (count - 1)) * 2 - 1 : 0;
        const spreadVx = frac * Math.max(35, stats.blastRadius * 0.65);
        this.submunitions.push({
          x: missile.x,
          y: missile.y,
          vx: missile.vx * 0.92 + spreadVx,
          vy: missile.vy * 0.85 - Math.abs(frac) * 10,
          angle: missile.angle,
          peakAltitude: missile.maxAltitude,
          alive: true,
        });
      }
      if (this.callbacks.onClusterDeploy) {
        this.callbacks.onClusterDeploy(missile, count);
      }
    }

    _stepBoosters(dt) {
      for (const b of this.boosters) {
        if (!b.alive) continue;
        b.vy -= SSM.CONSTANTS.GRAVITY * dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.angle += b.angVel * dt;
        if (b.y <= 0) {
          b.y = 0;
          b.alive = false;
        }
      }
    }

    _triggerSeismicWave(q) {
      const s = this.activeStats;
      const radius = q.radius;
      const quakeDmg = q.damage;
      let dealtDamage = Math.round(quakeDmg * 0.35);
      let destroyedHere = 0;
      let bountyHere = 0;
      let bossDmgHere = 0;

      const nearby = this.rangeTargets.queryRange(q.x - radius, q.x + radius);
      for (const t of nearby) {
        if (t.destroyed) continue;
        const dist = Math.abs(t.x - q.x);
        if (dist > radius + t.width * 0.5) continue;
        const falloff = 1 - 0.55 * (dist / Math.max(1, radius + t.width * 0.5));
        const dmg = Math.round(quakeDmg * falloff);
        t.hp -= dmg;
        t.hitFlash = 1.0;
        dealtDamage += dmg;
        if (t.isBoss) bossDmgHere += dmg;
        if (t.hp <= 0) {
          t.hp = 0;
          t.destroyed = true;
          destroyedHere++;
          bountyHere += t.bounty;
          if (t.isBoss) {
            this.runStats.bossesDefeated++;
            if (this.callbacks.onBossDefeated) {
              this.callbacks.onBossDefeated(t);
            }
          }
        }
      }

      this.runStats.totalDamage += dealtDamage;
      this.runStats.bossDamage += bossDmgHere;
      this.runStats.targetsDestroyed += destroyedHere;
      this.runStats.targetBounty += bountyHere;
      this.runStats.quakes++;

      if (this.callbacks.onImpact) {
        this.callbacks.onImpact({
          x: q.x,
          radius,
          damage: dealtDamage,
          peakDamage: quakeDmg,
          destroyedCount: destroyedHere,
          bounty: bountyHere,
          hitTargets: [],
          isSubmunition: false,
          isQuake: true,
          quakeWave: q.wave,
          ammoId: 'bunkerBuster',
          ammoColor: '#eab308',
          warheadTier: s.warheadTier,
        });
      }
    }

    _handleImpact(
      impactX,
      impactSpeed,
      stats,
      scaleFactor,
      isSubmunition,
      peakAltitude = 0,
      isAirburst = false,
      skipNumber = 0
    ) {
      const ammo = stats.ammoDef || SSM.AMMO_TYPES[0];
      const radius = stats.blastRadius * (isSubmunition ? 0.55 : 1.0);
      const speedRatio = Math.min(25, impactSpeed / 80);
      const kineticMult = 1 + stats.kineticBonusFactor * Math.pow(speedRatio, 0.85);
      const orbitalDmgMult = peakAltitude >= 10000 ? 1 + (stats.orbitalDmgBonus || 0) : 1.0;
      const peakDamage = stats.warheadDamage * kineticMult * orbitalDmgMult * scaleFactor;

      // Ground crater/seismic damage
      let dealtDamage = Math.round(peakDamage * 0.65);
      let destroyedHere = 0;
      let bountyHere = 0;
      let bossDmgHere = 0;
      let isCritHit = false;
      const hitTargets = [];

      // Incendiary Napalm adds roaring fire pool & extra burn damage!
      const burnBonusMult = ammo.burnTicks > 0 ? 1 + ammo.burnTicks * 0.14 : 1.0;
      if (ammo.burnTicks > 0 && !isSubmunition && !isAirburst) {
        this.fireZones.push({
          x: impactX,
          radius: radius * 0.85,
          life: ammo.id === 'nuke' ? 3.8 : 2.6,
          maxLife: ammo.id === 'nuke' ? 3.8 : 2.6,
          radioactive: ammo.id === 'nuke',
        });
      }

      const nearby = this.rangeTargets.queryRange(impactX - radius, impactX + radius);
      for (const t of nearby) {
        const dist = Math.abs(t.x - impactX);
        if (dist > radius + t.width * 0.5) continue;

        const norm = Math.max(0, Math.min(1, dist / Math.max(1, radius + t.width * 0.5)));
        const falloff = 1 - 0.72 * norm * norm;

        // Direct-Hit Bullseye Critical Strike (1.75x!) when impacting directly on top of a structure or Boss!
        const directHit = !isAirburst && !t.destroyed && dist <= Math.max(18, t.width * 0.58);
        const critMult = directHit ? 1.75 : 1.0;
        if (directHit) {
          isCritHit = true;
        }

        // Ammo armor/shield interactions
        let typeMult = t.volatile ? 1.4 : 1.0;
        if (t.armored || t.isBoss) {
          typeMult *= ammo.armorMult || 1.0;
        }
        if (t.type === 'radar' && ammo.id === 'emp') {
          typeMult *= 1.8;
        }

        // Boss shield mitigation (shredded by Bunker Buster, EMP, or Nuke!)
        let shieldMitigation = 1.0;
        let shieldBroken = false;
        if (t.isBoss && t.shieldActive) {
          if (ammo.shredsShield) {
            t.shieldActive = false;
            shieldBroken = true;
          } else {
            shieldMitigation = 1 - (t.shield || 0.35);
          }
        }

        // Orbital Laser Paint bonus when striking the satellite-painted target!
        const isLaserPainted = !!(this.laserTarget && this.laserTarget === t && stats.laserLevel > 0);
        const laserMult = isLaserPainted ? stats.laserBonusMult : 1.0;

        const dmg = Math.round(
          peakDamage * falloff * typeMult * burnBonusMult * shieldMitigation * critMult * laserMult
        );

        if (!t.destroyed) {
          t.hp -= dmg;
          t.hitFlash = 1.0;
          dealtDamage += dmg;
          if (t.isBoss) bossDmgHere += dmg;

          let wasDestroyed = false;
          if (t.hp <= 0) {
            t.hp = 0;
            t.destroyed = true;
            wasDestroyed = true;
            destroyedHere++;
            let targetBounty = Math.round(
              t.bounty * (directHit ? 1.35 : 1.0) * (isLaserPainted ? 1.2 : 1.0)
            );
            // Salvage Scrap Siphon: chance to extract a Supply Crate Jackpot!
            if (stats.crateChance > 0 && Math.random() < stats.crateChance) {
              const crateBonus = Math.round(targetBounty * 1.25 + 40);
              targetBounty += crateBonus;
              this.runStats.cratesFound++;
              if (this.callbacks.onCrateJackpot) {
                this.callbacks.onCrateJackpot(t.x, crateBonus);
              }
            }
            bountyHere += targetBounty;
            // Volatile Fuel Depots trigger real cascading Chain-Reaction secondary shockwaves!
            if (t.volatile) {
              this.pendingChains.push({
                x: t.x,
                sourceDamage: Math.max(peakDamage * 0.85, t.maxHp * 1.25),
                step: 1,
                delay: 0.16,
              });
            }
            if (t.isBoss) {
              this.runStats.bossesDefeated++;
              if (this.callbacks.onBossDefeated) {
                this.callbacks.onBossDefeated(t);
              }
            }
          }

          hitTargets.push({
            target: t,
            damage: dmg,
            destroyed: wasDestroyed,
            shieldBroken,
            directHit,
          });
        } else {
          dealtDamage += Math.round(dmg * 0.15);
        }
      }

      if (isCritHit) {
        this.runStats.crits++;
      }

      if (!isAirburst) {
        this.rangeTargets.addCrater(impactX, radius * 0.45);
      }

      // Queue Seismic Tremor Core subterranean aftershocks on primary impact
      if (!isSubmunition && !isAirburst && skipNumber === 0 && stats.seismicWaves > 0) {
        for (let w = 1; w <= stats.seismicWaves; w++) {
          this.pendingQuakes.push({
            x: impactX,
            radius: radius * (1.2 + w * 0.28),
            damage: peakDamage * stats.seismicDmgRatio * Math.pow(0.82, w - 1),
            wave: w,
            delay: w * 0.26,
          });
        }
      }

      this.runStats.totalDamage += dealtDamage;
      this.runStats.bossDamage += bossDmgHere;
      this.runStats.targetsDestroyed += destroyedHere;
      this.runStats.targetBounty += bountyHere;
      this.runStats.impacts++;
      this.runStats.impactPositions.push(impactX);

      if (this.callbacks.onImpact) {
        this.callbacks.onImpact({
          x: impactX,
          radius,
          damage: dealtDamage,
          peakDamage,
          destroyedCount: destroyedHere,
          bounty: bountyHere,
          hitTargets,
          isSubmunition,
          isAirburst,
          isCrit: isCritHit,
          skipNumber,
          ammoId: ammo.id,
          ammoColor: ammo.color,
          warheadTier: stats.warheadTier,
        });
      }
    }

    static simulateTrajectoryPreview(angleDeg, stats, maxPoints = 90) {
      const rad = (angleDeg * Math.PI) / 180;
      let x = 0;
      let y = 3.5;
      let vx = Math.cos(rad) * stats.launchSpeed;
      let vy = Math.sin(rad) * stats.launchSpeed;
      let mass = SSM.CONSTANTS.BASE_MISSILE_MASS;
      let stage = 1;
      let burnLeft = stats.burnTimePerStage;
      let delay = 0;
      let burning = true;

      const pts = [{ x, y }];
      let stepCount = 0;

      while (y > 0 && stepCount < 20000) {
        stepCount++;
        const dt = !burning && delay <= 0 && y > 3000 ? 0.35 : 0.05;
        if (delay > 0) {
          delay -= dt;
          burning = false;
          if (delay <= 0) burning = true;
        } else if (burning) {
          burnLeft -= dt;
          if (burnLeft <= 0) {
            if (stage < stats.stages) {
              stage++;
              burnLeft = stats.burnTimePerStage * 0.68;
              delay = 0.2;
              burning = false;
              mass = Math.max(55, mass * 0.9);
            } else {
              burning = false;
            }
          }
        }

        const speed = Math.hypot(vx, vy);
        const airDensity =
          SSM.CONSTANTS.BASE_AIR_DENSITY *
          Math.exp(-Math.max(0, y) / SSM.CONSTANTS.SCALE_HEIGHT);

        const effWind = (stats.windSpeed || 0) + (y >= 1000 ? stats.highWindBonus || 0 : 0);
        const relVx = vx - effWind;
        const relVy = vy;
        const relSpeed = Math.hypot(relVx, relVy);

        let ax = 0;
        let ay = -SSM.CONSTANTS.GRAVITY;

        if (relSpeed > 0.1) {
          const dragMag = (stats.dragCoeff * airDensity * relSpeed * relSpeed) / mass;
          const clampedDrag = Math.min(dragMag, relSpeed * 12);
          ax -= (relVx / relSpeed) * clampedDrag;
          ay -= (relVy / relSpeed) * clampedDrag;
        }

        if (effWind !== 0 && airDensity > 0.02) {
          ax += effWind * airDensity * 0.18;
        }

        if (burning) {
          const stageBoost = 1 + (stage - 1) * 0.08;
          const accel = (stats.thrustForce * stageBoost) / mass;
          const theta = speed > 5 ? Math.atan2(vy, vx) : rad;
          ax += Math.cos(theta) * accel;
          ay += Math.sin(theta) * accel;
        }

        // Mirror Deployable Glide Wings lift in trajectory preview so Boss Lock stays exact!
        if (
          stats.glideLift > 0 &&
          !burning &&
          stage === stats.stages &&
          vy < 12 &&
          airDensity > 0.025
        ) {
          const atmoFactor = Math.min(1, airDensity / 0.45);
          ay += SSM.CONSTANTS.GRAVITY * stats.glideLift * atmoFactor;
          ax += Math.min(140, Math.abs(vy) + 18) * stats.glideLift * atmoFactor * 0.36;
        }

        vx += ax * dt;
        vy += ay * dt;
        x = Math.max(0, x + vx * dt);
        y += vy * dt;

        if (stepCount % 3 === 0) {
          pts.push({ x, y: Math.max(0, y) });
        }
      }

      pts.push({ x, y: 0 });

      if (pts.length > maxPoints) {
        const sampled = [];
        for (let i = 0; i < maxPoints; i++) {
          const idx = Math.floor((i / (maxPoints - 1)) * (pts.length - 1));
          sampled.push(pts[idx]);
        }
        return { points: sampled, estimatedDistance: x };
      }
      return { points: pts, estimatedDistance: x };
    }

    /**
     * Computes an exact propulsion powerFactor & elevation angle so the missile
     * lands dead-center on targetX (even if full power overshoots by 100x!).
     * Returns null if targetX is beyond full-power range.
     */
    static solveFiringSolution(targetX, stats) {
      const fullArc = BallisticSimulation.simulateTrajectoryPreview(45, stats, 40);
      if (fullArc.estimatedDistance < targetX * 0.96) {
        return null; // Boss is still out of range at full power
      }

      // Use a steep diving attack angle (52°) for shorter throttled precision strikes
      const angleDeg = fullArc.estimatedDistance > targetX * 1.35 ? 52 : 45;
      let lo = 0.005;
      let hi = 1.0;

      for (let iter = 0; iter < 16; iter++) {
        const mid = (lo + hi) * 0.5;
        const pStats = SSM.applyPropulsionPower(stats, mid);
        const simRes = BallisticSimulation.simulateTrajectoryPreview(angleDeg, pStats, 20);
        if (simRes.estimatedDistance < targetX) {
          lo = mid;
        } else {
          hi = mid;
        }
      }

      const bestPower = (lo + hi) * 0.5;
      const finalStats = SSM.applyPropulsionPower(stats, bestPower);
      const preview = BallisticSimulation.simulateTrajectoryPreview(angleDeg, finalStats, 90);
      return {
        targetX,
        angleDeg,
        powerFactor: bestPower,
        throttlePct: Math.max(1, Math.round(Math.pow(bestPower, 1 / 1.85) * 100)),
        preview,
      };
    }
  }

  SSM.BallisticSimulation = BallisticSimulation;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = SSM;
  }
})(typeof window !== 'undefined' ? window : globalThis);
