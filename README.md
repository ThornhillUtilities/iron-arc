# IRON ARC

A 16-bit pixel-art surface-to-surface missile launch incremental game. Fire missiles across the desert proving grounds, earn money based on range and destruction, demolish armored Boss Fortresses, and invest in Missile, Launcher, Warhead, and Next-Gen R&D upgrades.

## Play Locally

Zero build step or dependencies required — open `index.html` directly in a browser or serve locally:

```bash
python3 -m http.server 8000
```

Then visit `http://localhost:8000`.

## Features

- **Ballistic Flight & Payouts**: 2D ballistic physics with gravity, altitude-dependent drag, multi-stage booster separation, wind/weather systems, and range-amplified damage payouts.
- **3 Upgrade Categories**:
  - **Missile**: Propellant Tank, Rocket Thruster, Aero Nosecone, Booster Stages, Guidance Fins.
  - **Launcher**: Hydraulic Rail, EM Sabot Assist, Auto-Loader Crew (unlocks Auto-Fire), Range Telemetry, Multi-Salvo Rack.
  - **Warhead**: HE Warhead, Fragmentation Shell, Thermobaric Core, Cluster Submunitions, Fusion Core, Nuke Enrichment.
- **Tactical Warhead Modes & Nuke**: Switch between Standard HE, Bunker Buster, Incendiary Napalm, EMP Shockwave, and a cooldown-gated Tactical Nuke with custom 16-bit sprites, mushroom clouds, and Web Audio SFX.
- **Boss Fortresses & Target Lock**: Persistent armored Boss Citadels along the range with energy shields, plus a Power/Throttle slider and automatic Boss Fire-Control Target Lock.
- **Tactical Contracts & Next-Gen R&D**: Rotating strike missions, escalating R&D prestige generations, and an 8-node Patent Tech Tree.

## Run Tests

```bash
node tests/simulation.test.js
```
