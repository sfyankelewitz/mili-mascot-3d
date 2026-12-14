import * as THREE from 'three';

const _dummy = new THREE.Object3D();
const _color = new THREE.Color();

const CONFETTI_COLORS = [0xf7be14, 0x38bdf8, 0xef4444, 0xf5efe2, 0x34d399, 0xa855f7];

/**
 * GPU-efficient InstancedMesh 3D celebration confetti cannon (zero per-frame GC).
 */
export class ConfettiBurstSystem {
  constructor(scene, maxCount = 140) {
    this.maxCount = maxCount;
    const geom = new THREE.PlaneGeometry(0.085, 0.045);
    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.35,
      metalness: 0.25,
      side: THREE.DoubleSide,
    });

    this.mesh = new THREE.InstancedMesh(geom, mat, maxCount);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = false;
    this.mesh.receiveShadow = false;

    this.particles = [];
    for (let i = 0; i < maxCount; i++) {
      this.particles.push({
        active: false,
        life: 0,
        maxLife: 1,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        rot: new THREE.Euler(),
        rotVel: new THREE.Vector3(),
        scale: 1,
      });
      _color.setHex(CONFETTI_COLORS[i % CONFETTI_COLORS.length]);
      this.mesh.setColorAt(i, _color);
      _dummy.position.set(0, -10, 0);
      _dummy.scale.setScalar(0);
      _dummy.updateMatrix();
      this.mesh.setMatrixAt(i, _dummy.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    scene.add(this.mesh);
  }

  burst(origin = [0, 2.25, 0.1], count = 110) {
    let spawned = 0;
    for (let i = 0; i < this.maxCount && spawned < count; i++) {
      const p = this.particles[i];
      if (!p.active || p.life > p.maxLife * 0.7) {
        p.active = true;
        p.life = 0;
        p.maxLife = 2.2 + Math.random() * 1.4;
        p.pos.set(
          origin[0] + (Math.random() - 0.5) * 0.5,
          origin[1] + (Math.random() - 0.5) * 0.3,
          origin[2] + (Math.random() - 0.5) * 0.5
        );
        const angle = Math.random() * Math.PI * 2;
        const speed = 1.4 + Math.random() * 2.8;
        p.vel.set(
          Math.cos(angle) * speed,
          2.6 + Math.random() * 3.4,
          Math.sin(angle) * speed
        );
        p.rot.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
        p.rotVel.set(
          (Math.random() - 0.5) * 14,
          (Math.random() - 0.5) * 14,
          (Math.random() - 0.5) * 14
        );
        p.scale = 0.75 + Math.random() * 0.7;
        spawned++;
      }
    }
  }

  update(rawDt) {
    const dt = Math.min(Math.max(rawDt, 0), 0.05);
    let anyDirty = false;

    for (let i = 0; i < this.maxCount; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      anyDirty = true;
      p.life += dt;

      if (p.life >= p.maxLife) {
        p.active = false;
        _dummy.position.set(0, -10, 0);
        _dummy.scale.setScalar(0);
        _dummy.updateMatrix();
        this.mesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }

      // Gravity + airy flutter drag
      p.vel.y -= 5.8 * dt;
      p.vel.x *= Math.exp(-dt * 1.35);
      p.vel.z *= Math.exp(-dt * 1.35);
      p.pos.addScaledVector(p.vel, dt);

      if (p.pos.y < 0.025) {
        p.pos.y = 0.025;
        p.vel.y = Math.abs(p.vel.y) * 0.22;
        p.vel.x *= 0.7;
        p.vel.z *= 0.7;
      }

      p.rot.x += p.rotVel.x * dt;
      p.rot.y += p.rotVel.y * dt;
      p.rot.z += p.rotVel.z * dt;

      const fade = p.life > p.maxLife * 0.72 ? 1 - (p.life - p.maxLife * 0.72) / (p.maxLife * 0.28) : 1;
      _dummy.position.copy(p.pos);
      _dummy.rotation.copy(p.rot);
      _dummy.scale.setScalar(p.scale * Math.max(0, fade));
      _dummy.updateMatrix();
      this.mesh.setMatrixAt(i, _dummy.matrix);
    }

    if (anyDirty) {
      this.mesh.instanceMatrix.needsUpdate = true;
    }
  }
}

/**
 * Lightweight InstancedMesh ground dust puffs for realistic footsteps, jump landings & slides.
 */
export class DustPuffSystem {
  constructor(scene, maxCount = 32) {
    this.maxCount = maxCount;
    const geom = new THREE.SphereGeometry(0.095, 10, 8);
    const mat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.92,
      metalness: 0.0,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    });

    this.mesh = new THREE.InstancedMesh(geom, mat, maxCount);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = false;
    this.mesh.receiveShadow = false;

    this.puffs = [];
    for (let i = 0; i < maxCount; i++) {
      this.puffs.push({
        active: false,
        life: 0,
        maxLife: 0.45,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        baseScale: 0.6,
      });
      _dummy.position.set(0, -10, 0);
      _dummy.scale.setScalar(0);
      _dummy.updateMatrix();
      this.mesh.setMatrixAt(i, _dummy.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    scene.add(this.mesh);
  }

  emit(origin = [0, 0.05, 0], count = 6, spread = 1.0) {
    let spawned = 0;
    for (let i = 0; i < this.maxCount && spawned < count; i++) {
      const p = this.puffs[i];
      if (!p.active || p.life > p.maxLife * 0.75) {
        p.active = true;
        p.life = 0;
        p.maxLife = 0.36 + Math.random() * 0.22;
        p.pos.set(
          origin[0] + (Math.random() - 0.5) * 0.24 * spread,
          origin[1] + 0.03,
          origin[2] + (Math.random() - 0.5) * 0.24 * spread
        );
        const ang = Math.random() * Math.PI * 2;
        const spd = (0.45 + Math.random() * 0.85) * spread;
        p.vel.set(Math.cos(ang) * spd, 0.35 + Math.random() * 0.55, Math.sin(ang) * spd);
        p.baseScale = (0.55 + Math.random() * 0.55) * (0.75 + spread * 0.25);
        spawned++;
      }
    }
  }

  update(rawDt) {
    const dt = Math.min(Math.max(rawDt, 0), 0.05);
    let dirty = false;
    for (let i = 0; i < this.maxCount; i++) {
      const p = this.puffs[i];
      if (!p.active) continue;
      dirty = true;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        _dummy.position.set(0, -10, 0);
        _dummy.scale.setScalar(0);
        _dummy.updateMatrix();
        this.mesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      const u = p.life / p.maxLife;
      p.vel.multiplyScalar(Math.exp(-dt * 4.5));
      p.pos.addScaledVector(p.vel, dt);
      const scale = p.baseScale * (0.65 + u * 0.95) * (1 - u * u);
      _dummy.position.copy(p.pos);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.set(scale * 1.2, scale * 0.72, scale * 1.2);
      _dummy.updateMatrix();
      this.mesh.setMatrixAt(i, _dummy.matrix);
    }
    if (dirty) {
      this.mesh.instanceMatrix.needsUpdate = true;
    }
  }
}

/**
 * Procedural Web Audio sound effects synthesizer for Milim Games actions & celebrations.
 */
export class MiliSoundFX {
  constructor() {
    this.ctx = null;
    this.enabled = true;
  }

  _ensureCtx() {
    if (!this.enabled) return null;
    if (!this.ctx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return null;
      this.ctx = new Ctx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  play(id) {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    if (id === 'jump') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(190, now);
      osc.frequency.exponentialRampToValueAtTime(540, now + 0.22);
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.30);
    } else if (id === 'flip') {
      // Filtered noise whoosh + soft landing thump
      const buf = ctx.createBuffer(1, ctx.sampleRate * 0.45, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * Math.sin((i / data.length) * Math.PI);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(360, now);
      filter.frequency.exponentialRampToValueAtTime(1350, now + 0.22);
      filter.frequency.exponentialRampToValueAtTime(420, now + 0.42);
      filter.Q.value = 1.6;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.24, now);
      g.gain.exponentialRampToValueAtTime(0.01, now + 0.44);
      src.connect(filter).connect(g).connect(ctx.destination);
      src.start(now);
    } else if (id === 'homerun') {
      // Crisp bat crack + victory major chord shimmer
      const crack = ctx.createOscillator();
      const cg = ctx.createGain();
      crack.type = 'triangle';
      crack.frequency.setValueAtTime(240, now);
      crack.frequency.exponentialRampToValueAtTime(75, now + 0.08);
      cg.gain.setValueAtTime(0.32, now);
      cg.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      crack.connect(cg).connect(ctx.destination);
      crack.start(now);
      crack.stop(now + 0.12);

      [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'triangle';
        const t0 = now + 0.12 + idx * 0.055;
        osc.frequency.setValueAtTime(freq, t0);
        g.gain.setValueAtTime(0.11, t0);
        g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.42);
        osc.connect(g).connect(ctx.destination);
        osc.start(t0);
        osc.stop(t0 + 0.44);
      });
    } else if (id === 'fanfare') {
      const notes = [
        [523.25, 0, 0.11],
        [659.25, 0.11, 0.11],
        [783.99, 0.22, 0.13],
        [1046.5, 0.36, 0.38],
      ];
      notes.forEach(([f, off, dur]) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, now + off);
        g.gain.setValueAtTime(0.15, now + off);
        g.gain.exponentialRampToValueAtTime(0.001, now + off + dur);
        osc.connect(g).connect(ctx.destination);
        osc.start(now + off);
        osc.stop(now + off + dur + 0.02);
      });
    } else if (id === 'correct') {
      [660, 880].forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        const t0 = now + idx * 0.09;
        osc.frequency.setValueAtTime(f, t0);
        g.gain.setValueAtTime(0.16, t0);
        g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.24);
        osc.connect(g).connect(ctx.destination);
        osc.start(t0);
        osc.stop(t0 + 0.26);
      });
    } else if (id === 'oops') {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(340, now);
      osc.frequency.exponentialRampToValueAtTime(145, now + 0.36);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 900;
      g.gain.setValueAtTime(0.12, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
      osc.connect(lp).connect(g).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.4);
    } else if (id === 'poke') {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(320, now);
      osc.frequency.exponentialRampToValueAtTime(520, now + 0.09);
      g.gain.setValueAtTime(0.16, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      osc.connect(g).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.14);
    }
  }
}
