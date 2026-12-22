(function (root) {
  'use strict';

  const SSM = (root.SSM = root.SSM || {});

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function mixColor(c1, c2, t) {
    const k = clamp(t, 0, 1);
    const r = Math.round(lerp(c1[0], c2[0], k));
    const g = Math.round(lerp(c1[1], c2[1], k));
    const b = Math.round(lerp(c1[2], c2[2], k));
    return `rgb(${r},${g},${b})`;
  }

  class GameRenderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.width = 900;
      this.height = 540;
      this.dpr = 1;

      // Camera in world coordinates (meters); camY=0 anchors ground cleanly above the bottom range strip
      this.camX = 110;
      this.camY = 0;
      this.ppm = 2.6; // pixels per meter

      this.shakeMag = 0;
      this.flashAlpha = 0;
      this.recoil = 0;

      // Visual particle systems
      this.particles = [];
      this.shockwaves = [];
      this.mushroomClouds = [];
      this.floaters = [];

      // Pre-generate static starfield and clouds
      this.stars = Array.from({ length: 110 }, () => ({
        rx: Math.random(),
        ry: Math.random() * 0.85,
        size: 0.8 + Math.random() * 1.8,
        twinkle: Math.random() * Math.PI * 2,
      }));

      this.clouds = Array.from({ length: 18 }, (_, i) => ({
        x: i * 420 + Math.random() * 240,
        y: 220 + Math.random() * 1100,
        w: 90 + Math.random() * 170,
        h: 22 + Math.random() * 34,
        alpha: 0.25 + Math.random() * 0.35,
      }));

      this.time = 0;

      // Load all 16-bit pixel art sprites & panorama backdrop
      this.sprites = {};
      this.bgImage = null;
      this.bgReady = false;

      if (typeof Image !== 'undefined') {
        const load = (key, src) => {
          const img = new Image();
          img.onload = () => {
            this.sprites[key] = img;
            if (key === 'bg') {
              this.bgImage = img;
              this.bgReady = true;
            }
          };
          img.src = src;
        };
        load('bg', 'assets/pixel/bg_proving_grounds.jpg');
        load('missile', 'assets/pixel/sprite_missile.png');
        load('stealth', 'assets/pixel/sprite_missile_stealth.png');
        load('missileBuster', 'assets/pixel/sprite_missile_buster.png');
        load('missileNapalm', 'assets/pixel/sprite_missile_napalm.png');
        load('missileEmp', 'assets/pixel/sprite_missile_emp.png');
        load('missileNuke', 'assets/pixel/sprite_missile_nuke.png');
        load('launcher', 'assets/pixel/sprite_launcher_truck.png');
        load('barricade', 'assets/pixel/sprite_barricade.png');
        load('bunker', 'assets/pixel/sprite_bunker.png');
        load('fuelDepot', 'assets/pixel/sprite_fuel_depot.png');
        load('radar', 'assets/pixel/sprite_radar.png');
        load('hangar', 'assets/pixel/sprite_hangar.png');
        load('citadel', 'assets/pixel/sprite_citadel.png');
        load('boss', 'assets/pixel/sprite_boss_fortress.png');
        load('rubble', 'assets/pixel/sprite_rubble.png');
      }

      this.resize();
    }

    getMissileZoomScale() {
      // Shrinks proportionally as the camera zooms out with altitude, keeping a small readable floor
      return clamp(Math.pow(this.ppm / 2.2, 0.72), 0.22, 1.22);
    }

    resize() {
      const rect = this.canvas.getBoundingClientRect();
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.width = Math.max(300, Math.floor(rect.width));
      this.height = Math.max(240, Math.floor(rect.height));
      this.canvas.width = Math.floor(this.width * this.dpr);
      this.canvas.height = Math.floor(this.height * this.dpr);
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    }

    getPlayGroundY() {
      // Reserve bottom strip cleanly above the range minimap (tighter on compact mobile viewports)
      const reserve = this.width < 520 ? 78 : 96;
      return Math.max(130, this.height - reserve);
    }

    worldToScreen(wx, wy) {
      const playGroundY = this.getPlayGroundY();
      const xAnchor = this.width < 520 ? 0.34 : 0.42;
      const sx = this.width * xAnchor + (wx - this.camX) * this.ppm;
      const sy = playGroundY - (wy - this.camY) * this.ppm;
      return { x: sx, y: sy };
    }

    spawnLaunchBurst(angleRad, tier) {
      this.recoil = 1.0;
      this.shakeMag = Math.max(this.shakeMag, 4 + tier * 2);
      const backX = -Math.cos(angleRad);
      const backY = -Math.sin(angleRad);
      for (let i = 0; i < 24; i++) {
        const spread = (Math.random() - 0.5) * 0.9;
        const spd = 18 + Math.random() * 55;
        const a = Math.atan2(backY, backX) + spread;
        this.particles.push({
          x: Math.random() * 4,
          y: 2 + Math.random() * 3,
          vx: Math.cos(a) * spd,
          vy: Math.max(2, Math.sin(a) * spd + 14),
          life: 0.45 + Math.random() * 0.65,
          maxLife: 1.1,
          size: 4 + Math.random() * 8,
          kind: i < 10 ? 'fire' : 'smoke',
          world: true,
        });
      }
    }

    spawnStageSeparation(missile) {
      for (let i = 0; i < 16; i++) {
        const a = Math.random() * Math.PI * 2;
        const spd = 12 + Math.random() * 45;
        this.particles.push({
          x: missile.x,
          y: missile.y,
          vx: missile.vx * 0.25 + Math.cos(a) * spd,
          vy: missile.vy * 0.25 + Math.sin(a) * spd,
          life: 0.35 + Math.random() * 0.35,
          maxLife: 0.7,
          size: 5 + Math.random() * 8,
          kind: i % 2 === 0 ? 'spark' : 'smoke',
          world: true,
        });
      }
    }

    spawnMidAirBlast(x, y, label = 'FLARE EVADE!') {
      for (let i = 0; i < 14; i++) {
        const a = Math.random() * Math.PI * 2;
        const spd = 25 + Math.random() * 60;
        this.particles.push({
          x,
          y,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          life: 0.4 + Math.random() * 0.3,
          maxLife: 0.7,
          size: 5 + Math.random() * 6,
          kind: i % 2 === 0 ? 'spark' : 'fire',
          world: true,
        });
      }
      this.floaters.push({
        x,
        y: y + 25,
        text: label,
        subtext: null,
        color: '#38bdf8',
        life: 0,
        duration: 1.35,
      });
    }

    spawnExplosion(info) {
      const { x, radius, damage, destroyedCount, isSubmunition, warheadTier } = info;
      const visualR = Math.max(18, radius);
      const isNuke = info.ammoId === 'nuke' && !isSubmunition;

      this.shakeMag = Math.max(
        this.shakeMag,
        isNuke
          ? 34
          : isSubmunition
          ? 6
          : Math.min(26, 9 + warheadTier * 4 + Math.log10(Math.max(10, radius)) * 3)
      );
      if (!isSubmunition) {
        this.flashAlpha = Math.max(this.flashAlpha, isNuke ? 0.9 : 0.22 + warheadTier * 0.1);
      }

      // Expanding shockwave ring (colored by ammo mode or warhead tier)
      const shockColor =
        isNuke
          ? '#84cc16'
          : info.ammoId === 'emp'
          ? '#38bdf8'
          : info.ammoId === 'bunkerBuster'
          ? '#fde047'
          : info.ammoId === 'incendiary'
          ? '#ef4444'
          : warheadTier >= 4
          ? '#a78bfa'
          : warheadTier >= 3
          ? '#38bdf8'
          : '#fb923c';

      this.shockwaves.push({
        x,
        y: 2,
        radius: 2,
        maxRadius: visualR * (isNuke ? 1.55 : 1.18),
        life: 0,
        duration: isNuke ? 1.25 : isSubmunition ? 0.38 : 0.62 + warheadTier * 0.1,
        color: shockColor,
      });

      if (isNuke) {
        // Triple atomic thermal shockwaves + iconic rising 16-bit Pixel Mushroom Cloud!
        this.shockwaves.push({
          x,
          y: 2,
          radius: 2,
          maxRadius: visualR * 1.15,
          life: 0,
          duration: 0.72,
          color: '#ffffff',
        });
        this.shockwaves.push({
          x,
          y: 2,
          radius: 2,
          maxRadius: visualR * 1.35,
          life: 0,
          duration: 0.98,
          color: '#facc15',
        });
        this.mushroomClouds.push({
          x,
          radius: Math.max(60, visualR * 0.8),
          life: 0,
          duration: 3.8,
        });
      } else if (info.ammoId === 'emp' && !isSubmunition) {
        this.shockwaves.push({
          x,
          y: 2,
          radius: 2,
          maxRadius: visualR * 1.45,
          life: 0,
          duration: 0.78,
          color: '#7dd3fc',
        });
      }

      // Fireball & smoke mushroom cloud
      const fireCount = isSubmunition ? 16 : 36 + warheadTier * 8;
      for (let i = 0; i < fireCount; i++) {
        const ang = Math.random() * Math.PI; // upward hemisphere
        const speed = (0.25 + Math.random() * 0.95) * Math.max(28, visualR * 1.35);
        const isStem = !isSubmunition && i < 12;
        this.particles.push({
          x: x + (Math.random() - 0.5) * visualR * 0.35,
          y: 2 + Math.random() * visualR * 0.18,
          vx: isStem ? (Math.random() - 0.5) * visualR * 0.25 : Math.cos(ang) * speed,
          vy: isStem
            ? Math.max(35, visualR * (1.1 + Math.random() * 0.9))
            : Math.sin(ang) * speed * 0.95,
          life: (isSubmunition ? 0.5 : 0.95 + warheadTier * 0.18) * (0.7 + Math.random() * 0.6),
          maxLife: 1.4 + warheadTier * 0.2,
          size: Math.max(6, visualR * (0.14 + Math.random() * 0.22)),
          kind: i % 3 === 0 ? 'smoke' : warheadTier >= 4 && i % 4 === 1 ? 'plasma' : 'fire',
          world: true,
        });
      }

      // Flying debris & sparks
      const sparkCount = isSubmunition ? 10 : 28;
      for (let i = 0; i < sparkCount; i++) {
        const ang = 0.15 + Math.random() * (Math.PI - 0.3);
        const speed = (0.5 + Math.random() * 1.5) * Math.max(38, visualR * 1.8);
        this.particles.push({
          x,
          y: 4,
          vx: Math.cos(ang) * speed,
          vy: Math.sin(ang) * speed,
          life: 0.65 + Math.random() * 0.8,
          maxLife: 1.45,
          size: 3 + Math.random() * 4,
          kind: 'debris',
          world: true,
        });
      }

      // Floating damage number (with Direct-Hit CRIT, Chain Combo, or Airburst callouts!)
      if (!isSubmunition || damage > 0) {
        let label = `${SSM.formatNumber(damage)} DMG`;
        let subtext =
          destroyedCount > 0
            ? `${destroyedCount} TARGET${destroyedCount > 1 ? 'S' : ''} DESTROYED!`
            : null;
        let color = destroyedCount > 0 ? '#fde047' : '#fb923c';

        if (info.isQuake) {
          label = `QUAKE #${info.quakeWave}!`;
          subtext = `+${SSM.formatNumber(damage)} DMG`;
          color = '#eab308';
        } else if (info.isChain) {
          label = `CHAIN x${info.chainMult.toFixed(1)}!`;
          subtext = `+${SSM.formatNumber(damage)} DMG`;
          color = '#fde047';
        } else if (info.skipNumber > 0) {
          label = `SKIP x${info.skipNumber}! ${SSM.formatNumber(damage)}`;
          subtext = subtext || 'BOUNCING WARHEAD!';
          color = '#38bdf8';
        } else if (info.isCrit) {
          label = `CRIT! ${SSM.formatNumber(damage)}`;
          subtext = subtext || 'BULLSEYE DIRECT HIT (1.75x)';
          color = '#fef08a';
        } else if (info.isAirburst) {
          label = `AIRBURST ${SSM.formatNumber(damage)}`;
          subtext = 'INTERCEPTED BY SAM!';
          color = '#f87171';
        }

        this.floaters.push({
          x,
          y: Math.max(25, visualR * 0.55),
          text: label,
          subtext,
          color,
          life: 0,
          duration: info.isChain || info.isCrit ? 1.85 : 1.6,
          big: !!(info.isChain || info.isCrit || info.ammoId === 'nuke'),
        });
      }
    }

    spawnPayoutFloater(x, payout, isNewRecord) {
      this.floaters.push({
        x,
        y: 65,
        text: `+${SSM.formatMoney(payout.totalPay)}`,
        subtext: isNewRecord ? 'NEW DISTANCE RECORD!' : null,
        color: '#4ade80',
        life: 0,
        duration: 2.2,
        big: true,
      });
    }

    update(dt, sim, state, stats) {
      this.time += dt;
      this.shakeMag = Math.max(0, this.shakeMag - dt * 28);
      this.flashAlpha = Math.max(0, this.flashAlpha - dt * 2.2);
      this.recoil = Math.max(0, this.recoil - dt * 3.5);

      // Update exhaust smoke particles for burning missiles
      if (sim.phase === 'flying') {
        for (const m of sim.missiles) {
          if (!m.alive || !m.burning) continue;
          if (Math.random() < 0.85) {
            const backX = -Math.cos(m.angle);
            const backY = -Math.sin(m.angle);
            this.particles.push({
              x: m.x + backX * 4,
              y: m.y + backY * 4,
              vx: backX * 15 + (Math.random() - 0.5) * 10,
              vy: backY * 15 + (Math.random() - 0.5) * 10,
              life: 0.45 + Math.random() * 0.4,
              maxLife: 0.85,
              size: Math.max(3, 5 / Math.max(0.05, this.ppm) * 0.35),
              kind: stats.missileTier >= 3 && Math.random() < 0.35 ? 'plasma' : 'exhaust',
              world: true,
            });
          }
        }
      }

      // Step particles
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.life -= dt;
        if (p.life <= 0) {
          this.particles.splice(i, 1);
          continue;
        }
        if (p.kind === 'debris') {
          p.vy -= 48 * dt;
        } else if (p.kind === 'smoke' || p.kind === 'exhaust') {
          p.vx *= 0.96;
          p.vy = p.vy * 0.96 + 6 * dt;
          p.size *= 1 + dt * 0.65;
        } else {
          p.vx *= 0.94;
          p.vy = p.vy * 0.94 + 14 * dt;
        }
        p.x += p.vx * dt;
        p.y = Math.max(0, p.y + p.vy * dt);
      }

      // Step shockwaves
      for (let i = this.shockwaves.length - 1; i >= 0; i--) {
        const s = this.shockwaves[i];
        s.life += dt;
        const t = s.life / s.duration;
        if (t >= 1) {
          this.shockwaves.splice(i, 1);
        } else {
          s.radius = lerp(2, s.maxRadius, 1 - Math.pow(1 - t, 3));
        }
      }

      // Step nuclear mushroom clouds
      for (let i = this.mushroomClouds.length - 1; i >= 0; i--) {
        const mc = this.mushroomClouds[i];
        mc.life += dt;
        if (mc.life >= mc.duration) {
          this.mushroomClouds.splice(i, 1);
        }
      }

      // Step floaters
      for (let i = this.floaters.length - 1; i >= 0; i--) {
        const f = this.floaters[i];
        f.life += dt;
        if (f.life >= f.duration) {
          this.floaters.splice(i, 1);
        }
      }

      // Update camera smoothly so the missile stays clearly framed in the upper-middle sky, never behind the minimap
      const playGroundY = this.getPlayGroundY();
      let targetCamX = 115;
      let targetCamY = 0;
      let targetPpm = clamp(this.width / 340, 1.35, 3.0);

      if (sim.phase === 'flying' && sim.leadMissile) {
        const m = sim.leadMissile;
        // Zoom out smoothly with altitude while keeping low/mid flights close and readable
        const altSpan = Math.max(130, m.y * 1.55 + 110);
        const idealPpm = (playGroundY * 0.72) / altSpan;
        targetPpm = clamp(idealPpm, 0.008, clamp(this.width / 300, 1.5, 2.9));

        const viewWidthMeters = this.width / targetPpm;
        targetCamX = Math.max(viewWidthMeters * 0.24, m.x + viewWidthMeters * 0.08);
        // Keep ground anchored at playGroundY when low, and center missile vertically in upper-middle sky when high
        targetCamY = Math.max(0, m.y - (playGroundY * 0.48) / targetPpm);
      } else if (sim.phase === 'impact_hold') {
        const blastZoom = clamp(
          (this.width * 0.34) / Math.max(90, stats.blastRadius * 1.9),
          0.12,
          2.3
        );
        targetPpm = blastZoom;
        targetCamX = Math.max(80, sim.lastImpactX);
        targetCamY = 0;
      }

      const smooth = 1 - Math.exp(-dt * (sim.phase === 'flying' ? 8.5 : 4.5));
      this.camX = lerp(this.camX, targetCamX, smooth);
      this.camY = lerp(this.camY, targetCamY, smooth);
      this.ppm = lerp(this.ppm, targetPpm, smooth);

      // Hard clamp during flight so rapid descents can never drop the missile behind the bottom range bar
      if (sim.phase === 'flying' && sim.leadMissile) {
        const maxCamY = Math.max(0, sim.leadMissile.y - 18 / Math.max(0.005, this.ppm));
        if (this.camY > maxCamY) {
          this.camY = maxCamY;
        }
      }
      if (this.camY < 0) this.camY = 0;
    }

    render(sim, state, stats, previewArc, activeBossSolution = null) {
      const ctx = this.ctx;
      const w = this.width;
      const h = this.height;

      ctx.imageSmoothingEnabled = false;
      ctx.save();

      // Screen shake offset (quantized to 2px pixel steps)
      if (this.shakeMag > 0.2) {
        const sx = Math.round(((Math.random() - 0.5) * this.shakeMag * 2) / 2) * 2;
        const sy = Math.round(((Math.random() - 0.5) * this.shakeMag * 2) / 2) * 2;
        ctx.translate(sx, sy);
      }

      const currentAlt =
        sim.phase === 'flying' && sim.leadMissile ? sim.leadMissile.y : Math.max(0, this.camY - 60);

      this._drawSkyAndAtmosphere(ctx, w, h, currentAlt);
      this._drawParallaxLandscape(ctx, w, h, currentAlt);
      this._drawWeatherOverlay(ctx, w, h, stats);
      this._drawAltitudeGrid(ctx, w, h);
      this._drawTerrainAndMarkers(ctx, w, h, sim.rangeTargets, state.bestDistance);
      this._drawFireZones(ctx, sim.fireZones);
      this._drawTargets(ctx, sim.rangeTargets, state.lockedBossId);
      this._drawOrbitalLaser(ctx, sim.laserTarget);
      const displayAngle = activeBossSolution ? activeBossSolution.angleDeg : state.launchAngle;
      this._drawLauncher(ctx, displayAngle, stats, sim.phase === 'ready');

      // Draw trajectory preview while ready or reloading (+ Ballistic Computer / Boss Lock reticle)
      if ((sim.phase === 'ready' || sim.phase === 'reloading') && previewArc && previewArc.length > 1) {
        this._drawTrajectoryPreview(ctx, previewArc, stats.hasBallisticComp, !!activeBossSolution);
      }

      // Draw active flight trails, detached boosters, missiles, submunitions
      this._drawFlightEntities(ctx, sim, stats);

      // Draw particles, mushroom clouds & shockwaves
      this._drawMushroomClouds(ctx);
      this._drawShockwaves(ctx);
      this._drawParticles(ctx);
      this._drawFloaters(ctx);

      // Detonation flash overlay
      if (this.flashAlpha > 0.01) {
        ctx.fillStyle = `rgba(255, 245, 220, ${this.flashAlpha.toFixed(3)})`;
        ctx.fillRect(-30, -30, w + 60, h + 60);
      }

      ctx.restore();

      // Draw crisp trajectory minimap along bottom (unaffected by screen shake)
      this._drawMinimap(ctx, w, h, sim, state, stats, previewArc);
    }

    _drawWeatherOverlay(ctx, w, h, stats) {
      const wDef = stats.weatherDef;
      if (!wDef) return;
      const wind = stats.windSpeed || 0;

      // Pixel wind streaks across the sky for Tailwind / Headwind / Jet Stream
      if (Math.abs(wind) >= 6 || wDef.id === 'jetstream') {
        const effSpeed = wind !== 0 ? wind : 20;
        const dir = effSpeed >= 0 ? 1 : -1;
        const speedPx = Math.max(85, Math.abs(effSpeed) * 9);
        ctx.save();
        ctx.fillStyle =
          wDef.id === 'jetstream'
            ? 'rgba(56, 189, 248, 0.35)'
            : dir > 0
            ? 'rgba(134, 239, 172, 0.28)'
            : 'rgba(253, 186, 116, 0.32)';
        for (let i = 0; i < 16; i++) {
          const base = i * 197.3;
          const sx =
            ((((base + this.time * speedPx * dir) % (w + 160)) + (w + 160)) % (w + 160)) - 80;
          const sy = 40 + ((i * 73) % Math.max(120, this.getPlayGroundY() - 60));
          const len = 18 + (i % 4) * 10;
          ctx.fillRect(Math.round(sx), Math.round(sy), len, 2);
        }
        ctx.restore();
      }

      // Ion storm occasional pixel lightning bolt
      if (wDef.id === 'ionstorm') {
        const pulse = Math.sin(this.time * 3.7) * Math.sin(this.time * 11.3);
        if (pulse > 0.86) {
          ctx.save();
          ctx.fillStyle = 'rgba(192, 132, 252, 0.14)';
          ctx.fillRect(0, 0, w, h);
          const lx = Math.round(((Math.floor(this.time * 2) * 313) % Math.max(100, w - 160)) + 80);
          ctx.fillStyle = '#e0f2fe';
          let cy = 0;
          let cx = lx;
          for (let seg = 0; seg < 7; seg++) {
            const stepY = 26;
            const stepX = (seg % 2 === 0 ? 1 : -1) * 14;
            ctx.fillRect(cx, cy, 4, stepY);
            ctx.fillRect(Math.min(cx, cx + stepX), cy + stepY - 3, Math.abs(stepX) + 4, 4);
            cx += stepX;
            cy += stepY;
          }
          ctx.restore();
        }
      }
    }

    _drawOrbitalLaser(ctx, target) {
      if (!target || target.destroyed) return;
      const pt = this.worldToScreen(target.x, 0);
      if (pt.x < -40 || pt.x > this.width + 40) return;
      const x = Math.round(pt.x);
      const gy = Math.round(pt.y);
      const flicker = 0.72 + 0.28 * Math.sin(this.time * 28);

      ctx.save();
      ctx.globalAlpha = flicker;
      // Wide outer red orbital beam
      ctx.fillStyle = 'rgba(239, 68, 68, 0.35)';
      ctx.fillRect(x - 6, 0, 12, gy);
      // Bright crimson core
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(x - 2, 0, 4, gy);
      // White-hot center filament
      ctx.fillStyle = '#fee2e2';
      ctx.fillRect(x - 1, 0, 2, gy);

      // Ground target-lock diamond & label
      ctx.globalAlpha = 1;
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 2;
      ctx.strokeRect(x - 14, gy - 32, 28, 28);
      ctx.font = '700 8px "Silkscreen", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#04070d';
      ctx.fillText('LASER PAINT', x + 1, gy - 37);
      ctx.fillStyle = '#fca5a5';
      ctx.fillText('LASER PAINT', x, gy - 38);
      ctx.restore();
    }

    _drawFireZones(ctx, fireZones) {
      if (!fireZones || fireZones.length === 0) return;
      const groundY = Math.round(this.worldToScreen(0, 0).y);
      ctx.save();
      for (const fz of fireZones) {
        const pt = this.worldToScreen(fz.x, 0);
        const rw = Math.max(20, Math.round(fz.radius * this.ppm));
        if (pt.x + rw < -20 || pt.x - rw > this.width + 20) continue;
        const alpha = clamp(fz.life / Math.max(0.1, fz.maxLife), 0, 1);
        ctx.globalAlpha = alpha;
        // Blazing stepped pixel flames along the scorched ground
        const flames = Math.max(6, Math.min(22, Math.round(rw / 8)));
        for (let i = 0; i < flames; i++) {
          const frac = flames > 1 ? (i / (flames - 1)) * 2 - 1 : 0;
          const fx = Math.round(pt.x + frac * rw * 0.88);
          const wave = Math.abs(Math.sin(this.time * 14 + i * 2.1));
          const fh = Math.round((10 + wave * 18) * (1 - Math.abs(frac) * 0.35));
          ctx.fillStyle = fz.radioactive ? '#15803d' : '#dc2626';
          ctx.fillRect(fx - 4, groundY - fh, 8, fh);
          ctx.fillStyle = fz.radioactive ? '#84cc16' : '#f97316';
          ctx.fillRect(fx - 3, groundY - Math.round(fh * 0.7), 6, Math.round(fh * 0.7));
          ctx.fillStyle = fz.radioactive ? '#ecfccb' : '#fde047';
          ctx.fillRect(fx - 2, groundY - Math.round(fh * 0.38), 4, Math.round(fh * 0.38));
        }
      }
      ctx.restore();
    }

    _drawSkyAndAtmosphere(ctx, w, h, altitude) {
      // Smoothly transition sky from proving-grounds daylight -> stratosphere -> deep space!
      const spaceFactor = clamp((altitude - 1500) / 35000, 0, 1);
      const midFactor = clamp(altitude / 8000, 0, 1);

      const topDay = [32, 76, 134];
      const topStrat = [12, 22, 54];
      const topSpace = [4, 7, 16];

      const botDay = [180, 212, 232];
      const botStrat = [48, 86, 138];
      const botSpace = [14, 24, 52];

      const topCol =
        spaceFactor > 0.15
          ? mixColor(topStrat, topSpace, (spaceFactor - 0.15) / 0.85)
          : mixColor(topDay, topStrat, midFactor);
      const botCol =
        spaceFactor > 0.15
          ? mixColor(botStrat, botSpace, (spaceFactor - 0.15) / 0.85)
          : mixColor(botDay, botStrat, midFactor);

      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, topCol);
      grad.addColorStop(0.75, botCol);
      grad.addColorStop(1, mixColor([232, 210, 178], [22, 34, 62], midFactor));
      ctx.fillStyle = grad;
      ctx.fillRect(-30, -30, w + 60, h + 60);

      // Pixel-art square stars fade in above 3km altitude
      const starAlpha = clamp((altitude - 2500) / 12000, 0, 1);
      if (starAlpha > 0.02) {
        for (const st of this.stars) {
          const twinkle = 0.6 + 0.4 * Math.sin(this.time * 2.4 + st.twinkle);
          const sz = Math.max(2, Math.round(st.size * 1.4));
          ctx.fillStyle = `rgba(240, 248, 255, ${(starAlpha * twinkle).toFixed(3)})`;
          ctx.fillRect(Math.round(st.rx * w), Math.round(st.ry * h), sz, sz);
        }
      }
    }

    _drawParallaxLandscape(ctx, w, h, altitude) {
      const groundScreenY = this.worldToScreen(0, 0).y;

      // Render Nano Banana 16-bit desert proving grounds panorama at low/mid altitudes
      if (this.bgReady && this.bgImage && altitude < 18000) {
        const bgAlpha = clamp(1 - (altitude - 2500) / 13500, 0, 1);
        if (bgAlpha > 0.02) {
          ctx.save();
          ctx.globalAlpha = bgAlpha;
          ctx.imageSmoothingEnabled = false;
          // Fit backdrop height so its desert horizon line (~80% down image) meets our ground plane
          const drawH = Math.max(h * 0.95, 420);
          const aspect = this.bgImage.width / Math.max(1, this.bgImage.height);
          const drawW = Math.round(drawH * aspect);
          const drawY = Math.round(groundScreenY - drawH * 0.8);
          const scroll = ((this.camX * 0.22) % (drawW * 2) + drawW * 2) % (drawW * 2);

          // Tile with alternating horizontal flip so seams stay completely seamless
          for (let tile = -1; tile <= Math.ceil(w / drawW) + 2; tile++) {
            const tileWorldIdx = Math.floor((this.camX * 0.22) / drawW) + tile;
            const xPos = Math.round(tile * drawW - (scroll % drawW));
            const flip = Math.abs(tileWorldIdx) % 2 === 1;
            ctx.save();
            if (flip) {
              ctx.translate(xPos + drawW, drawY);
              ctx.scale(-1, 1);
              ctx.drawImage(this.bgImage, 0, 0, drawW, drawH);
            } else {
              ctx.drawImage(this.bgImage, xPos, drawY, drawW, drawH);
            }
            ctx.restore();
          }
          ctx.restore();
          return;
        }
      }

      // Fallback pixel cloud deck & mountain ridges if backdrop image hasn't loaded yet
      if (altitude < 16000) {
        const cloudFade = clamp(1 - (altitude - 5000) / 11000, 0, 1);
        for (const c of this.clouds) {
          const screenX =
            (((c.x - this.camX * 0.18 + this.time * 4) % (w + 460)) + (w + 460)) % (w + 460) - 230;
          const pt = this.worldToScreen(this.camX, c.y);
          if (pt.y < -80 || pt.y > h + 40) continue;
          ctx.fillStyle = `rgba(255, 255, 255, ${(c.alpha * cloudFade).toFixed(3)})`;
          ctx.fillRect(Math.round(screenX - c.w * 0.4), Math.round(pt.y - c.h * 0.3), Math.round(c.w * 0.8), Math.round(c.h * 0.6));
          ctx.fillRect(Math.round(screenX - c.w * 0.25), Math.round(pt.y - c.h * 0.55), Math.round(c.w * 0.5), Math.round(c.h * 0.35));
        }
      }

      if (groundScreenY > -40 && groundScreenY < h + 160) {
        const layers = [
          { parallax: 0.06, height: 110, color: '#6b7e94', step: 140 },
          { parallax: 0.14, height: 62, color: '#7a776d', step: 95 },
        ];
        for (const layer of layers) {
          ctx.fillStyle = layer.color;
          ctx.beginPath();
          ctx.moveTo(-40, groundScreenY + 20);
          const scroll = this.camX * layer.parallax * 0.6;
          for (let sx = -40; sx <= w + layer.step; sx += layer.step) {
            const worldSample = Math.floor((sx + scroll) / layer.step);
            const ridge =
              Math.abs(Math.sin(worldSample * 1.73) * 0.65 + Math.cos(worldSample * 0.71) * 0.35);
            const px = sx - ((scroll % layer.step) + layer.step) % layer.step;
            const py = groundScreenY - ridge * layer.height;
            ctx.lineTo(px, py);
          }
          ctx.lineTo(w + 60, groundScreenY + 20);
          ctx.closePath();
          ctx.fill();
        }
      }
    }

    _drawAltitudeGrid(ctx, w, h) {
      // Draw subtle horizontal altitude bands at clean round numbers (500m, 1km, 5km, 10km, 50km...)
      const viewHeightMeters = h / this.ppm;
      const rawStep = viewHeightMeters / 4;
      const pow10 = Math.pow(10, Math.floor(Math.log10(Math.max(50, rawStep))));
      const niceMult = rawStep / pow10 >= 5 ? 5 : rawStep / pow10 >= 2 ? 2 : 1;
      const step = Math.max(100, pow10 * niceMult);

      const minAlt = Math.max(step, Math.floor((this.camY - viewHeightMeters) / step) * step);
      const maxAlt = this.camY + viewHeightMeters;

      ctx.save();
      ctx.font = '700 10px "Silkscreen", monospace';
      ctx.textAlign = 'right';
      for (let alt = minAlt; alt <= maxAlt; alt += step) {
        const sy = Math.round(this.worldToScreen(0, alt).y);
        if (sy < 18 || sy > h - 98) continue;
        const isKarman = alt === 100000;
        ctx.strokeStyle = isKarman ? 'rgba(56, 189, 248, 0.55)' : 'rgba(255, 255, 255, 0.16)';
        ctx.setLineDash([4, 6]);
        ctx.beginPath();
        ctx.moveTo(0, sy);
        ctx.lineTo(w, sy);
        ctx.stroke();

        ctx.fillStyle = isKarman ? '#7dd3fc' : 'rgba(241, 245, 249, 0.65)';
        const label = isKarman ? '100 KM · KARMAN LINE' : `ALT ${SSM.formatDistance(alt).toUpperCase()}`;
        ctx.fillText(label, w - 14, sy - 4);
      }
      ctx.restore();
    }

    _drawTerrainAndMarkers(ctx, w, h, rangeTargets, bestDistance) {
      const groundY = Math.round(this.worldToScreen(0, 0).y);
      if (groundY > h + 40) return;

      // Pixel-art stratified desert earth bands matching the Nano Banana proving grounds palette
      ctx.fillStyle = '#c8a96e';
      ctx.fillRect(-30, groundY - 2, w + 60, 4);
      ctx.fillStyle = '#a3804e';
      ctx.fillRect(-30, groundY + 2, w + 60, 12);
      ctx.fillStyle = '#7c5d3a';
      ctx.fillRect(-30, groundY + 14, w + 60, 22);
      ctx.fillStyle = '#4e3924';
      ctx.fillRect(-30, groundY + 36, w + 60, Math.max(40, h - groundY + 20));
      ctx.fillStyle = '#291d14';
      ctx.fillRect(-30, groundY - 2, w + 60, 2);

      // Launch pad concrete apron around x = 0
      const padLeft = Math.round(this.worldToScreen(-28, 0).x);
      const padRight = Math.round(this.worldToScreen(24, 0).x);
      if (padRight > -20 && padLeft < w + 20) {
        const pw = Math.max(14, padRight - padLeft);
        ctx.fillStyle = '#334155';
        ctx.fillRect(padLeft, groundY - 4, pw, 12);
        ctx.strokeStyle = '#090d16';
        ctx.lineWidth = 2;
        ctx.strokeRect(padLeft, groundY - 4, pw, 12);
        ctx.fillStyle = '#f59e0b';
        ctx.fillRect(padLeft + 2, groundY - 2, pw - 4, 3);
      }

      // Stepped pixel craters
      for (const c of rangeTargets.craters) {
        const pt = this.worldToScreen(c.x, 0);
        const rx = Math.max(6, Math.round(c.radius * this.ppm));
        if (pt.x + rx < -10 || pt.x - rx > w + 10) continue;
        const cx = Math.round(pt.x);
        ctx.fillStyle = '#2c2017';
        ctx.fillRect(cx - rx, groundY, rx * 2, 4);
        ctx.fillStyle = '#1b130d';
        ctx.fillRect(cx - Math.round(rx * 0.7), groundY + 4, Math.round(rx * 1.4), 4);
      }

      // Range distance ruler ticks along ground
      const viewMeters = w / this.ppm;
      const rawStep = viewMeters / 6;
      const pow10 = Math.pow(10, Math.floor(Math.log10(Math.max(25, rawStep))));
      const niceMult = rawStep / pow10 >= 5 ? 5 : rawStep / pow10 >= 2 ? 2 : 1;
      const step = Math.max(50, pow10 * niceMult);

      const startX = Math.max(0, Math.floor((this.camX - viewMeters) / step) * step);
      const endX = this.camX + viewMeters;

      ctx.save();
      ctx.font = '700 10px "Silkscreen", monospace';
      ctx.textAlign = 'center';
      for (let mx = startX; mx <= endX; mx += step) {
        const pt = this.worldToScreen(mx, 0);
        if (pt.x < -30 || pt.x > w + 30) continue;
        const tx = Math.round(pt.x);
        ctx.fillStyle = '#090d16';
        ctx.fillRect(tx - 1, groundY, 4, 10);
        ctx.fillStyle = '#fde047';
        ctx.fillRect(tx, groundY, 2, 8);
        const txt = mx === 0 ? 'PAD 0M' : SSM.formatDistance(mx).toUpperCase();
        ctx.fillStyle = '#090d16';
        ctx.fillText(txt, tx + 1, groundY + 23);
        ctx.fillStyle = '#f8fafc';
        ctx.fillText(txt, tx, groundY + 22);
      }

      // Personal best flag marker
      if (bestDistance > 10) {
        const bp = this.worldToScreen(bestDistance, 0);
        if (bp.x > -20 && bp.x < w + 20) {
          const bx = Math.round(bp.x);
          ctx.fillStyle = '#090d16';
          ctx.fillRect(bx - 1, groundY - 36, 4, 36);
          ctx.fillStyle = '#facc15';
          ctx.fillRect(bx, groundY - 36, 2, 36);
          ctx.fillRect(bx + 2, groundY - 36, 22, 12);
          ctx.strokeStyle = '#090d16';
          ctx.lineWidth = 2;
          ctx.strokeRect(bx + 2, groundY - 36, 22, 12);

          ctx.font = '700 10px "Silkscreen", monospace';
          const lbl = `BEST ${SSM.formatDistance(bestDistance).toUpperCase()}`;
          ctx.fillStyle = '#090d16';
          ctx.fillText(lbl, bx + 1, groundY - 43);
          ctx.fillStyle = '#fef08a';
          ctx.fillText(lbl, bx, groundY - 44);
        }
      }
      ctx.restore();
    }

    _drawTargets(ctx, rangeTargets, lockedBossId = null) {
      const groundY = Math.round(this.worldToScreen(0, 0).y);
      if (groundY > this.height + 60) return;

      const viewMeters = this.width / this.ppm;
      const visible = rangeTargets.queryRange(
        this.camX - viewMeters * 0.65,
        this.camX + viewMeters * 0.8
      );

      for (const t of visible) {
        const pt = this.worldToScreen(t.x, 0);
        const minW = t.isBoss ? 64 : t.type === 'barricade' ? 24 : 30;
        const sw = Math.max(minW, Math.round(t.width * this.ppm));

        ctx.save();
        ctx.translate(Math.round(pt.x), groundY);
        ctx.imageSmoothingEnabled = false;

        if (t.destroyed) {
          // Detailed 16-bit smoldering wreckage sprite
          const rub = this.sprites.rubble;
          if (rub) {
            const rw = Math.max(26, Math.round(sw * 1.05));
            const rh = Math.round((rw * rub.height) / Math.max(1, rub.width));
            ctx.drawImage(rub, Math.round(-rw * 0.5), -rh + 2, rw, rh);
          } else {
            ctx.fillStyle = '#292524';
            ctx.fillRect(Math.round(-sw * 0.45), -8, Math.round(sw * 0.9), 8);
          }
          if (t.isBoss) {
            ctx.font = '700 9px "Silkscreen", monospace';
            ctx.textAlign = 'center';
            ctx.fillStyle = '#04070d';
            ctx.fillText(`${t.name} DESTROYED`, 1, -25);
            ctx.fillStyle = '#4ade80';
            ctx.fillText(`${t.name} DESTROYED`, 0, -26);
          }
          ctx.restore();
          continue;
        }

        // Resolve matching 16-bit pixel sprite for every single structure archetype
        const spriteKey = t.isBoss
          ? 'boss'
          : t.type === 'outpost'
          ? 'bunker'
          : t.type;
        const spr = this.sprites[spriteKey] || this.sprites.bunker;

        let drawW = sw;
        let drawH = Math.max(16, Math.round(t.height * this.ppm));

        if (spr) {
          drawH = Math.round((drawW * spr.height) / Math.max(1, spr.width));
          if (t.hitFlash > 0.1) {
            ctx.save();
            ctx.filter = 'brightness(2.1) contrast(1.1)';
            ctx.drawImage(spr, Math.round(-drawW * 0.5), -drawH + 2, drawW, drawH);
            ctx.restore();
          } else {
            ctx.drawImage(spr, Math.round(-drawW * 0.5), -drawH + 2, drawW, drawH);
          }
        }

        // Boss Fortress: Energy Shield Dome + Armored Boss Nameplate & HP Bar
        if (t.isBoss) {
          if (lockedBossId === t.id) {
            const pulse = 1 + 0.06 * Math.sin(this.time * 10);
            const r = Math.round(Math.max(drawW * 0.62, drawH * 0.9) * pulse);
            ctx.strokeStyle = '#fde047';
            ctx.lineWidth = 2;
            ctx.strokeRect(-r, -Math.round(drawH * 1.15), r * 2, Math.round(drawH * 1.18));
          }

          if (t.shieldActive) {
            const shieldR = Math.round(Math.max(drawW * 0.56, drawH * 0.95));
            ctx.strokeStyle = '#38bdf8';
            ctx.lineWidth = 2;
            ctx.setLineDash([5, 4]);
            ctx.beginPath();
            ctx.arc(0, 0, shieldR, Math.PI, Math.PI * 2);
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.fillStyle = 'rgba(56, 189, 248, 0.12)';
            ctx.beginPath();
            ctx.arc(0, 0, shieldR, Math.PI, Math.PI * 2);
            ctx.fill();
          }

          const bw = Math.max(92, Math.round(drawW * 0.95));
          const barY = -Math.max(drawH, Math.round(drawW * 0.56)) - 22;
          const frac = clamp(t.hp / Math.max(1, t.maxHp), 0, 1);

          ctx.fillStyle = '#04070d';
          ctx.fillRect(-bw / 2 - 2, barY - 2, bw + 4, 12);
          ctx.fillStyle = '#1e293b';
          ctx.fillRect(-bw / 2, barY, bw, 8);
          ctx.fillStyle = t.shieldActive ? '#38bdf8' : '#ef4444';
          ctx.fillRect(-bw / 2, barY, Math.round(bw * frac), 8);

          ctx.font = '700 9px "Silkscreen", monospace';
          ctx.textAlign = 'center';
          const tag = `BOSS: ${t.name}${t.shieldActive ? ' [SHIELD]' : ''}`;
          ctx.fillStyle = '#04070d';
          ctx.fillText(tag, 1, barY - 5);
          ctx.fillStyle = t.shieldActive ? '#7dd3fc' : '#fca5a5';
          ctx.fillText(tag, 0, barY - 6);
          ctx.restore();
          continue;
        }

        // Crisp pixel health bar if damaged
        if (t.hp < t.maxHp && drawW >= 14) {
          const bw = Math.max(24, Math.round(drawW * 0.85));
          const frac = clamp(t.hp / t.maxHp, 0, 1);
          ctx.fillStyle = '#04070d';
          ctx.fillRect(-bw / 2 - 1, -drawH - 9, bw + 2, 6);
          ctx.fillStyle = frac > 0.4 ? '#f59e0b' : '#ef4444';
          ctx.fillRect(-bw / 2, -drawH - 8, Math.round(bw * frac), 4);
        }

        ctx.restore();
      }
    }

    _drawLauncher(ctx, angleDeg, stats, showLoadedMissile) {
      const tier = stats.launcherTier;
      const pt = this.worldToScreen(0, 0);
      if (pt.x < -120 || pt.x > this.width + 120 || pt.y > this.height + 120) return;

      const scale = clamp(this.ppm / 2.0, 0.45, 1.4);
      const rad = (angleDeg * Math.PI) / 180;
      const recoilOffset = this.recoil * 6;

      ctx.save();
      ctx.translate(Math.round(pt.x), Math.round(pt.y));
      ctx.scale(scale, scale);
      ctx.imageSmoothingEnabled = false;

      // Hydraulic elevation piston connecting flatbed to the pivoting launch rail
      const pivotX = -16;
      const pivotY = -20;
      const armAttachX = pivotX + Math.cos(rad) * 18;
      const armAttachY = pivotY - Math.sin(rad) * 18;
      ctx.strokeStyle = '#090d16';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(4, -20);
      ctx.lineTo(armAttachX, armAttachY);
      ctx.stroke();
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(4, -20);
      ctx.lineTo(armAttachX, armAttachY);
      ctx.stroke();

      // Detailed 16-bit riveted steel launch gantry rail mounted on the flatbed
      ctx.save();
      ctx.translate(pivotX, pivotY);
      ctx.rotate(-rad);
      ctx.translate(-recoilOffset, 0);

      const railLen = 40 + tier * 6;
      // Outer dark charcoal outline
      ctx.fillStyle = '#090d16';
      ctx.fillRect(-10, -7, railLen + 4, 14);
      // Shaded steel rail girder
      ctx.fillStyle = tier >= 3 ? '#1e3a5f' : '#334155';
      ctx.fillRect(-8, -5, railLen, 10);
      ctx.fillStyle = tier >= 3 ? '#38bdf8' : '#64748b';
      ctx.fillRect(-8, -5, railLen, 2);
      // Hazard / EM coil segments along rail side
      for (let rx = -4; rx < railLen - 10; rx += 8) {
        ctx.fillStyle = tier >= 4 ? '#c084fc' : tier >= 3 ? '#38bdf8' : '#eab308';
        ctx.fillRect(rx, -1, 4, 3);
      }
      // Rear blast deflector plate
      ctx.fillStyle = '#090d16';
      ctx.fillRect(-13, -9, 5, 18);
      ctx.fillStyle = '#475569';
      ctx.fillRect(-12, -8, 3, 16);

      if (showLoadedMissile) {
        const ammoId = stats.ammoDef ? stats.ammoDef.id : 'he';
        ctx.save();
        ctx.translate(railLen * 0.48, -11);
        this._drawMissileBody(ctx, false, stats.missileTier, stats.warheadTier, 0.74, ammoId);
        ctx.restore();
      }
      ctx.restore();

      // Render Nano Banana 16-bit armored TEL missile launcher truck sprite
      const truckSpr = this.sprites.launcher;
      if (truckSpr) {
        const truckW = 94 + tier * 5;
        const truckH = Math.round((truckW * truckSpr.height) / Math.max(1, truckSpr.width));
        ctx.drawImage(truckSpr, Math.round(-truckW * 0.56), -truckH + 2, truckW, truckH);

        // Tier-upgraded glowing electromagnetic / reactor trim mounted on chassis
        if (tier >= 2) {
          ctx.fillStyle = '#090d16';
          ctx.fillRect(-35, -19, 30, 5);
          ctx.fillStyle = tier >= 4 ? '#c084fc' : tier >= 3 ? '#38bdf8' : '#f59e0b';
          ctx.fillRect(-34, -18, 28, 3);
        }
      }

      ctx.restore();
    }

    _drawTrajectoryPreview(ctx, previewArc, hasBallisticComp, isBossLocked = false) {
      ctx.save();
      ctx.strokeStyle = isBossLocked
        ? 'rgba(239, 68, 68, 0.85)'
        : hasBallisticComp
        ? 'rgba(74, 222, 128, 0.72)'
        : 'rgba(251, 191, 36, 0.58)';
      ctx.lineWidth = isBossLocked ? 2.5 : 2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      let started = false;
      for (let i = 0; i < previewArc.length; i++) {
        const pt = this.worldToScreen(previewArc[i].x, previewArc[i].y);
        if (!started) {
          ctx.moveTo(pt.x, pt.y);
          started = true;
        } else {
          ctx.lineTo(pt.x, pt.y);
        }
        if (pt.x > this.width + 60) break;
      }
      ctx.stroke();

      // Ballistic Computer or Boss Lock: draw crisp animated impact crosshair on the ground!
      if ((hasBallisticComp || isBossLocked) && previewArc.length > 1) {
        const end = previewArc[previewArc.length - 1];
        const ep = this.worldToScreen(end.x, 0);
        if (ep.x >= 0 && ep.x <= this.width) {
          ctx.setLineDash([]);
          const cx = Math.round(ep.x);
          const cy = Math.round(ep.y);
          const pulse = 10 + Math.round(Math.sin(this.time * 8) * 2);
          const col = isBossLocked ? '#ef4444' : '#4ade80';
          ctx.strokeStyle = col;
          ctx.lineWidth = 2;
          ctx.strokeRect(cx - pulse, cy - pulse, pulse * 2, pulse * 2);
          ctx.fillStyle = col;
          ctx.fillRect(cx - 2, cy - 16, 4, 32);
          ctx.font = '700 9px "Silkscreen", monospace';
          ctx.textAlign = 'center';
          ctx.fillText(
            isBossLocked
              ? `LOCKED ${SSM.formatDistance(end.x).toUpperCase()}`
              : `IMPACT ${SSM.formatDistance(end.x).toUpperCase()}`,
            cx,
            cy - 22
          );
        }
      }
      ctx.restore();
    }

    _drawFlightEntities(ctx, sim, stats) {
      const zoomScale = this.getMissileZoomScale();

      // Draw missile smoke trails (thickness scales down naturally as camera zooms out)
      for (const m of sim.missiles) {
        if (m.trail.length < 2) continue;
        ctx.save();
        ctx.lineCap = 'butt';
        ctx.lineJoin = 'miter';
        for (let i = 1; i < m.trail.length; i++) {
          const p0 = this.worldToScreen(m.trail[i - 1].x, m.trail[i - 1].y);
          const p1 = this.worldToScreen(m.trail[i].x, m.trail[i].y);
          const age = i / m.trail.length;
          ctx.strokeStyle = m.trail[i].burning
            ? `rgba(255, 232, 185, ${(age * 0.82).toFixed(3)})`
            : `rgba(241, 245, 249, ${(age * 0.52).toFixed(3)})`;
          ctx.lineWidth = Math.max(1.2, (1.8 + age * 4.4) * zoomScale);
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Draw falling spent boosters (shaded 16-bit pixel booster stage with nozzle & hazard band)
      for (const b of sim.boosters) {
        if (!b.alive) continue;
        const pt = this.worldToScreen(b.x, b.y);
        ctx.save();
        ctx.translate(pt.x, pt.y);
        ctx.rotate(-b.angle);
        ctx.scale(zoomScale, zoomScale);
        ctx.fillStyle = '#090d16';
        ctx.fillRect(-13, -6, 26, 12);
        ctx.fillStyle = '#64748b';
        ctx.fillRect(-10, -4, 21, 8);
        ctx.fillStyle = '#cbd5e1';
        ctx.fillRect(-10, -4, 21, 3);
        ctx.fillStyle = '#eab308';
        ctx.fillRect(2, -4, 4, 8);
        ctx.fillStyle = '#334155';
        ctx.fillRect(-12, -5, 4, 10);
        ctx.restore();
      }

      // Draw active cluster submunitions (pointed 16-bit crimson bomblets with tail glow)
      for (const sub of sim.submunitions) {
        if (!sub.alive) continue;
        const pt = this.worldToScreen(sub.x, sub.y);
        ctx.save();
        ctx.translate(pt.x, pt.y);
        ctx.rotate(-sub.angle);
        const subScale = Math.max(0.55, zoomScale);
        ctx.scale(subScale, subScale);
        ctx.fillStyle = '#090d16';
        ctx.fillRect(-9, -5, 19, 10);
        ctx.fillStyle = '#475569';
        ctx.fillRect(-7, -3, 9, 6);
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(2, -3, 6, 6);
        ctx.fillRect(8, -2, 2, 4);
        ctx.fillStyle = '#fde047';
        ctx.fillRect(-12, -2, 4, 4);
        ctx.restore();
      }

      // Draw enemy SAM interceptor missiles & glowing flare decoys!
      if (sim.samMissiles && sim.samMissiles.length > 0) {
        for (const sam of sim.samMissiles) {
          if (!sam.alive) continue;
          if (sam.trail.length > 1) {
            ctx.save();
            ctx.strokeStyle = sam.spoofed ? 'rgba(148, 163, 184, 0.5)' : 'rgba(239, 68, 68, 0.85)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            for (let i = 0; i < sam.trail.length; i++) {
              const tp = this.worldToScreen(sam.trail[i].x, sam.trail[i].y);
              if (i === 0) ctx.moveTo(tp.x, tp.y);
              else ctx.lineTo(tp.x, tp.y);
            }
            ctx.stroke();
            ctx.restore();
          }
          const sp = this.worldToScreen(sam.x, sam.y);
          ctx.save();
          ctx.translate(Math.round(sp.x), Math.round(sp.y));
          ctx.rotate(-sam.angle);
          ctx.fillStyle = '#090d16';
          ctx.fillRect(-10, -4, 20, 8);
          ctx.fillStyle = '#f8fafc';
          ctx.fillRect(-8, -2, 12, 4);
          ctx.fillStyle = '#ef4444';
          ctx.fillRect(4, -2, 5, 4);
          ctx.fillStyle = '#fde047';
          ctx.fillRect(-13, -2, 4, 4);
          ctx.restore();
        }
      }

      if (sim.flares && sim.flares.length > 0) {
        for (const fl of sim.flares) {
          const fp = this.worldToScreen(fl.x, fl.y);
          ctx.save();
          ctx.fillStyle = '#fef08a';
          ctx.fillRect(Math.round(fp.x - 4), Math.round(fp.y - 4), 8, 8);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(Math.round(fp.x - 2), Math.round(fp.y - 2), 4, 4);
          ctx.restore();
        }
      }

      // Draw active missiles using ammo-specific pixel sprites, scaled proportionally with camera zoom
      const activeAmmoId =
        (sim.activeStats && sim.activeStats.ammoDef && sim.activeStats.ammoDef.id) ||
        (stats.ammoDef && stats.ammoDef.id) ||
        'he';

      for (const m of sim.missiles) {
        if (!m.alive) continue;
        const pt = this.worldToScreen(m.x, m.y);
        const isLead = m === sim.leadMissile;
        this._drawMissileSprite(
          ctx,
          pt.x,
          pt.y,
          m.angle,
          m.burning,
          stats.missileTier,
          stats.warheadTier,
          isLead,
          zoomScale,
          activeAmmoId,
          !!m.wingsDeployed
        );
      }
    }

    _drawMissileSprite(
      ctx,
      sx,
      sy,
      angleRad,
      burning,
      missileTier,
      warheadTier,
      isLead,
      zoomScale = 1.0,
      ammoId = 'he',
      wingsDeployed = false
    ) {
      // Compact tactical tracking brackets around lead missile (colored subtly by ammo mode)
      if (isLead) {
        const pulse = 1 + 0.06 * Math.sin(this.time * 10);
        const r = Math.max(12, (28 + missileTier * 2.5) * zoomScale) * pulse;
        ctx.save();
        ctx.translate(Math.round(sx), Math.round(sy));

        ctx.strokeStyle =
          ammoId === 'nuke'
            ? 'rgba(132, 204, 22, 0.95)'
            : ammoId === 'emp'
            ? 'rgba(56, 189, 248, 0.85)'
            : ammoId === 'incendiary'
            ? 'rgba(248, 113, 113, 0.85)'
            : 'rgba(253, 224, 71, 0.78)';
        ctx.lineWidth = zoomScale < 0.45 ? 1.5 : 2;
        const b = Math.round(r);
        const arm = Math.max(4, Math.round(7 * zoomScale));
        for (const [dx, dy] of [
          [-1, -1],
          [1, -1],
          [1, 1],
          [-1, 1],
        ]) {
          ctx.beginPath();
          ctx.moveTo(dx * b, dy * (b - arm));
          ctx.lineTo(dx * b, dy * b);
          ctx.lineTo(dx * (b - arm), dy * b);
          ctx.stroke();
        }
        ctx.restore();
      }

      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(-angleRad);
      this._drawMissileBody(ctx, burning, missileTier, warheadTier, zoomScale, ammoId, wingsDeployed);
      ctx.restore();
    }

    _drawMissileBody(ctx, burning, missileTier, warheadTier, scale = 1.0, ammoId = 'he', wingsDeployed = false) {
      ctx.save();
      ctx.scale(scale, scale);
      ctx.imageSmoothingEnabled = false;

      // Deployable 16-bit aerodynamic delta glide wings popping out on descent!
      if (wingsDeployed) {
        ctx.fillStyle = '#090d16';
        ctx.beginPath();
        ctx.moveTo(10, -4);
        ctx.lineTo(-16, -24);
        ctx.lineTo(-22, -24);
        ctx.lineTo(-10, -4);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(10, 4);
        ctx.lineTo(-16, 24);
        ctx.lineTo(-22, 24);
        ctx.lineTo(-10, 4);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.moveTo(7, -5);
        ctx.lineTo(-15, -21);
        ctx.lineTo(-19, -21);
        ctx.lineTo(-9, -5);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(7, 5);
        ctx.lineTo(-15, 21);
        ctx.lineTo(-19, 21);
        ctx.lineTo(-9, 5);
        ctx.closePath();
        ctx.fill();
      }

      // Pick sprite based on active warhead ammo mode (each ammo visibly transforms the rocket!)
      const spriteW = ammoId === 'nuke' ? 68 + missileTier * 4 : 58 + missileTier * 4;
      let spriteImg = null;
      if (ammoId === 'nuke' && this.sprites.missileNuke) {
        spriteImg = this.sprites.missileNuke;
      } else if (ammoId === 'bunkerBuster' && this.sprites.missileBuster) {
        spriteImg = this.sprites.missileBuster;
      } else if (ammoId === 'incendiary' && this.sprites.missileNapalm) {
        spriteImg = this.sprites.missileNapalm;
      } else if (ammoId === 'emp' && this.sprites.missileEmp) {
        spriteImg = this.sprites.missileEmp;
      } else if (missileTier >= 3 && this.sprites.stealth) {
        spriteImg = this.sprites.stealth;
      } else {
        spriteImg = this.sprites.missile || null;
      }

      const spriteH = spriteImg
        ? Math.round((spriteW * spriteImg.height) / Math.max(1, spriteImg.width))
        : 20;

      // Stepped 16-bit pixel exhaust flame tinted by ammo mode / engine tier
      if (burning) {
        const flicker = 0.8 + Math.random() * 0.45;
        const flameLen = Math.round((24 + missileTier * 6 + (ammoId === 'nuke' ? 12 : 0)) * flicker);
        const nozzleX = -spriteW * 0.47;

        let outerCol = '#ea580c';
        let midCol = '#f97316';
        let coreCol = '#fde047';

        if (ammoId === 'nuke') {
          outerCol = '#65a30d';
          midCol = '#a3e635';
          coreCol = '#f7fee7';
        } else if (ammoId === 'emp') {
          outerCol = '#0284c7';
          midCol = '#38bdf8';
          coreCol = '#e0f2fe';
        } else if (ammoId === 'incendiary') {
          outerCol = '#b91c1c';
          midCol = '#ef4444';
          coreCol = '#fb923c';
        } else if (ammoId === 'bunkerBuster') {
          outerCol = '#ca8a04';
          midCol = '#facc15';
          coreCol = '#fef9c3';
        } else if (missileTier >= 4) {
          outerCol = '#9333ea';
          midCol = '#c084fc';
          coreCol = '#f3e8ff';
        } else if (missileTier >= 3) {
          outerCol = '#0ea5e9';
          midCol = '#38bdf8';
          coreCol = '#e0f2fe';
        }

        // Outer stepped pixel flame
        ctx.fillStyle = outerCol;
        ctx.fillRect(nozzleX - flameLen * 0.45, -6, flameLen * 0.48, 12);
        ctx.fillRect(nozzleX - flameLen * 0.8, -4, flameLen * 0.4, 8);
        ctx.fillRect(nozzleX - flameLen, -2, flameLen * 0.28, 4);

        // Mid flame layer
        ctx.fillStyle = midCol;
        ctx.fillRect(nozzleX - flameLen * 0.55, -4, flameLen * 0.55, 8);
        ctx.fillRect(nozzleX - flameLen * 0.78, -2, flameLen * 0.3, 4);

        // White-hot inner pixel core
        ctx.fillStyle = coreCol;
        ctx.fillRect(nozzleX - flameLen * 0.34, -3, flameLen * 0.34, 6);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(nozzleX - flameLen * 0.16, -2, flameLen * 0.16, 4);
      }

      if (spriteImg) {
        ctx.drawImage(
          spriteImg,
          Math.round(-spriteW * 0.5),
          Math.round(-spriteH * 0.5),
          spriteW,
          spriteH
        );
      } else {
        // Fallback crisp pixel-block rocket while sprite loads
        const len = 40;
        const rad = 6;
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(-len * 0.5 - 2, -rad - 2, len + 4, rad * 2 + 4);
        ctx.fillStyle = '#e2e8f0';
        ctx.fillRect(-len * 0.5, -rad, len * 0.72, rad * 2);
        ctx.fillStyle = '#f59e0b';
        ctx.fillRect(-2, -rad, 8, rad * 2);
        ctx.fillStyle = warheadTier >= 4 ? '#a855f7' : '#ef4444';
        ctx.fillRect(len * 0.22, -rad, len * 0.28, rad * 2);
      }

      ctx.restore();
    }

    _drawMushroomClouds(ctx) {
      if (!this.mushroomClouds || this.mushroomClouds.length === 0) return;
      const groundY = Math.round(this.worldToScreen(0, 0).y);

      for (const mc of this.mushroomClouds) {
        const t = mc.life / mc.duration;
        const rise = 1 - Math.pow(1 - Math.min(1, t * 2.2), 3);
        const alpha = t < 0.65 ? 1 : clamp((1 - t) / 0.35, 0, 1);
        const pt = this.worldToScreen(mc.x, 0);
        const cx = Math.round(pt.x);
        const scale = Math.max(55, Math.min(240, Math.round(mc.radius * this.ppm)));

        const stemH = Math.round(scale * 1.45 * rise);
        const stemW = Math.max(16, Math.round(scale * 0.34));
        const capW = Math.round(scale * (0.95 + t * 0.45));
        const capH = Math.round(scale * 0.56 * Math.min(1, t * 2.5));
        const capY = groundY - stemH;

        ctx.save();
        ctx.globalAlpha = alpha;

        // Ground surge skirt ring
        const skirtW = Math.round(scale * (1.1 + t * 0.7));
        ctx.fillStyle = '#475569';
        ctx.fillRect(cx - Math.round(skirtW * 0.5), groundY - 14, skirtW, 14);
        ctx.fillStyle = t < 0.35 ? '#f97316' : '#64748b';
        ctx.fillRect(cx - Math.round(skirtW * 0.42), groundY - 10, Math.round(skirtW * 0.84), 10);

        // Tall rising pixel fire/smoke stem
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(cx - Math.round(stemW * 0.5) - 2, capY, stemW + 4, stemH);
        ctx.fillStyle = t < 0.4 ? '#ea580c' : '#475569';
        ctx.fillRect(cx - Math.round(stemW * 0.5), capY, stemW, stemH);
        ctx.fillStyle = t < 0.45 ? '#fde047' : '#94a3b8';
        ctx.fillRect(cx - Math.round(stemW * 0.24), capY, Math.round(stemW * 0.48), stemH);

        // Condensation collar ring halfway up stem
        const ringY = groundY - Math.round(stemH * 0.52);
        ctx.fillStyle = '#e2e8f0';
        ctx.fillRect(cx - Math.round(stemW * 0.95), ringY, Math.round(stemW * 1.9), 6);

        // Iconic stepped 16-bit domed mushroom cap!
        const c1W = capW;
        const c2W = Math.round(capW * 0.82);
        const c3W = Math.round(capW * 0.54);
        const capColOuter = t < 0.3 ? '#dc2626' : '#334155';
        const capColMid = t < 0.38 ? '#f97316' : '#64748b';
        const capColCore = t < 0.48 ? '#fef08a' : '#cbd5e1';

        // Outer charcoal silhouette + stepped dome layers
        ctx.fillStyle = '#090d16';
        ctx.fillRect(cx - Math.round(c1W * 0.5) - 2, capY - Math.round(capH * 0.45) - 2, c1W + 4, Math.round(capH * 0.55) + 4);
        ctx.fillRect(cx - Math.round(c2W * 0.5) - 2, capY - Math.round(capH * 0.82) - 2, c2W + 4, Math.round(capH * 0.48) + 4);
        ctx.fillRect(cx - Math.round(c3W * 0.5) - 2, capY - capH - 2, c3W + 4, Math.round(capH * 0.34) + 4);

        ctx.fillStyle = capColOuter;
        ctx.fillRect(cx - Math.round(c1W * 0.5), capY - Math.round(capH * 0.45), c1W, Math.round(capH * 0.55));
        ctx.fillStyle = capColMid;
        ctx.fillRect(cx - Math.round(c2W * 0.5), capY - Math.round(capH * 0.82), c2W, Math.round(capH * 0.52));
        ctx.fillStyle = capColCore;
        ctx.fillRect(cx - Math.round(c3W * 0.5), capY - capH, c3W, Math.round(capH * 0.42));

        // Eerie glowing green radioactive rim inside early cap
        if (t < 0.55) {
          ctx.fillStyle = '#a3e635';
          ctx.fillRect(cx - Math.round(c2W * 0.36), capY - Math.round(capH * 0.3), Math.round(c2W * 0.72), 6);
        }

        ctx.restore();
      }
    }

    _drawShockwaves(ctx) {
      for (const s of this.shockwaves) {
        const pt = this.worldToScreen(s.x, s.y);
        const sr = Math.max(8, s.radius * this.ppm);
        const alpha = 1 - s.life / s.duration;
        ctx.save();
        ctx.strokeStyle = s.color;
        ctx.globalAlpha = clamp(alpha, 0, 1);
        ctx.lineWidth = Math.max(2, 6 * alpha);
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, sr, Math.PI, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = s.color;
        ctx.globalAlpha = clamp(alpha * 0.18, 0, 0.25);
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, sr, Math.PI, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    _drawParticles(ctx) {
      for (const p of this.particles) {
        const pt = this.worldToScreen(p.x, p.y);
        const alpha = clamp(p.life / p.maxLife, 0, 1);
        const r = Math.max(2, p.size * Math.min(1.6, Math.max(0.32, this.ppm * 0.45)));
        const pxSize = Math.max(4, Math.round((r * 2) / 2) * 2);
        const rx = Math.round((pt.x - pxSize * 0.5) / 2) * 2;
        const ry = Math.round((pt.y - pxSize * 0.5) / 2) * 2;

        ctx.save();
        ctx.globalAlpha = alpha;
        if (p.kind === 'fire') {
          ctx.fillStyle = alpha > 0.62 ? '#fef08a' : alpha > 0.32 ? '#f97316' : '#dc2626';
        } else if (p.kind === 'plasma') {
          ctx.fillStyle = alpha > 0.5 ? '#e9d5ff' : '#9333ea';
        } else if (p.kind === 'debris') {
          ctx.fillStyle = '#44403c';
        } else if (p.kind === 'spark') {
          ctx.fillStyle = '#fde047';
        } else {
          ctx.fillStyle = p.kind === 'exhaust' ? '#e2e8f0' : '#475569';
        }
        // Chunky pixel-art square particle with crisp dark outline for fire/smoke
        ctx.fillRect(rx, ry, pxSize, pxSize);
        if (pxSize >= 8 && (p.kind === 'fire' || p.kind === 'smoke' || p.kind === 'plasma')) {
          ctx.strokeStyle = 'rgba(9, 13, 22, 0.55)';
          ctx.lineWidth = 2;
          ctx.strokeRect(rx, ry, pxSize, pxSize);
        }
        ctx.restore();
      }
    }

    _drawFloaters(ctx) {
      ctx.save();
      ctx.textAlign = 'center';
      for (const f of this.floaters) {
        const t = f.life / f.duration;
        const alpha = t < 0.75 ? 1 : (1 - t) / 0.25;
        const pt = this.worldToScreen(f.x, f.y);
        const sy = Math.round(Math.max(46, Math.min(this.height - 108, pt.y - t * 48)));
        const sx = Math.round(clamp(pt.x, 96, this.width - 96));

        ctx.globalAlpha = clamp(alpha, 0, 1);
        ctx.font = f.big
          ? '700 18px "Press Start 2P", "Silkscreen", monospace'
          : '700 13px "Press Start 2P", "Silkscreen", monospace';
        // Crisp 2px hard pixel drop-shadow instead of blurry glow
        ctx.fillStyle = '#04070d';
        ctx.fillText(f.text, sx + 2, sy + 2);
        ctx.fillStyle = f.color;
        ctx.fillText(f.text, sx, sy);

        if (f.subtext) {
          ctx.font = '700 11px "Silkscreen", monospace';
          ctx.fillStyle = '#04070d';
          ctx.fillText(f.subtext, sx + 2, sy + 20);
          ctx.fillStyle = '#fef08a';
          ctx.fillText(f.subtext, sx, sy + 18);
        }
      }
      ctx.restore();
    }

    _drawMinimap(ctx, w, h, sim, state, stats, previewArc) {
      const compact = w < 520;
      const barH = compact ? 32 : 38;
      const barY = h - barH - (compact ? 6 : 8);
      const barX = compact ? 8 : 12;
      const barW = w - barX * 2;
      if (barW < 140) return;

      const leadX = sim.leadMissile ? sim.leadMissile.x : sim.lastImpactX;
      const maxDist = Math.max(1150, state.bestDistance * 1.18, leadX * 1.15);

      ctx.save();
      // Hard-beveled 16-bit console frame
      ctx.fillStyle = '#0a101d';
      ctx.fillRect(barX, barY, barW, barH);
      ctx.strokeStyle = '#04070d';
      ctx.lineWidth = 3;
      ctx.strokeRect(barX, barY, barW, barH);
      ctx.strokeStyle = '#3b4c6b';
      ctx.lineWidth = 1;
      ctx.strokeRect(barX + 2, barY + 2, barW - 4, barH - 4);

      const innerX = barX + 12;
      const innerW = barW - 24;
      const baseY = barY + barH - 8;

      // Ground baseline
      ctx.fillStyle = '#475569';
      ctx.fillRect(innerX, baseY, innerW, 2);

      // Target ticks along range
      const sampledTargets = sim.rangeTargets.queryRange(0, maxDist);
      const stride = Math.max(1, Math.floor(sampledTargets.length / 45));
      for (let i = 0; i < sampledTargets.length; i += stride) {
        const t = sampledTargets[i];
        if (t.isBoss) continue;
        const mx = Math.round(innerX + clamp(t.x / maxDist, 0, 1) * innerW);
        ctx.fillStyle = t.destroyed ? '#475569' : '#f87171';
        ctx.fillRect(mx - 1, baseY - 5, 2, 5);
      }

      // Boss Fortress crimson beacons on minimap!
      for (const b of sim.rangeTargets.bosses) {
        if (b.x > maxDist) continue;
        const bx = Math.round(innerX + clamp(b.x / maxDist, 0, 1) * innerW);
        ctx.fillStyle = b.destroyed ? '#22c55e' : '#ef4444';
        ctx.fillRect(bx - 3, baseY - 12, 6, 12);
        if (!b.destroyed) {
          ctx.fillStyle = b.shieldActive ? '#38bdf8' : '#fde047';
          ctx.fillRect(bx - 2, baseY - 10, 4, 4);
        }
      }

      // Ballistic Computer predicted impact marker on minimap
      if (stats.hasBallisticComp && previewArc && previewArc.length > 1) {
        const endX = previewArc[previewArc.length - 1].x;
        const ix = Math.round(innerX + clamp(endX / maxDist, 0, 1) * innerW);
        ctx.fillStyle = '#4ade80';
        ctx.fillRect(ix - 1, baseY - 10, 2, 10);
      }

      // Next unclaimed milestone marker
      const nextMs = SSM.MILESTONES.find((m) => !state.claimedMilestones[m.id]);
      if (nextMs && nextMs.distance <= maxDist) {
        const mx = Math.round(innerX + (nextMs.distance / maxDist) * innerW);
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(mx, barY + 6, 2, baseY - (barY + 6));
      }

      // Personal best marker
      if (state.bestDistance > 0) {
        const bx = Math.round(innerX + clamp(state.bestDistance / maxDist, 0, 1) * innerW);
        ctx.fillStyle = '#facc15';
        ctx.fillRect(bx, barY + 6, 2, baseY - (barY + 6));
      }

      // Arc preview or active flight trail
      const arcPts =
        sim.phase === 'flying' && sim.leadMissile && sim.leadMissile.trail.length > 1
          ? sim.leadMissile.trail
          : previewArc || [];
      if (arcPts.length > 1) {
        const maxAlt = Math.max(120, ...arcPts.map((p) => p.y));
        ctx.strokeStyle = sim.phase === 'flying' ? '#fb923c' : 'rgba(251, 191, 36, 0.55)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let i = 0; i < arcPts.length; i++) {
          const px = Math.round(innerX + clamp(arcPts[i].x / maxDist, 0, 1) * innerW);
          const py = Math.round(baseY - clamp(arcPts[i].y / maxAlt, 0, 1) * (barH - 16));
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }

      // Live missile square pixel blip
      if (sim.phase === 'flying' && sim.leadMissile) {
        const mx = Math.round(innerX + clamp(sim.leadMissile.x / maxDist, 0, 1) * innerW);
        ctx.fillStyle = '#04070d';
        ctx.fillRect(mx - 4, barY + 11, 8, 8);
        ctx.fillStyle = '#fde047';
        ctx.fillRect(mx - 3, barY + 12, 6, 6);
      }

      // Scale labels
      ctx.fillStyle = '#94a3b8';
      ctx.font = '700 9px "Silkscreen", monospace';
      ctx.textAlign = 'left';
      ctx.fillText('0M', innerX, barY + 12);
      ctx.textAlign = 'right';
      ctx.fillText(`RANGE · ${SSM.formatDistance(maxDist).toUpperCase()}`, innerX + innerW, barY + 12);

      ctx.restore();
    }
  }

  SSM.GameRenderer = GameRenderer;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = SSM;
  }
})(typeof window !== 'undefined' ? window : globalThis);
