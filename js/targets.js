(function (root) {
  'use strict';

  const SSM = (root.SSM = root.SSM || {});

  function seededRandom(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  class RangeTargets {
    constructor() {
      this.targets = [];
      this.bosses = [];
      this.generatedUpTo = 0;
      this.nextId = 1;
      this.craters = [];
      this._initBosses();
      this.ensureGeneratedTo(5000);
    }

    _initBosses() {
      this.bosses = SSM.BOSS_FORTRESSES.map((b) => ({
        id: b.id,
        x: b.x,
        name: b.name,
        type: 'boss',
        width: b.width,
        height: b.height,
        maxHp: b.maxHp,
        hp: b.maxHp,
        shield: b.shield,
        shieldActive: true,
        bounty: b.bounty,
        armored: true,
        isBoss: true,
        destroyed: false,
        hitFlash: 0,
      }));
    }

    syncBossesFromState(state) {
      const bp = (state && state.bossProgress) || {};
      for (const b of this.bosses) {
        const saved = bp[b.id];
        if (saved) {
          b.hp = Math.max(0, Math.min(b.maxHp, saved.hp));
          b.destroyed = !!saved.defeated || b.hp <= 0;
          b.shieldActive = saved.shieldActive !== false;
        } else {
          b.hp = b.maxHp;
          b.destroyed = false;
          b.shieldActive = true;
        }
        b.hitFlash = 0;
      }
    }

    writeBossesToState(state) {
      if (!state) return;
      state.bossProgress = state.bossProgress || {};
      for (const b of this.bosses) {
        state.bossProgress[b.id] = {
          hp: Math.max(0, Math.round(b.hp)),
          defeated: !!b.destroyed,
          shieldActive: !!b.shieldActive,
        };
      }
    }

    ensureGeneratedTo(maxDist) {
      const limit = Math.max(maxDist + 2000, this.generatedUpTo);
      if (limit <= this.generatedUpTo) return;

      let cursor = this.generatedUpTo === 0 ? 130 : this.generatedUpTo;

      while (cursor < limit) {
        const rand = seededRandom(Math.floor(cursor * 13.37) + 918273);
        const clusterGap = Math.max(75, cursor * 0.14) * (0.8 + rand() * 0.4);
        const clusterCenter = cursor + clusterGap * 0.45;

        const count =
          clusterCenter < 450 ? 1 + (rand() > 0.55 ? 1 : 0) : 2 + Math.floor(rand() * 3);

        const eligible = SSM.TARGET_ARCHETYPES.filter(
          (a) => clusterCenter >= a.minDist && clusterCenter <= a.maxDist
        );
        const pool =
          eligible.length > 0
            ? eligible
            : [SSM.TARGET_ARCHETYPES[SSM.TARGET_ARCHETYPES.length - 1]];

        for (let i = 0; i < count; i++) {
          const arch = pool[Math.floor(rand() * pool.length)];
          const localSpread = Math.max(36, Math.min(clusterCenter * 0.025, 220));
          const offsetX = (i - (count - 1) / 2) * localSpread + (rand() - 0.5) * 18;
          const x = Math.max(95, clusterCenter + offsetX);

          // Avoid overlapping persistent Boss Fortresses
          const overlapsBoss = this.bosses.some(
            (b) => Math.abs(b.x - x) < b.width * 1.15
          );
          if (overlapsBoss) continue;

          const distScale = 1 + Math.pow(x / 600, 0.78);
          const maxHp = Math.round(arch.baseHp * distScale * (0.88 + rand() * 0.24));
          const bounty = Math.round(
            (14 + Math.pow(x, 0.82) * 0.12) * arch.rewardFactor * (0.9 + rand() * 0.2)
          );

          this.targets.push({
            id: this.nextId++,
            x,
            type: arch.type,
            name: arch.name,
            width: arch.width,
            height: arch.height,
            color: arch.color,
            accent: arch.accent,
            volatile: !!arch.volatile,
            armored: !!arch.armored,
            isBoss: false,
            maxHp,
            hp: maxHp,
            bounty,
            destroyed: false,
            hitFlash: 0,
          });
        }

        cursor += clusterGap;
      }

      this.targets.sort((a, b) => a.x - b.x);
      this.generatedUpTo = cursor;
    }

    resetTargetsForLaunch(state) {
      for (const t of this.targets) {
        t.hp = t.maxHp;
        t.destroyed = false;
        t.hitFlash = 0;
      }
      if (state) {
        this.syncBossesFromState(state);
      }
    }

    addCrater(x, radius) {
      this.craters.push({ x, radius: Math.max(12, Math.min(radius, 360)) });
      if (this.craters.length > 45) {
        this.craters.shift();
      }
    }

    queryRange(minX, maxX) {
      const list = this.targets;
      const res = [];
      if (list.length > 0) {
        let lo = 0;
        let hi = list.length - 1;
        while (lo < hi) {
          const mid = (lo + hi) >> 1;
          if (list[mid].x < minX - 120) lo = mid + 1;
          else hi = mid;
        }
        for (let i = lo; i < list.length; i++) {
          const t = list[i];
          if (t.x > maxX + 120) break;
          if (t.x + t.width * 0.5 >= minX && t.x - t.width * 0.5 <= maxX) {
            res.push(t);
          }
        }
      }
      for (const b of this.bosses) {
        if (b.x + b.width * 0.5 >= minX && b.x - b.width * 0.5 <= maxX) {
          res.push(b);
        }
      }
      return res;
    }

    findNearestIntact(x, maxDist) {
      const candidates = this.queryRange(x - maxDist, x + maxDist);
      let best = null;
      let bestD = maxDist;
      for (const t of candidates) {
        if (t.destroyed) continue;
        const d = Math.abs(t.x - x);
        // Slightly prioritize intact Boss Fortresses!
        const effD = t.isBoss ? d * 0.75 : d;
        if (effD < bestD) {
          bestD = effD;
          best = t;
        }
      }
      return best;
    }

    getNextUndefeatedBoss() {
      return this.bosses.find((b) => !b.destroyed) || null;
    }
  }

  SSM.RangeTargets = RangeTargets;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = SSM;
  }
})(typeof window !== 'undefined' ? window : globalThis);
