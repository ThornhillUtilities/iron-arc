(function (root) {
  'use strict';

  const SSM = (root.SSM = root.SSM || {});

  function randRange(min, max) {
    return min + Math.random() * (max - min);
  }

  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.pinkBuffer = null;
      this.whiteBuffer = null;
      this.muted = false;
      this.upgradeCombo = 0;
      this.lastUpgradeAt = 0;
    }

    setMuted(muted) {
      this.muted = !!muted;
    }

    _ensureContext() {
      if (this.muted) return null;
      if (typeof window === 'undefined') return null;
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      if (!this.ctx) {
        this.ctx = new AudioCtx();
        this._buildNoiseBuffers();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    _buildNoiseBuffers() {
      const ctx = this.ctx;
      const sampleRate = ctx.sampleRate;
      const length = sampleRate * 2;

      // Warm pink/brown noise buffer for deep explosions & rocket roars
      const pink = ctx.createBuffer(1, length, sampleRate);
      const pData = pink.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < length; i++) {
        const w = Math.random() * 2 - 1;
        pData[i] = ((lastOut + 0.14 * w) / 1.14) * 2.4;
        lastOut = (lastOut + 0.14 * w) / 1.14;
      }
      this.pinkBuffer = pink;

      // Crisp white noise buffer for fire sizzle, EMP static & debris crackle
      const white = ctx.createBuffer(1, length, sampleRate);
      const wData = white.getChannelData(0);
      for (let i = 0; i < length; i++) {
        wData[i] = Math.random() * 2 - 1;
      }
      this.whiteBuffer = white;
    }

    _noiseNode(useWhite = false) {
      const src = this.ctx.createBufferSource();
      src.buffer = useWhite ? this.whiteBuffer : this.pinkBuffer;
      // Random start offset so repeated shots never replay the same noise sample
      src.loop = true;
      return src;
    }

    /**
     * Ammo-specific & subtly randomized rocket launch sound effects.
     */
    playLaunch(tier = 0, ammoId = 'he') {
      const ctx = this._ensureContext();
      if (!ctx || !this.pinkBuffer) return;
      const now = ctx.currentTime;
      const pitchVar = randRange(0.9, 1.12);
      const offset = Math.random() * 1.1;

      if (ammoId === 'nuke') {
        // Massive heavy ICBM atomic silo rumble + roaring nuclear thruster ignition!
        const klaxon = ctx.createOscillator();
        const kGain = ctx.createGain();
        klaxon.type = 'sawtooth';
        klaxon.frequency.setValueAtTime(140 * pitchVar, now);
        klaxon.frequency.exponentialRampToValueAtTime(34, now + 0.65);
        kGain.gain.setValueAtTime(0.28, now);
        kGain.gain.exponentialRampToValueAtTime(0.001, now + 0.7);
        klaxon.connect(kGain).connect(ctx.destination);
        klaxon.start(now);
        klaxon.stop(now + 0.72);

        const roar = this._noiseNode(false);
        const lpf = ctx.createBiquadFilter();
        lpf.type = 'lowpass';
        lpf.frequency.setValueAtTime(1400 * pitchVar, now);
        lpf.frequency.exponentialRampToValueAtTime(240, now + 1.15);
        const rGain = ctx.createGain();
        rGain.gain.setValueAtTime(0.01, now);
        rGain.gain.linearRampToValueAtTime(0.3, now + 0.06);
        rGain.gain.exponentialRampToValueAtTime(0.001, now + 1.2);
        roar.connect(lpf).connect(rGain).connect(ctx.destination);
        roar.start(now, offset, 1.25);
        return;
      }

      if (ammoId === 'emp') {
        // Electromagnetic railgun charge-up + plasma ion crackle!
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(170 * pitchVar, now);
        osc.frequency.exponentialRampToValueAtTime((780 + tier * 70) * pitchVar, now + 0.22);
        osc.frequency.exponentialRampToValueAtTime(240 * pitchVar, now + 0.42);
        gain.gain.setValueAtTime(0.01, now);
        gain.gain.linearRampToValueAtTime(0.14, now + 0.04);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.44);

        const filt = ctx.createBiquadFilter();
        filt.type = 'bandpass';
        filt.frequency.setValueAtTime(1200 * pitchVar, now);
        filt.Q.value = 2.2;
        osc.connect(filt).connect(gain).connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.46);

        // Crisp electric snap
        const noise = this._noiseNode(true);
        const hpf = ctx.createBiquadFilter();
        hpf.type = 'highpass';
        hpf.frequency.setValueAtTime(2400 * pitchVar, now);
        const nGain = ctx.createGain();
        nGain.gain.setValueAtTime(0.14, now);
        nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
        noise.connect(hpf).connect(nGain).connect(ctx.destination);
        noise.start(now, offset, 0.38);
        return;
      }

      if (ammoId === 'bunkerBuster') {
        // Heavy armored hydraulic rail CLANG + deep sub-sonic bunker-buster thrust!
        const clang = ctx.createOscillator();
        const cGain = ctx.createGain();
        clang.type = 'square';
        clang.frequency.setValueAtTime(290 * pitchVar, now);
        clang.frequency.exponentialRampToValueAtTime(75, now + 0.11);
        cGain.gain.setValueAtTime(0.14, now);
        cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
        clang.connect(cGain).connect(ctx.destination);
        clang.start(now);
        clang.stop(now + 0.14);

        const sub = ctx.createOscillator();
        const sGain = ctx.createGain();
        sub.type = 'triangle';
        sub.frequency.setValueAtTime(86 * pitchVar, now + 0.02);
        sub.frequency.exponentialRampToValueAtTime(26, now + 0.48);
        sGain.gain.setValueAtTime(0.28, now + 0.02);
        sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
        sub.connect(sGain).connect(ctx.destination);
        sub.start(now + 0.02);
        sub.stop(now + 0.52);

        const noise = this._noiseNode(false);
        const lpf = ctx.createBiquadFilter();
        lpf.type = 'lowpass';
        lpf.frequency.setValueAtTime(720 * pitchVar, now);
        lpf.frequency.linearRampToValueAtTime(320, now + 0.72);
        const nGain = ctx.createGain();
        nGain.gain.setValueAtTime(0.01, now);
        nGain.gain.linearRampToValueAtTime(0.24, now + 0.05);
        nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.76);
        noise.connect(lpf).connect(nGain).connect(ctx.destination);
        noise.start(now, offset, 0.8);
        return;
      }

      if (ammoId === 'incendiary') {
        // Pressurized napalm valve hiss + roaring fiery flamethrower ignition!
        const noise = this._noiseNode(false);
        const bpf = ctx.createBiquadFilter();
        bpf.type = 'bandpass';
        bpf.frequency.setValueAtTime(310 * pitchVar, now);
        bpf.frequency.exponentialRampToValueAtTime(1650 * pitchVar, now + 0.25);
        bpf.frequency.exponentialRampToValueAtTime(480, now + 0.82);
        bpf.Q.value = 0.65;
        const nGain = ctx.createGain();
        nGain.gain.setValueAtTime(0.01, now);
        nGain.gain.linearRampToValueAtTime(0.24, now + 0.08);
        nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.85);
        noise.connect(bpf).connect(nGain).connect(ctx.destination);
        noise.start(now, offset, 0.88);

        // Sizzling top layer
        const sizzle = this._noiseNode(true);
        const hpf = ctx.createBiquadFilter();
        hpf.type = 'bandpass';
        hpf.frequency.setValueAtTime(2800 * pitchVar, now);
        const zGain = ctx.createGain();
        zGain.gain.setValueAtTime(0.07, now);
        zGain.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
        sizzle.connect(hpf).connect(zGain).connect(ctx.destination);
        sizzle.start(now, offset * 0.5, 0.58);
        return;
      }

      // Standard HE: Organic varied solid-rocket ignition thump + sweeping exhaust roar
      const variant = Math.floor(Math.random() * 3);
      const osc = ctx.createOscillator();
      const oscGain = ctx.createGain();
      osc.type = variant === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime((105 + tier * 12 + variant * 14) * pitchVar, now);
      osc.frequency.exponentialRampToValueAtTime(28 + variant * 4, now + 0.36);
      oscGain.gain.setValueAtTime(0.24, now);
      oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
      osc.connect(oscGain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.42);

      const noise = this._noiseNode(false);
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime((390 + tier * 85 + variant * 70) * pitchVar, now);
      filter.frequency.exponentialRampToValueAtTime((1350 + variant * 180) * pitchVar, now + 0.52);
      filter.Q.value = randRange(0.65, 1.1);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.01, now);
      gain.gain.linearRampToValueAtTime(0.2, now + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.7);
      noise.connect(filter).connect(gain).connect(ctx.destination);
      noise.start(now, offset, 0.74);
    }

    playStageSeparate() {
      const ctx = this._ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const p = randRange(0.92, 1.1);

      // Pneumatic decouple clack + crisp upper-stage ignition pop
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(540 * p, now);
      osc.frequency.exponentialRampToValueAtTime(130 * p, now + 0.14);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.18);

      const pop = ctx.createOscillator();
      const pGain = ctx.createGain();
      pop.type = 'sine';
      pop.frequency.setValueAtTime(180 * p, now + 0.12);
      pop.frequency.exponentialRampToValueAtTime(55, now + 0.28);
      pGain.gain.setValueAtTime(0.12, now + 0.12);
      pGain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
      pop.connect(pGain).connect(ctx.destination);
      pop.start(now + 0.12);
      pop.stop(now + 0.32);
    }

    playClusterDeploy() {
      const ctx = this._ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const base = randRange(580, 720);
      for (let i = 0; i < 4; i++) {
        const t = now + i * 0.038;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(base - i * 85, t);
        osc.frequency.exponentialRampToValueAtTime(150, t + 0.065);
        gain.gain.setValueAtTime(0.065, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.075);
        osc.connect(gain).connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.085);
      }
    }

    /**
     * Ammo-specific & organically varied impact explosions.
     */
    playExplosion(warheadTier = 0, isSubmunition = false, ammoId = 'he') {
      const ctx = this._ensureContext();
      if (!ctx || !this.pinkBuffer) return;
      const now = ctx.currentTime;
      const p = randRange(0.86, 1.15);
      const offset = Math.random() * 1.2;
      const dur = isSubmunition ? 0.42 : 0.78 + warheadTier * 0.2;
      const vol = isSubmunition ? 0.12 : Math.min(0.32, 0.2 + warheadTier * 0.03);

      if (ammoId === 'nuke' && !isSubmunition) {
        // Iconic nuclear detonation: blinding snap -> massive rolling sub-bass shockwave -> Geiger counter ticks!
        const nukeDur = 2.4;

        // Initial blinding air-flash crack
        const flash = this._noiseNode(true);
        const hpf = ctx.createBiquadFilter();
        hpf.type = 'highpass';
        hpf.frequency.setValueAtTime(1600, now);
        const fGain = ctx.createGain();
        fGain.gain.setValueAtTime(0.26, now);
        fGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
        flash.connect(hpf).connect(fGain).connect(ctx.destination);
        flash.start(now, offset, 0.16);

        // Massive earth-shaking sub-bass drop
        const boomAt = now + 0.04;
        const sub = ctx.createOscillator();
        const sGain = ctx.createGain();
        sub.type = 'sine';
        sub.frequency.setValueAtTime(78 * p, boomAt);
        sub.frequency.exponentialRampToValueAtTime(16, boomAt + nukeDur * 0.85);
        sGain.gain.setValueAtTime(0.36, boomAt);
        sGain.gain.exponentialRampToValueAtTime(0.001, boomAt + nukeDur);
        sub.connect(sGain).connect(ctx.destination);
        sub.start(boomAt);
        sub.stop(boomAt + nukeDur + 0.04);

        // Long echoing thunderous thermal wave rumble
        const thunder = this._noiseNode(false);
        const lpf = ctx.createBiquadFilter();
        lpf.type = 'lowpass';
        lpf.frequency.setValueAtTime(1900, boomAt);
        lpf.frequency.exponentialRampToValueAtTime(75, boomAt + nukeDur);
        const tGain = ctx.createGain();
        tGain.gain.setValueAtTime(0.34, boomAt);
        tGain.gain.exponentialRampToValueAtTime(0.001, boomAt + nukeDur);
        thunder.connect(lpf).connect(tGain).connect(ctx.destination);
        thunder.start(boomAt, offset, nukeDur + 0.05);

        // Subtle Geiger counter clicks trailing off!
        for (let i = 0; i < 8; i++) {
          const gt = boomAt + 0.55 + i * randRange(0.12, 0.24);
          const click = ctx.createOscillator();
          const cGain = ctx.createGain();
          click.type = 'square';
          click.frequency.setValueAtTime(randRange(2600, 3800), gt);
          cGain.gain.setValueAtTime(0.04, gt);
          cGain.gain.exponentialRampToValueAtTime(0.001, gt + 0.015);
          click.connect(cGain).connect(ctx.destination);
          click.start(gt);
          click.stop(gt + 0.02);
        }
        return;
      }

      if (ammoId === 'emp') {
        // Iconic EMP bass-drop pulse + high-voltage electric static arcs!
        const pulse = ctx.createOscillator();
        const pGain = ctx.createGain();
        pulse.type = 'sine';
        pulse.frequency.setValueAtTime(220 * p, now);
        pulse.frequency.exponentialRampToValueAtTime(28, now + dur * 0.85);
        pGain.gain.setValueAtTime(vol * 1.15, now);
        pGain.gain.exponentialRampToValueAtTime(0.001, now + dur);
        pulse.connect(pGain).connect(ctx.destination);
        pulse.start(now);
        pulse.stop(now + dur + 0.02);

        // Harmonic sci-fi buzz sweep
        const buzz = ctx.createOscillator();
        const bGain = ctx.createGain();
        buzz.type = 'sawtooth';
        buzz.frequency.setValueAtTime(480 * p, now);
        buzz.frequency.exponentialRampToValueAtTime(62, now + dur * 0.65);
        const filt = ctx.createBiquadFilter();
        filt.type = 'bandpass';
        filt.frequency.setValueAtTime(1800 * p, now);
        filt.frequency.exponentialRampToValueAtTime(220, now + dur * 0.65);
        filt.Q.value = 3.0;
        bGain.gain.setValueAtTime(vol * 0.55, now);
        bGain.gain.exponentialRampToValueAtTime(0.001, now + dur * 0.7);
        buzz.connect(filt).connect(bGain).connect(ctx.destination);
        buzz.start(now);
        buzz.stop(now + dur * 0.72);

        // Crackling electric static burst
        const zap = this._noiseNode(true);
        const hpf = ctx.createBiquadFilter();
        hpf.type = 'highpass';
        hpf.frequency.setValueAtTime(3200, now);
        const zGain = ctx.createGain();
        zGain.gain.setValueAtTime(vol * 0.45, now);
        zGain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
        zap.connect(hpf).connect(zGain).connect(ctx.destination);
        zap.start(now, offset, 0.3);
        return;
      }

      if (ammoId === 'bunkerBuster') {
        // Sharp metallic armor-piercing CRACK + delayed deep underground seismic detonation!
        const crack = ctx.createOscillator();
        const cGain = ctx.createGain();
        crack.type = 'triangle';
        crack.frequency.setValueAtTime(920 * p, now);
        crack.frequency.exponentialRampToValueAtTime(140, now + 0.09);
        cGain.gain.setValueAtTime(vol * 0.75, now);
        cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
        crack.connect(cGain).connect(ctx.destination);
        crack.start(now);
        crack.stop(now + 0.12);

        // Delayed subterranean boom (80ms after impact penetration!)
        const boomAt = now + 0.075;
        const sub = ctx.createOscillator();
        const sGain = ctx.createGain();
        sub.type = 'sine';
        sub.frequency.setValueAtTime(72 * p, boomAt);
        sub.frequency.exponentialRampToValueAtTime(18, boomAt + dur * 0.9);
        sGain.gain.setValueAtTime(vol * 1.25, boomAt);
        sGain.gain.exponentialRampToValueAtTime(0.001, boomAt + dur);
        sub.connect(sGain).connect(ctx.destination);
        sub.start(boomAt);
        sub.stop(boomAt + dur + 0.03);

        const rumble = this._noiseNode(false);
        const lpf = ctx.createBiquadFilter();
        lpf.type = 'lowpass';
        lpf.frequency.setValueAtTime(520 * p, boomAt);
        lpf.frequency.exponentialRampToValueAtTime(80, boomAt + dur);
        const rGain = ctx.createGain();
        rGain.gain.setValueAtTime(vol * 1.05, boomAt);
        rGain.gain.exponentialRampToValueAtTime(0.001, boomAt + dur);
        rumble.connect(lpf).connect(rGain).connect(ctx.destination);
        rumble.start(boomAt, offset, dur + 0.04);
        return;
      }

      if (ammoId === 'incendiary') {
        // Expanding chemical napalm FWOOOSH + long sizzling fire crackle tail!
        const sub = ctx.createOscillator();
        const sGain = ctx.createGain();
        sub.type = 'sine';
        sub.frequency.setValueAtTime(95 * p, now);
        sub.frequency.exponentialRampToValueAtTime(30, now + dur * 0.65);
        sGain.gain.setValueAtTime(vol * 0.85, now);
        sGain.gain.exponentialRampToValueAtTime(0.001, now + dur * 0.7);
        sub.connect(sGain).connect(ctx.destination);
        sub.start(now);
        sub.stop(now + dur * 0.72);

        const whoosh = this._noiseNode(false);
        const bpf = ctx.createBiquadFilter();
        bpf.type = 'bandpass';
        bpf.frequency.setValueAtTime(420 * p, now);
        bpf.frequency.exponentialRampToValueAtTime(1400 * p, now + 0.16);
        bpf.frequency.exponentialRampToValueAtTime(260, now + dur * 1.1);
        bpf.Q.value = 0.7;
        const wGain = ctx.createGain();
        wGain.gain.setValueAtTime(vol * 0.95, now);
        wGain.gain.exponentialRampToValueAtTime(0.001, now + dur * 1.15);
        whoosh.connect(bpf).connect(wGain).connect(ctx.destination);
        whoosh.start(now, offset, dur * 1.2);

        // Fire sizzle crackle tail
        const sizzle = this._noiseNode(true);
        const hpf = ctx.createBiquadFilter();
        hpf.type = 'bandpass';
        hpf.frequency.setValueAtTime(3400 * p, now);
        const zGain = ctx.createGain();
        zGain.gain.setValueAtTime(0.001, now);
        zGain.gain.linearRampToValueAtTime(vol * 0.38, now + 0.14);
        zGain.gain.exponentialRampToValueAtTime(0.001, now + dur * 1.25);
        sizzle.connect(hpf).connect(zGain).connect(ctx.destination);
        sizzle.start(now, offset * 0.4, dur * 1.3);
        return;
      }

      // Standard HE: 3 distinct randomized boom profiles + crisp debris scatter
      const variant = Math.floor(Math.random() * 3);
      const osc = ctx.createOscillator();
      const oscGain = ctx.createGain();
      osc.type = variant === 2 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime((isSubmunition ? 115 : 84 + variant * 12 - warheadTier * 4) * p, now);
      osc.frequency.exponentialRampToValueAtTime(20 + variant * 3, now + dur * 0.85);
      oscGain.gain.setValueAtTime(vol * 1.1, now);
      oscGain.gain.exponentialRampToValueAtTime(0.001, now + dur);
      osc.connect(oscGain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + dur + 0.02);

      const noise = this._noiseNode(false);
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime((isSubmunition ? 1200 : 1550 + variant * 280 + warheadTier * 200) * p, now);
      filter.frequency.exponentialRampToValueAtTime(95 + variant * 20, now + dur);

      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(vol, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + dur);
      noise.connect(filter).connect(nGain).connect(ctx.destination);
      noise.start(now, offset, dur + 0.02);

      // Subtle high-end debris crackle on main impacts
      if (!isSubmunition) {
        const crackle = this._noiseNode(true);
        const bpf = ctx.createBiquadFilter();
        bpf.type = 'bandpass';
        bpf.frequency.setValueAtTime(randRange(1800, 3200), now);
        const cGain = ctx.createGain();
        cGain.gain.setValueAtTime(vol * 0.3, now + 0.03);
        cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
        crackle.connect(bpf).connect(cGain).connect(ctx.destination);
        crackle.start(now + 0.03, offset * 0.3, 0.26);
      }
    }

    playTargetDestroy() {
      const ctx = this._ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const p = randRange(0.88, 1.18);
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(340 * p, now);
      osc.frequency.exponentialRampToValueAtTime(90 * p, now + 0.12);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.14);
    }

    playShieldBreak() {
      const ctx = this._ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      // Crystalline energy-shield shatter + power-down sweep
      const freqs = [1480, 1120, 740, 320];
      freqs.forEach((f, idx) => {
        const t = now + idx * 0.04;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(f, t);
        osc.frequency.exponentialRampToValueAtTime(f * 0.45, t + 0.16);
        gain.gain.setValueAtTime(0.09, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
        osc.connect(gain).connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.2);
      });
    }

    playBossDestroyed() {
      const ctx = this._ensureContext();
      if (!ctx) return;
      // Cascading secondary chain booms + heroic 16-bit boss victory fanfare!
      this.playExplosion(4, false, 'he');
      setTimeout(() => this.playExplosion(3, false, 'incendiary'), 180);
      setTimeout(() => this.playMilestone(), 360);
    }

    playNukeArm(armed) {
      const ctx = this._ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const seq = armed ? [440, 587.33, 880] : [392, 261.63];
      seq.forEach((f, idx) => {
        const t = now + idx * 0.085;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(f, t);
        const lpf = ctx.createBiquadFilter();
        lpf.type = 'lowpass';
        lpf.frequency.setValueAtTime(1800, t);
        gain.gain.setValueAtTime(0.09, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
        osc.connect(lpf).connect(gain).connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.16);
      });
    }

    playAmmoSwitch(ammoId = 'he') {
      const ctx = this._ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      if (ammoId === 'emp') {
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(320, now);
        osc.frequency.exponentialRampToValueAtTime(980, now + 0.12);
      } else if (ammoId === 'bunkerBuster') {
        osc.type = 'square';
        osc.frequency.setValueAtTime(190, now);
        osc.frequency.exponentialRampToValueAtTime(110, now + 0.11);
      } else if (ammoId === 'incendiary') {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(420, now);
        osc.frequency.exponentialRampToValueAtTime(640, now + 0.1);
      } else {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(520, now);
        osc.frequency.exponentialRampToValueAtTime(440, now + 0.08);
      }
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.14);
    }

    playTargetLock(locked) {
      const ctx = this._ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const notes = locked ? [660, 990] : [440, 290];
      notes.forEach((f, i) => {
        const t = now + i * 0.065;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(f, t);
        gain.gain.setValueAtTime(0.075, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
        osc.connect(gain).connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.1);
      });
    }

    playUpgrade() {
      const ctx = this._ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      // Combo pitch progression when rapidly purchasing upgrades!
      if (now - this.lastUpgradeAt < 1.8) {
        this.upgradeCombo = Math.min(8, this.upgradeCombo + 1);
      } else {
        this.upgradeCombo = 0;
      }
      this.lastUpgradeAt = now;

      const mult = Math.pow(1.06, this.upgradeCombo);
      const freqs = [493.88 * mult, 739.99 * mult];
      freqs.forEach((f, idx) => {
        const t = now + idx * 0.05;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, t);
        gain.gain.setValueAtTime(0.11, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
        osc.connect(gain).connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.14);
      });
    }

    playMilestone() {
      const ctx = this._ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((f, idx) => {
        const t = now + idx * 0.07;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, t);
        gain.gain.setValueAtTime(0.12, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
        osc.connect(gain).connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.26);
      });
    }
  }

  SSM.SoundEngine = SoundEngine;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = SSM;
  }
})(typeof window !== 'undefined' ? window : globalThis);
