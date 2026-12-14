import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { MiliRig } from './MiliCharacter.js';
import { ANIMATION_STATES, MiliAnimator, resolveStateId } from './MiliAnimator.js';
import { bakeMiliAnimationClips } from './bakeClips.js';
import { MiliVoiceEngine } from './MiliVoice.js';
import { ConfettiBurstSystem, MiliSoundFX } from './MiliEffects.js';
import { MiliDirector } from './MiliDirector.js';

/**
 * Drop-in <mili-mascot> Web Component for milimgames.com and 3D Web games.
 *
 * Example:
 *   <mili-mascot state="idle" headwear="crown" eyewear="shades" neckwear="cape" prop="trophy" transparent track-cursor></mili-mascot>
 *   <script type="module" src="/MiliWebComponent.js"></script>
 */
export class MiliMascotElement extends HTMLElement {
  static get observedAttributes() {
    return [
      'state',
      'transparent',
      'track-cursor',
      'bat',
      'headwear',
      'eyewear',
      'eyewear-pose',
      'neckwear',
      'prop',
      'color-preset',
      'tzitzis',
      'expression',
    ];
  }

  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this._raf = null;
    this._clock = new THREE.Clock();
  }

  connectedCallback() {
    const style = document.createElement('style');
    style.textContent = `
      :host {
        display: block;
        width: 100%;
        height: 100%;
        min-height: 260px;
        position: relative;
        user-select: none;
      }
      canvas {
        width: 100%;
        height: 100%;
        display: block;
        outline: none;
        cursor: pointer;
      }
    `;
    this.shadowRoot.appendChild(style);

    this.canvas = document.createElement('canvas');
    this.shadowRoot.appendChild(this.canvas);

    this._initScene();
    this._bindEvents();
    this._applyAttributes();
    this._animate();
  }

  disconnectedCallback() {
    if (this._raf) cancelAnimationFrame(this._raf);
    window.removeEventListener('pointermove', this._onPointerMove);
    this._resizeObserver?.disconnect();
    this._voice?.stopAll();
    this.renderer?.dispose();
  }

  attributeChangedCallback() {
    if (this.animator) this._applyAttributes();
  }

  _initScene() {
    const transparent = this.hasAttribute('transparent');
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      alpha: transparent,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(35, 1, 0.1, 40);
    this.camera.position.set(0, 1.72, 5.65);
    this.camera.lookAt(0, 1.38, 0);

    // Three-point stadium lighting
    const hemi = new THREE.HemisphereLight(0xdfeaff, 0x16223b, 0.75);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfff6e8, 1.65);
    key.position.set(2.8, 4.6, 4.2);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    this.scene.add(key);

    const rim = new THREE.DirectionalLight(0x38bdf8, 1.15);
    rim.position.set(-3.2, 2.8, -3.0);
    this.scene.add(rim);

    // Soft contact shadow disc
    const shadowPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(6, 6),
      new THREE.ShadowMaterial({ opacity: 0.34 })
    );
    shadowPlane.rotation.x = -Math.PI * 0.5;
    shadowPlane.receiveShadow = true;
    this.scene.add(shadowPlane);

    this.rig = new MiliRig();
    this.scene.add(this.rig.root);
    this.animator = new MiliAnimator(this.rig);
    this.confetti = new ConfettiBurstSystem(this.scene, 120);
    this.soundFX = new MiliSoundFX();
    this.director = new MiliDirector({
      rig: this.rig,
      animator: this.animator,
      voiceEngine: this._ensureVoice(),
      soundFX: this.soundFX,
      confetti: this.confetti,
      onStateSync: (st) => {
        if (st) this.setAttribute('state', st);
      },
    });

    this._resizeObserver = new ResizeObserver(() => this._resize());
    this._resizeObserver.observe(this);
    this._resize();
  }

  _bindEvents() {
    this._onPointerMove = (e) => {
      const rect = this.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
      this.animator.setPointer(nx, ny);
    };
    window.addEventListener('pointermove', this._onPointerMove, { passive: true });

    this.canvas.addEventListener('click', () => {
      this.poke();
    });
  }

  _applyAttributes() {
    const rawState = this.getAttribute('state') || 'heroBat';
    const resolved = resolveStateId(rawState);
    this.animator.setState(resolved);
    this.animator.followCursor = this.getAttribute('track-cursor') !== 'false';
    this.animator.showBat = this.getAttribute('bat') !== 'false';
    this.rig.setHeadwear(this.getAttribute('headwear') || 'cap');
    this.rig.setEyewear(this.getAttribute('eyewear') || 'none');
    this.rig.setEyewearPose(this.getAttribute('eyewear-pose') || 'eyes');
    this.rig.setNeckwear(this.getAttribute('neckwear') || 'none');
    this.rig.setProp(this.getAttribute('prop') || (this.getAttribute('bat') === 'false' ? 'none' : 'bat'));
    this.rig.setColorPreset(this.getAttribute('color-preset') || 'classic');
    const hasTzitzis = this.hasAttribute('tzitzis') && this.getAttribute('tzitzis') !== 'false';
    this.rig.setTzitzis(hasTzitzis);
    const expr = this.getAttribute('expression') || null;
    this.animator.setExpressionOverride(expr);
  }

  _resize() {
    const w = this.clientWidth || 320;
    const h = this.clientHeight || 320;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  _animate() {
    this._raf = requestAnimationFrame(() => this._animate());
    const dt = this._clock.getDelta();
    this.director?.update(dt);
    if (this._voice) {
      const sync = this._voice.update(dt);
      this.animator.setAudioLipSync(sync.level, sync.vowelOpen, sync.energyPeak, sync.active);
    }
    this.animator.update(dt);
    this.confetti?.update(dt);
    this.renderer.render(this.scene, this.camera);
  }

  /** Public game API */
  play(state) {
    const resolved = resolveStateId(state);
    this.setAttribute('state', resolved);
    if (this.animator) {
      this.animator.setState(resolved);
      this.dispatchEvent(new CustomEvent('mili-state-change', { detail: { state: resolved }, bubbles: true }));
    }
  }

  setState(state) {
    this.play(state);
  }

  trigger(state) {
    this.play(state);
  }

  getState() {
    return this.animator?.state || resolveStateId(this.getAttribute('state'));
  }

  getAvailableStates() {
    return ANIMATION_STATES.map((s) => s.id);
  }

  poke() {
    if (!this.animator) return;
    this.animator.triggerPoke();
    this.dispatchEvent(new CustomEvent('mili-poke', { bubbles: true }));
  }

  setExpression(exprOrNull) {
    if (exprOrNull) {
      this.setAttribute('expression', exprOrNull);
    } else {
      this.removeAttribute('expression');
    }
    this.animator?.setExpressionOverride(exprOrNull || null);
  }

  setPointer(nx, ny) {
    this.animator?.setPointer(nx, ny);
  }

  setAudioLevel(level = 0, vowelOpen = 0.5, energyPeak = level, active = true) {
    this.animator?.setAudioLipSync(level, vowelOpen, energyPeak, active);
  }

  _ensureVoice() {
    if (!this._voice) {
      this._voice = new MiliVoiceEngine();
    }
    return this._voice;
  }

  speak(text, opts = {}) {
    return this._ensureVoice().speakText(text, opts);
  }

  playAudio(urlOrBlob, opts = {}) {
    return this._ensureVoice().playClip(urlOrBlob, opts);
  }

  stopVoice() {
    this._voice?.stopAll();
  }

  setHeadwear(mode) {
    this.setAttribute('headwear', mode || 'cap');
    this.rig?.setHeadwear(mode || 'cap');
  }

  setEyewear(mode, animate = true) {
    const m = mode || 'none';
    this.setAttribute('eyewear', m);
    if (animate && this.animator) {
      this.animator.triggerEyewearGesture({ eyewear: m, targetPose: m === 'none' ? 'none' : (this.rig?.eyewearPose || 'eyes') });
    } else {
      this.rig?.setEyewear(m);
    }
  }

  setEyewearPose(pose = 'eyes', animate = true) {
    const p = pose === 'head' ? 'head' : 'eyes';
    this.setAttribute('eyewear-pose', p);
    if (animate && this.animator) {
      this.animator.triggerEyewearGesture({ targetPose: p });
    } else {
      this.rig?.setEyewearPose(p);
    }
  }

  putOnShades(kind = 'shades') {
    this.animator?.triggerEyewearGesture({ eyewear: kind, targetPose: 'eyes' });
  }

  shadesOnHead() {
    this.animator?.triggerEyewearGesture({ targetPose: 'head' });
  }

  takeOffShades() {
    this.animator?.triggerEyewearGesture({ targetPose: 'none' });
  }

  setNeckwear(mode) {
    this.setAttribute('neckwear', mode || 'none');
    this.rig?.setNeckwear(mode || 'none');
  }

  setProp(mode) {
    this.setAttribute('prop', mode || 'bat');
    this.rig?.setProp(mode || 'bat');
  }

  setColorPreset(presetId) {
    this.setAttribute('color-preset', presetId || 'classic');
    this.rig?.setColorPreset(presetId || 'classic');
  }

  getConfig() {
    return this.rig?.getDesignConfig() || {};
  }

  applyConfig(cfg = {}) {
    this.rig?.applyDesignConfig(cfg);
  }

  command(text) {
    return this.director?.runCommand(text);
  }

  playSequence(steps, opts) {
    this.director?.playSequence(steps, opts);
  }

  burstConfetti(origin = [0, 2.2, 0.15], count = 110) {
    this.confetti?.burst(origin, count);
  }

  playSfx(id) {
    this.soundFX?.play(id);
  }

  react(event) {
    if (event === 'poke') {
      this.poke();
      return;
    }
    const map = {
      win: 'win',
      streak: 'win',
      celebrate: 'celebrate',
      happy: 'celebrate',
      homerun: 'swing',
      wrong: 'oops',
      miss: 'oops',
      hello: 'wave',
      wave: 'wave',
      think: 'skeptical',
      talk: 'talk',
      speak: 'talk',
      laugh: 'laugh',
      idle: 'idle',
      walk: 'walk',
      run: 'run',
      jump: 'jump',
      slide: 'slide',
      flip: 'flip',
      backflip: 'backflip',
      spin: 'spin',
      bounce: 'jump',
    };
    this.play(map[event] || event || 'idle');
  }

  exportGLB(filename = 'mili-game-character.glb') {
    const restore = this.rig.prepareForCleanExport();
    const clips = bakeMiliAnimationClips(this.rig);
    const exporter = new GLTFExporter();
    return new Promise((resolve, reject) => {
      exporter.parse(
        this.rig.root,
        (result) => {
          restore();
          this.rig.bat.scale.setScalar(1);
          const blob = new Blob([result], { type: 'model/gltf-binary' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = filename;
          a.click();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
          resolve(blob);
        },
        (err) => {
          restore();
          reject(err);
        },
        { binary: true, animations: clips }
      );
    });
  }
}

if (!customElements.get('mili-mascot')) {
  customElements.define('mili-mascot', MiliMascotElement);
}
