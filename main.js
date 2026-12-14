import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { MiliRig } from './MiliCharacter.js';
import { ANIMATION_STATES, MiliAnimator, resolveStateId } from './MiliAnimator.js';
import { bakeMiliAnimationClips } from './bakeClips.js';
import { MiliVoiceEngine } from './MiliVoice.js';
import { ConfettiBurstSystem, DustPuffSystem, MiliSoundFX } from './MiliEffects.js';
import { MiliDirector } from './MiliDirector.js';
import {
  HEADWEAR_OPTIONS,
  EYEWEAR_OPTIONS,
  NECKWEAR_OPTIONS,
  PROP_OPTIONS,
  COLOR_PRESET_OPTIONS,
} from './MiliProps.js';
import './MiliWebComponent.js';

const isSoftwareGl = (() => {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
})();

const canvas = document.getElementById('mili-canvas');
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: !isSoftwareGl,
  alpha: true,
  preserveDrawingBuffer: false,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
renderer.shadowMap.enabled = !isSoftwareGl;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
pmrem.dispose();

const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 60);
camera.position.set(1.25, 1.82, 5.75);

const controls = new OrbitControls(camera, canvas);
controls.enableDamping = !isSoftwareGl;
controls.dampingFactor = 0.07;
controls.target.set(0, 1.38, 0);
controls.minDistance = 2.0;
controls.maxDistance = 8.8;
controls.maxPolarAngle = Math.PI * 0.54;

// Studio / Stadium Three-Point Lighting + Softbox Highlights
const hemiLight = new THREE.HemisphereLight(0xdceaff, 0x101c36, 0.72);
scene.add(hemiLight);

const keyLight = new THREE.DirectionalLight(0xfff5e4, 1.75);
keyLight.position.set(3.2, 5.2, 4.4);
keyLight.castShadow = !isSoftwareGl;
keyLight.shadow.mapSize.set(2048, 2048);
keyLight.shadow.camera.near = 1;
keyLight.shadow.camera.far = 14;
keyLight.shadow.camera.left = -3;
keyLight.shadow.camera.right = 3;
keyLight.shadow.camera.top = 3.5;
keyLight.shadow.camera.bottom = -1;
keyLight.shadow.bias = -0.0005;
keyLight.shadow.normalBias = 0.02;
scene.add(keyLight);

const rimLightL = new THREE.DirectionalLight(0x38bdf8, 1.45);
rimLightL.position.set(-3.8, 3.0, -3.2);
scene.add(rimLightL);

const rimLightR = new THREE.DirectionalLight(0xfbbf24, 0.65);
rimLightR.position.set(3.5, 2.2, -3.5);
scene.add(rimLightR);

if (!isSoftwareGl) {
  RectAreaLightUniformsLib.init();
  const frontSoftbox = new THREE.RectAreaLight(0xfffaf0, 1.3, 3.2, 2.2);
  frontSoftbox.position.set(1.8, 2.7, 3.6);
  frontSoftbox.lookAt(0, 1.45, 0);
  scene.add(frontSoftbox);
}

// Stadium floor disc + lane guide lines + radial contact shadow
const stageGroup = new THREE.Group();
scene.add(stageGroup);

const floorMesh = new THREE.Mesh(
  new THREE.CircleGeometry(4.2, 64),
  new THREE.MeshStandardMaterial({
    color: 0x091631,
    roughness: 0.48,
    metalness: 0.22,
  })
);
floorMesh.rotation.x = -Math.PI * 0.5;
floorMesh.receiveShadow = true;
stageGroup.add(floorMesh);

const neonRingMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
const neonRing = new THREE.Mesh(new THREE.TorusGeometry(2.15, 0.02, 12, 96), neonRingMat);
neonRing.rotation.x = Math.PI * 0.5;
neonRing.position.y = 0.008;
stageGroup.add(neonRing);

const innerChalkRing = new THREE.Mesh(
  new THREE.RingGeometry(1.18, 1.21, 64),
  new THREE.MeshBasicMaterial({ color: 0xf7be14, transparent: true, opacity: 0.28, side: THREE.DoubleSide })
);
innerChalkRing.rotation.x = -Math.PI * 0.5;
innerChalkRing.position.y = 0.006;
stageGroup.add(innerChalkRing);

// 3-Lane Arcade Track Visuals (visible only during Game Testbed mode)
const arcadeTrackGroup = new THREE.Group();
arcadeTrackGroup.visible = false;
[-0.55, 0.55].forEach((lx) => {
  const line = new THREE.Mesh(
    new THREE.PlaneGeometry(0.035, 3.6),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.45 })
  );
  line.rotation.x = -Math.PI * 0.5;
  line.position.set(lx, 0.01, 0);
  arcadeTrackGroup.add(line);
});
stageGroup.add(arcadeTrackGroup);

// Collectible Game Stars for Platformer / Runner Playtest
const collectibleGroup = new THREE.Group();
collectibleGroup.visible = false;
scene.add(collectibleGroup);
const starMat = new THREE.MeshStandardMaterial({ color: 0xf7be14, emissive: 0x92400e, roughness: 0.22, metalness: 0.65 });
const collectibleStars = [-1.1, 0, 1.1].map((sx, idx) => {
  const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), starMat);
  orb.position.set(sx, idx === 1 ? 1.55 : 0.85, 0);
  orb.userData = { baseX: sx, baseY: idx === 1 ? 1.55 : 0.85, cooldown: 0 };
  collectibleGroup.add(orb);
  return orb;
});

// Soft radial contact shadow directly beneath Mili's feet
const contactShadowTex = (() => {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  const grad = ctx.createRadialGradient(128, 128, 18, 128, 128, 120);
  grad.addColorStop(0.0, 'rgba(0, 0, 0, 0.56)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.22)');
  grad.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
})();

const contactShadow = new THREE.Mesh(
  new THREE.PlaneGeometry(2.4, 2.4),
  new THREE.MeshBasicMaterial({ map: contactShadowTex, transparent: true, depthWrite: false, opacity: 0.85 })
);
contactShadow.rotation.x = -Math.PI * 0.5;
contactShadow.position.y = 0.004;
scene.add(contactShadow);

const shadowOnlyFloor = new THREE.Mesh(
  new THREE.PlaneGeometry(8, 8),
  new THREE.ShadowMaterial({ opacity: 0.35 })
);
shadowOnlyFloor.rotation.x = -Math.PI * 0.5;
shadowOnlyFloor.receiveShadow = true;
shadowOnlyFloor.visible = false;
scene.add(shadowOnlyFloor);

// Build Mili 3D Rig, Animator, Confetti, Dust Puffs & Procedural Sound FX
const rig = new MiliRig();
scene.add(rig.root);
const animator = new MiliAnimator(rig);
const confetti = new ConfettiBurstSystem(scene, 140);
const dust = new DustPuffSystem(scene, 32);
const soundFX = new MiliSoundFX();

animator.onImpact = (kind, x, z, strength = 1) => {
  if (kind === 'land') {
    dust.emit([x, 0.04, z], 8, 1.15 * strength);
  } else if (kind === 'slide') {
    dust.emit([x, 0.04, z], 6, 1.0);
  } else if (kind === 'footstep') {
    dust.emit([x, 0.03, z], strength > 0.7 ? 3 : 2, 0.55 * strength);
  }
};

// Resize handler
function handleResize() {
  const wrap = canvas.parentElement;
  const w = wrap.clientWidth || window.innerWidth;
  const h = wrap.clientHeight || window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h, false);
}
window.addEventListener('resize', handleResize);
handleResize();

// Pointer tracking & Raycast Poke
const pointerNdc = new THREE.Vector2();
const raycaster = new THREE.Raycaster();
let pointerDownPos = { x: 0, y: 0 };

window.addEventListener('pointermove', (e) => {
  const rect = canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  const ny = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
  animator.setPointer(nx, ny);
});

canvas.addEventListener('pointerdown', (e) => {
  pointerDownPos = { x: e.clientX, y: e.clientY };
});

const QUIPS = [
  'Ready to crush some מילים!',
  'Home run word!',
  'Let’s gooo!',
  'Wait... you sure about that letter?',
  'Easy win!',
];
let quipTimer = null;
const quipBubble = document.getElementById('quip-bubble');

function showQuip(text, duration = 2400) {
  quipBubble.textContent = text;
  quipBubble.classList.add('visible');
  clearTimeout(quipTimer);
  if (duration > 0) {
    quipTimer = setTimeout(() => quipBubble.classList.remove('visible'), duration);
  }
}

canvas.addEventListener('pointerup', (e) => {
  const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
  if (dist > 6) return;

  const rect = canvas.getBoundingClientRect();
  pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  pointerNdc.y = -(((e.clientY - rect.top) / rect.height) * 2 - 1);

  raycaster.setFromCamera(pointerNdc, camera);
  const hits = raycaster.intersectObject(rig.root, true);
  if (hits.length > 0) {
    animator.triggerPoke();
    soundFX.play('poke');
    const quip = QUIPS[Math.floor(Math.random() * QUIPS.length)];
    showQuip(quip);
  }
});

// Tab switching
document.querySelectorAll('.tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const tab = btn.dataset.tab;
    document.querySelectorAll('.tab-btn').forEach((b) => {
      const on = b === btn;
      b.classList.toggle('active', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    document.querySelectorAll('.tab-pane').forEach((pane) => {
      pane.classList.toggle('active', pane.dataset.pane === tab);
    });
  });
});

// Hide/Show HUD Side Panel
const studioShell = document.getElementById('studio-shell');
const hudToggleBtn = document.getElementById('btn-toggle-hud');
function toggleHudPanel() {
  const hidden = studioShell.classList.toggle('panel-hidden');
  hudToggleBtn.textContent = hidden ? 'Show Panel' : 'Hide Panel';
  setTimeout(handleResize, 240);
}
hudToggleBtn?.addEventListener('click', toggleHudPanel);

function setActiveAnimationState(nextState, { triggerEffects = false } = {}) {
  const resolved = resolveStateId(nextState);
  animator.setState(resolved);
  document.querySelectorAll('.state-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.state === resolved);
  });
  document.querySelectorAll('#demo-trigger-bar .demo-btn[data-trigger]').forEach((b) => {
    b.classList.toggle('active', resolveStateId(b.dataset.trigger) === resolved);
  });

  if (triggerEffects && soundFX.enabled) {
    if (resolved === 'jump') soundFX.play('jump');
    else if (resolved === 'flip' || resolved === 'backflip' || resolved === 'spin' || resolved === 'slide') soundFX.play('flip');
    else if (resolved === 'swing') {
      soundFX.play('homerun');
      confetti.burst([rig.root.position.x, 2.25, rig.root.position.z + 0.15], 95);
    } else if (resolved === 'celebrate' || resolved === 'win') {
      soundFX.play('fanfare');
      confetti.burst([rig.root.position.x, 2.25, rig.root.position.z + 0.15], 110);
    } else if (resolved === 'oops') {
      soundFX.play('oops');
    }
  }
}

// Populate Animation Buttons (all 17 clips!)
const animGrid = document.getElementById('anim-grid');
ANIMATION_STATES.forEach((st) => {
  const btn = document.createElement('button');
  btn.className = `state-btn${st.id === animator.state ? ' active' : ''}`;
  btn.dataset.state = st.id;
  btn.innerHTML = `<strong>${st.label}</strong><span>${st.description}</span>`;
  btn.addEventListener('click', () => {
    director.stop();
    setGameTestMode('off');
    setActiveAnimationState(st.id, { triggerEffects: true });
  });
  animGrid.appendChild(btn);
});

// Quick Demo Trigger Bar
document.querySelectorAll('#demo-trigger-bar .demo-btn[data-trigger]').forEach((btn) => {
  btn.addEventListener('click', () => {
    director.stop();
    setGameTestMode('off');
    const st = btn.dataset.trigger;
    setActiveAnimationState(st, { triggerEffects: true });
    if (st === 'talk') showQuip('Hey! Let’s play מילים!');
    else if (st === 'celebrate') showQuip('Victory dance!');
  });
});

document.getElementById('btn-confetti-top')?.addEventListener('click', () => {
  confetti.burst([rig.root.position.x, 2.3, rig.root.position.z + 0.15], 130);
  soundFX.play('fanfare');
});

document.getElementById('btn-poke-mili')?.addEventListener('click', () => {
  animator.triggerPoke();
  soundFX.play('poke');
  const quip = QUIPS[Math.floor(Math.random() * QUIPS.length)];
  showQuip(quip);
});

// Expression Override Chips
document.querySelectorAll('#expr-row .chip-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const expr = btn.dataset.expr || null;
    animator.setExpressionOverride(expr);
    document.querySelectorAll('#expr-row .chip-btn').forEach((b) => b.classList.toggle('active', b === btn));
  });
});

// Playback & Living Motion Controls
const speedSlider = document.getElementById('slider-speed');
const speedLabel = document.getElementById('speed-label');
speedSlider?.addEventListener('input', (e) => {
  const val = Number(e.target.value);
  animator.setTimeScale(val);
  speedLabel.textContent = `${val.toFixed(2)}x`;
});

const pauseBtn = document.getElementById('btn-pause-anim');
pauseBtn?.addEventListener('click', () => {
  const nextPaused = !animator.paused;
  animator.setPaused(nextPaused);
  pauseBtn.textContent = nextPaused ? 'Resume Motion' : 'Pause Motion';
  pauseBtn.classList.toggle('active', nextPaused);
});

document.getElementById('toggle-fidget')?.addEventListener('change', (e) => {
  animator.setAutoFidget(e.target.checked);
});

// Camera Preset Buttons (smooth damped transitions, cancelled if user grabs OrbitControls)
const CAM_PRESETS = {
  hero: { pos: [1.25, 1.82, 5.75], target: [0, 1.38, 0] },
  front: { pos: [0, 1.68, 5.65], target: [0, 1.38, 0] },
  side: { pos: [5.2, 1.62, 0.15], target: [0, 1.38, 0] },
  back: { pos: [0, 1.72, -5.55], target: [0, 1.38, 0] },
  face: { pos: [0.32, 1.88, 2.55], target: [0, 1.72, 0.35] },
};

let camLerp = null;
controls.addEventListener('start', () => {
  camLerp = null;
});

function lerpCameraTo(pos, target) {
  camLerp = {
    pos: new THREE.Vector3(...pos),
    target: new THREE.Vector3(...target),
  };
}

document.querySelectorAll('.cam-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const p = CAM_PRESETS[btn.dataset.cam];
    if (!p) return;
    lerpCameraTo(p.pos, p.target);
    document.querySelectorAll('.cam-btn').forEach((b) => b.classList.toggle('active', b === btn));
  });
});

// Studio Lighting Moods
const LIGHTING_MOODS = {
  stadium: {
    bodyClass: '',
    hemiSky: 0xdceaff,
    hemiGround: 0x101c36,
    hemiInt: 0.72,
    keyColor: 0xfff5e4,
    keyInt: 1.75,
    rimL: 0x38bdf8,
    rimLInt: 1.45,
    rimR: 0xfbbf24,
    rimRInt: 0.65,
    ring: 0x38bdf8,
    floor: 0x091631,
    exposure: 1.08,
  },
  daylight: {
    bodyClass: 'mood-daylight',
    hemiSky: 0xeef6ff,
    hemiGround: 0x264129,
    hemiInt: 0.95,
    keyColor: 0xfffdf2,
    keyInt: 2.05,
    rimL: 0x93c5fd,
    rimLInt: 0.85,
    rimR: 0xfde68a,
    rimRInt: 0.55,
    ring: 0xf7be14,
    floor: 0x12274a,
    exposure: 1.12,
  },
  golden: {
    bodyClass: 'mood-golden',
    hemiSky: 0xffd7b0,
    hemiGround: 0x1e1328,
    hemiInt: 0.74,
    keyColor: 0xffb86b,
    keyInt: 1.95,
    rimL: 0xf59e0b,
    rimLInt: 1.35,
    rimR: 0x60a5fa,
    rimRInt: 0.85,
    ring: 0xf59e0b,
    floor: 0x16142a,
    exposure: 1.06,
  },
  clean: {
    bodyClass: 'mood-clean',
    hemiSky: 0xf8fafc,
    hemiGround: 0x1e293b,
    hemiInt: 0.90,
    keyColor: 0xffffff,
    keyInt: 1.70,
    rimL: 0xe2e8f0,
    rimLInt: 0.95,
    rimR: 0xfef3c7,
    rimRInt: 0.55,
    ring: 0x94a3b8,
    floor: 0x111a2e,
    exposure: 1.10,
  },
};

document.querySelectorAll('#lighting-row .chip-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const moodKey = btn.dataset.light || 'stadium';
    const m = LIGHTING_MOODS[moodKey];
    if (!m) return;

    document.body.classList.remove('mood-daylight', 'mood-golden', 'mood-clean');
    if (m.bodyClass) document.body.classList.add(m.bodyClass);

    hemiLight.color.setHex(m.hemiSky);
    hemiLight.groundColor.setHex(m.hemiGround);
    hemiLight.intensity = m.hemiInt;
    keyLight.color.setHex(m.keyColor);
    keyLight.intensity = m.keyInt;
    rimLightL.color.setHex(m.rimL);
    rimLightL.intensity = m.rimLInt;
    rimLightR.color.setHex(m.rimR);
    rimLightR.intensity = m.rimRInt;
    neonRingMat.color.setHex(m.ring);
    floorMesh.material.color.setHex(m.floor);
    renderer.toneMappingExposure = m.exposure;

    document.querySelectorAll('#lighting-row .chip-btn').forEach((b) => b.classList.toggle('active', b === btn));
  });
});

// =====================================================================
// STYLE CUSTOMIZATION: 12 HATS, EYEWEAR + PLACEMENT, NECKWEAR/CAPE, 7 PROPS, COLORWAYS
// =====================================================================
const headwearRow = document.getElementById('headwear-row');
const eyewearRow = document.getElementById('eyewear-row');
const eyewearPoseRow = document.getElementById('eyewear-pose-row');
const neckwearRow = document.getElementById('neckwear-row');
const propRow = document.getElementById('prop-row');
const swatchRow = document.getElementById('color-swatch-row');

function syncStyleChips() {
  const cfg = rig.getDesignConfig();
  headwearRow?.querySelectorAll('.chip-btn').forEach((b) => b.classList.toggle('active', b.dataset.headwear === cfg.headwear));
  eyewearRow?.querySelectorAll('.chip-btn').forEach((b) => b.classList.toggle('active', b.dataset.eyewear === cfg.eyewear));
  eyewearPoseRow?.querySelectorAll('.chip-btn').forEach((b) => {
    const activePose = cfg.eyewear === 'none' ? 'none' : cfg.eyewearPose;
    b.classList.toggle('active', b.dataset.eyepose === activePose);
  });
  neckwearRow?.querySelectorAll('.chip-btn').forEach((b) => b.classList.toggle('active', b.dataset.neckwear === cfg.neckwear));
  propRow?.querySelectorAll('.chip-btn').forEach((b) => b.classList.toggle('active', b.dataset.prop === cfg.prop));
  swatchRow?.querySelectorAll('.swatch-btn').forEach((b) => b.classList.toggle('active', b.dataset.preset === cfg.colorPreset));
  const tzBox = document.getElementById('toggle-tzitzis');
  if (tzBox) tzBox.checked = cfg.tzitzis;
  updateIntegrationCodePreview();
}

HEADWEAR_OPTIONS.forEach((opt) => {
  const btn = document.createElement('button');
  btn.className = `chip-btn${opt.id === rig.headwearMode ? ' active' : ''}`;
  btn.type = 'button';
  btn.dataset.headwear = opt.id;
  btn.textContent = opt.label;
  btn.addEventListener('click', () => {
    rig.setHeadwear(opt.id);
    syncStyleChips();
  });
  headwearRow?.appendChild(btn);
});

EYEWEAR_OPTIONS.forEach((opt) => {
  const btn = document.createElement('button');
  btn.className = `chip-btn${opt.id === rig.eyewearMode ? ' active' : ''}`;
  btn.type = 'button';
  btn.dataset.eyewear = opt.id;
  btn.textContent = opt.label;
  btn.addEventListener('click', () => {
    const targetPose = opt.id === 'none' ? 'none' : (rig.eyewearPose || 'eyes');
    animator.triggerEyewearGesture({ eyewear: opt.id, targetPose });
    setTimeout(syncStyleChips, 40);
  });
  eyewearRow?.appendChild(btn);
});

eyewearPoseRow?.querySelectorAll('.chip-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const pose = btn.dataset.eyepose;
    if (pose === 'none') {
      animator.triggerEyewearGesture({ targetPose: 'none' });
      showQuip('Taking shades off!');
    } else {
      const kind = rig.eyewearMode !== 'none' ? rig.eyewearMode : 'shades';
      animator.triggerEyewearGesture({ eyewear: kind, targetPose: pose });
      showQuip(pose === 'head' ? 'Shades up on head!' : 'Cool shades on!');
    }
    setTimeout(syncStyleChips, 960);
  });
});

NECKWEAR_OPTIONS.forEach((opt) => {
  const btn = document.createElement('button');
  btn.className = `chip-btn${opt.id === rig.neckwearMode ? ' active' : ''}`;
  btn.type = 'button';
  btn.dataset.neckwear = opt.id;
  btn.textContent = opt.label;
  btn.addEventListener('click', () => {
    rig.setNeckwear(opt.id);
    syncStyleChips();
  });
  neckwearRow?.appendChild(btn);
});

PROP_OPTIONS.forEach((opt) => {
  const btn = document.createElement('button');
  btn.className = `chip-btn${opt.id === rig.propMode ? ' active' : ''}`;
  btn.type = 'button';
  btn.dataset.prop = opt.id;
  btn.textContent = opt.label;
  btn.addEventListener('click', () => {
    rig.setProp(opt.id);
    animator.showBat = opt.id !== 'none';
    syncStyleChips();
  });
  propRow?.appendChild(btn);
});

COLOR_PRESET_OPTIONS.forEach((opt) => {
  const btn = document.createElement('button');
  btn.className = `swatch-btn${opt.id === rig.colorPreset ? ' active' : ''}`;
  btn.type = 'button';
  btn.dataset.preset = opt.id;
  btn.innerHTML = `<span class="swatch-dot" style="background:${opt.swatch}"></span><span>${opt.label}</span>`;
  btn.addEventListener('click', () => {
    rig.setColorPreset(opt.id);
    syncStyleChips();
  });
  swatchRow?.appendChild(btn);
});

document.getElementById('toggle-tzitzis')?.addEventListener('change', (e) => {
  rig.setTzitzis(e.target.checked);
  updateIntegrationCodePreview();
});

document.getElementById('toggle-cursor')?.addEventListener('change', (e) => {
  animator.followCursor = e.target.checked;
});

document.getElementById('toggle-rotate')?.addEventListener('change', (e) => {
  controls.autoRotate = e.target.checked;
  controls.autoRotateSpeed = 2.2;
});

document.getElementById('toggle-transparent')?.addEventListener('change', (e) => {
  const on = e.target.checked;
  document.body.classList.toggle('transparent-preview', on);
  stageGroup.visible = !on;
  shadowOnlyFloor.visible = on;
  contactShadow.visible = !on;
});

// Optional URL preset params
const urlParams = new URLSearchParams(window.location.search);
if (urlParams.get('headwear')) rig.setHeadwear(urlParams.get('headwear'));
if (urlParams.get('eyewear')) rig.setEyewear(urlParams.get('eyewear'));
if (urlParams.get('neckwear')) rig.setNeckwear(urlParams.get('neckwear'));
if (urlParams.get('prop')) rig.setProp(urlParams.get('prop'));
if (urlParams.get('tzitzis') === '1') rig.setTzitzis(true);
if (urlParams.get('state')) setActiveAnimationState(urlParams.get('state'));

// =====================================================================
// VOICE RECORDING, CUSTOM AUDIO UPLOAD & TTS LIP-SYNC STUDIO
// =====================================================================
const recordBtn = document.getElementById('btn-record-voice');
const uploadInput = document.getElementById('input-upload-audio');
const vuFill = document.getElementById('vu-fill');
const voiceStatus = document.getElementById('voice-status');
const pitchSlider = document.getElementById('slider-voice-pitch');
const pitchLabel = document.getElementById('pitch-label');
const clipsList = document.getElementById('voice-clips-list');
const stopVoiceBtn = document.getElementById('btn-stop-voice');
const ttsInput = document.getElementById('tts-input');
const ttsSelect = document.getElementById('tts-voice-select');
const ttsSpeakBtn = document.getElementById('btn-tts-speak');
const tlVoiceSelect = document.getElementById('tl-voice-select');

let activePlayingClipId = null;

const voiceEngine = new MiliVoiceEngine({
  onLevel: (level) => {
    if (vuFill) vuFill.style.width = `${Math.round(level * 100)}%`;
  },
  onTextStart: (text) => {
    showQuip(text, 6000);
  },
  onTextEnd: () => {
    activePlayingClipId = null;
    if (vuFill) vuFill.style.width = '0%';
    renderVoiceClips();
    if (voiceStatus && !voiceEngine.isRecording) {
      voiceStatus.textContent = 'Ready — record your own voice or upload an audio clip.';
    }
    quipTimer = setTimeout(() => quipBubble.classList.remove('visible'), 900);
  },
  onStateChange: (ev) => {
    if (ev.type === 'record-start') {
      recordBtn.textContent = 'Stop Recording';
      recordBtn.classList.add('recording');
      voiceStatus.textContent = 'Recording your voice... click Stop Recording when done!';
    } else if (ev.type === 'record-stop') {
      recordBtn.textContent = 'Record Mic';
      recordBtn.classList.remove('recording');
      voiceStatus.textContent = `Saved "${ev.clip.name}" (${ev.clip.duration}s) — click Play to see Mili speak it!`;
      renderVoiceClips();
      refreshTimelineVoiceOptions();
      activePlayingClipId = ev.clip.id;
      renderVoiceClips();
      voiceEngine.playClip(ev.clip, { playbackRate: voiceEngine.playbackPitchRate });
    } else if (ev.type === 'clips') {
      renderVoiceClips();
      refreshTimelineVoiceOptions();
    } else if (ev.type === 'play-start') {
      activePlayingClipId = ev.clipId;
      voiceStatus.textContent = `Mili is speaking: "${ev.label}"`;
      renderVoiceClips();
    } else if (ev.type === 'tts-start') {
      voiceStatus.textContent = `Speaking: "${ev.text}"`;
    }
  },
});

function renderVoiceClips() {
  if (!clipsList) return;
  const clips = voiceEngine.getClips();
  clipsList.innerHTML = '';
  if (!clips.length) {
    clipsList.innerHTML = '<div class="voice-clip-empty">No saved voice clips yet. Record your mic or upload audio above!</div>';
    return;
  }

  clips.forEach((clip) => {
    const row = document.createElement('div');
    row.className = `voice-clip-item${activePlayingClipId === clip.id ? ' playing' : ''}`;

    const playBtn = document.createElement('button');
    playBtn.className = 'clip-play-btn';
    playBtn.type = 'button';
    playBtn.textContent = activePlayingClipId === clip.id ? 'Playing' : 'Play';
    playBtn.addEventListener('click', () => {
      voiceEngine.playClip(clip, { playbackRate: voiceEngine.playbackPitchRate });
    });

    const meta = document.createElement('div');
    meta.className = 'clip-meta';
    meta.innerHTML = `<div class="clip-name"></div><div class="clip-dur">${clip.duration ? `${clip.duration}s` : 'Audio clip'}</div>`;
    meta.querySelector('.clip-name').textContent = clip.name;

    const renameBtn = document.createElement('button');
    renameBtn.className = 'clip-icon-btn';
    renameBtn.type = 'button';
    renameBtn.textContent = 'Edit';
    renameBtn.addEventListener('click', () => {
      const input = document.createElement('input');
      input.type = 'text';
      input.value = clip.name;
      input.className = 'tts-input';
      input.style.padding = '3px 6px';
      input.style.fontSize = '11.5px';
      meta.replaceChildren(input);
      input.focus();
      input.select();
      const commit = () => voiceEngine.renameClip(clip.id, input.value);
      input.addEventListener('blur', commit);
      input.addEventListener('keydown', (ke) => {
        if (ke.key === 'Enter') input.blur();
      });
    });

    const delBtn = document.createElement('button');
    delBtn.className = 'clip-icon-btn';
    delBtn.type = 'button';
    delBtn.textContent = 'Del';
    delBtn.addEventListener('click', () => {
      if (activePlayingClipId === clip.id) voiceEngine.stopPlayback();
      voiceEngine.removeClip(clip.id);
    });

    row.append(playBtn, meta, renameBtn, delBtn);
    clipsList.appendChild(row);
  });
}

function refreshTimelineVoiceOptions() {
  if (!tlVoiceSelect) return;
  tlVoiceSelect.innerHTML = '';
  const ttsOpt = document.createElement('option');
  ttsOpt.value = '__tts__';
  ttsOpt.textContent = 'Speak Current TTS Line';
  tlVoiceSelect.appendChild(ttsOpt);
  voiceEngine.getClips().forEach((c) => {
    const o = document.createElement('option');
    o.value = c.id;
    o.textContent = `Voice Clip: ${c.name}`;
    tlVoiceSelect.appendChild(o);
  });
}

renderVoiceClips();
refreshTimelineVoiceOptions();

recordBtn?.addEventListener('click', async () => {
  if (voiceEngine.isRecording) {
    await voiceEngine.stopRecording();
    return;
  }
  try {
    await voiceEngine.startRecording();
  } catch (err) {
    voiceStatus.textContent = err?.message || 'Microphone access was denied.';
  }
});

uploadInput?.addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const clip = await voiceEngine.importAudioFile(file);
    if (clip) {
      voiceStatus.textContent = `Imported "${clip.name}" — playing with Mili lip-sync!`;
      voiceEngine.playClip(clip, { playbackRate: voiceEngine.playbackPitchRate });
    }
  } catch {
    voiceStatus.textContent = 'Could not decode that audio file.';
  } finally {
    uploadInput.value = '';
  }
});

function setVoicePitch(val) {
  const clamped = Math.max(0.75, Math.min(1.45, Number(val) || 1.08));
  voiceEngine.playbackPitchRate = clamped;
  if (pitchSlider) pitchSlider.value = String(clamped);
  if (pitchLabel) pitchLabel.textContent = `${clamped.toFixed(2)}x`;
  document.querySelectorAll('.pitch-preset').forEach((b) => {
    b.classList.toggle('active', Math.abs(Number(b.dataset.pitch) - clamped) < 0.02);
  });
}

pitchSlider?.addEventListener('input', (e) => setVoicePitch(e.target.value));
document.querySelectorAll('.pitch-preset').forEach((btn) => {
  btn.addEventListener('click', () => setVoicePitch(btn.dataset.pitch));
});
stopVoiceBtn?.addEventListener('click', () => voiceEngine.stopAll());

function populateTTSVoices() {
  if (!ttsSelect || !('speechSynthesis' in window)) return;
  const voices = window.speechSynthesis.getVoices();
  const prev = ttsSelect.value;
  ttsSelect.innerHTML = '';
  const defaultOpt = document.createElement('option');
  defaultOpt.value = '';
  defaultOpt.textContent = voices.length ? 'Auto (Best English / Hebrew Voice)' : 'Browser Default Voice';
  ttsSelect.appendChild(defaultOpt);
  voices.forEach((v) => {
    const opt = document.createElement('option');
    opt.value = v.voiceURI;
    opt.textContent = `${v.name} (${v.lang})`;
    ttsSelect.appendChild(opt);
  });
  if (prev) ttsSelect.value = prev;
}
populateTTSVoices();
if ('speechSynthesis' in window) window.speechSynthesis.onvoiceschanged = populateTTSVoices;

ttsSpeakBtn?.addEventListener('click', () => {
  const txt = ttsInput?.value?.trim();
  if (!txt) return;
  const ok = voiceEngine.speakText(txt, {
    voiceURI: ttsSelect?.value || '',
    pitch: Math.min(1.5, Math.max(0.75, voiceEngine.playbackPitchRate)),
    rate: 1.02,
  });
  if (!ok) voiceStatus.textContent = 'Text-to-speech is not available in this browser.';
});

document.querySelectorAll('.quip-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const line = btn.dataset.quip || '';
    if (ttsInput) ttsInput.value = line;
    voiceEngine.speakText(line, {
      voiceURI: ttsSelect?.value || '',
      pitch: Math.min(1.5, Math.max(0.75, voiceEngine.playbackPitchRate)),
      rate: 1.04,
    });
  });
});

// =====================================================================
// ACTION DIRECTOR & CUTSCENE TIMELINE BUILDER
// =====================================================================
const cmdInput = document.getElementById('director-cmd-input');
const cmdMicBtn = document.getElementById('btn-director-mic');
const cmdRunBtn = document.getElementById('btn-director-run');
const cmdStopBtn = document.getElementById('btn-director-stop');
const statusPill = document.getElementById('director-status-pill');
const tlListEl = document.getElementById('timeline-steps-list');
const savedCutscenesEl = document.getElementById('saved-cutscenes-list');
const tlLoopBtn = document.getElementById('btn-tl-loop');

let timelineSteps = [
  { type: 'pose', state: 'wave', duration: 1.5, label: 'Wave Hi' },
  { type: 'circle', state: 'walk', radius: 1.15, speed: 1.4, duration: 3.4, label: 'Walk Around' },
  { type: 'pose', state: 'flip', duration: 1.35, sfx: 'flip', label: 'Front Flip' },
  { type: 'pose', state: 'celebrate', duration: 2.0, sfx: 'fanfare', confetti: true, label: 'Celebrate + Confetti' },
  { type: 'returnHome', state: 'walk', duration: 1.1, label: 'Return Center' },
];
let timelineLoop = false;

const director = new MiliDirector({
  rig,
  animator,
  voiceEngine,
  soundFX,
  confetti,
  onStateSync: (st, step) => {
    if (st) {
      document.querySelectorAll('.state-btn').forEach((b) => b.classList.toggle('active', b.dataset.state === st));
      document.querySelectorAll('#demo-trigger-bar .demo-btn[data-trigger]').forEach((b) => {
        b.classList.toggle('active', resolveStateId(b.dataset.trigger) === st);
      });
    }
    if (step?.type === 'look') {
      setTimeout(syncStyleChips, 60);
    }
  },
  onStepChange: (idx, step, queue) => {
    if (statusPill) {
      statusPill.hidden = false;
      statusPill.textContent = `Step ${idx + 1}/${queue.length} · ${step.label || step.state || 'Action'}`;
    }
    if (cmdStopBtn) cmdStopBtn.hidden = false;
    renderTimeline(idx);
  },
  onComplete: () => {
    if (statusPill) statusPill.hidden = true;
    if (cmdStopBtn) cmdStopBtn.hidden = true;
    renderTimeline(-1);
    syncStyleChips();
  },
});

function executeCommandString(raw) {
  const text = (raw || '').trim();
  if (!text) return;
  setGameTestMode('off');
  const res = director.runCommand(text);
  if (res.ok) {
    timelineSteps = res.steps.map((s) => ({ ...s }));
    renderTimeline(0);
    showQuip(`Running: ${res.steps.map((s) => s.label).join(' → ')}`, 2800);
  } else {
    showQuip('Try "walk around and do a flip" or "put sunglasses on head"!', 2800);
  }
}

cmdRunBtn?.addEventListener('click', () => executeCommandString(cmdInput?.value));
cmdInput?.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') executeCommandString(cmdInput.value);
});
cmdStopBtn?.addEventListener('click', () => director.stop({ resetPose: true }));

document.querySelectorAll('.dir-chip').forEach((btn) => {
  btn.addEventListener('click', () => {
    const cmd = btn.dataset.cmd || '';
    if (cmdInput) cmdInput.value = cmd;
    executeCommandString(cmd);
  });
});

let activeRec = null;
cmdMicBtn?.addEventListener('click', () => {
  if (activeRec) {
    activeRec.stop();
    activeRec = null;
    cmdMicBtn.classList.remove('listening');
    cmdMicBtn.textContent = 'Mic';
    return;
  }
  cmdMicBtn.classList.add('listening');
  cmdMicBtn.textContent = 'Listening...';
  activeRec = director.listenVoiceCommand({
    onTranscript: (txt) => {
      if (cmdInput) cmdInput.value = txt;
    },
    onError: (msg) => {
      cmdMicBtn.classList.remove('listening');
      cmdMicBtn.textContent = 'Mic';
      activeRec = null;
      showQuip(msg, 3000);
    },
    onEnd: (finalTxt) => {
      cmdMicBtn.classList.remove('listening');
      cmdMicBtn.textContent = 'Mic';
      activeRec = null;
      if (finalTxt) {
        if (cmdInput) cmdInput.value = finalTxt;
        executeCommandString(finalTxt);
      }
    },
  });
  if (!activeRec) {
    cmdMicBtn.classList.remove('listening');
    cmdMicBtn.textContent = 'Mic';
  }
});

const STEP_PRESETS = {
  walkAround: () => ({ type: 'circle', state: 'walk', radius: 1.15, speed: 1.35, duration: 3.4, label: 'Walk Around' }),
  runAround: () => ({ type: 'circle', state: 'run', radius: 1.28, speed: 2.1, duration: 3.0, label: 'Run Sprint' }),
  flip: () => ({ type: 'pose', state: 'flip', duration: 1.35, sfx: 'flip', label: 'Front Flip' }),
  backflip: () => ({ type: 'pose', state: 'backflip', duration: 1.35, sfx: 'flip', label: 'Backflip' }),
  spin: () => ({ type: 'pose', state: 'spin', duration: 1.05, sfx: 'flip', label: '360° Spin' }),
  jump: () => ({ type: 'pose', state: 'jump', duration: 1.25, sfx: 'jump', label: 'Jump' }),
  slide: () => ({ type: 'pose', state: 'slide', duration: 1.05, sfx: 'flip', label: 'Runner Slide' }),
  swing: () => ({ type: 'pose', state: 'swing', duration: 1.65, sfx: 'homerun', confetti: true, label: 'Bat Swing' }),
  celebrate: () => ({ type: 'pose', state: 'celebrate', duration: 2.0, sfx: 'fanfare', confetti: true, label: 'Celebrate + Confetti' }),
  wave: () => ({ type: 'pose', state: 'wave', duration: 1.8, label: 'Wave Hi' }),
  shadesOn: () => ({ type: 'look', eyewear: 'shades', eyewearPose: 'eyes', eyewearAnimate: true, duration: 1.05, label: 'Put Shades On' }),
  shadesHead: () => ({ type: 'look', eyewear: 'shades', eyewearPose: 'head', eyewearAnimate: true, duration: 1.05, label: 'Shades On Head' }),
  returnHome: () => ({ type: 'returnHome', state: 'walk', duration: 1.15, label: 'Return Center' }),
};

function renderTimeline(activeIdx = -1) {
  if (!tlListEl) return;
  tlListEl.innerHTML = '';
  if (!timelineSteps.length) {
    tlListEl.innerHTML = '<div class="voice-clip-empty">Add steps below to build a custom Mili cutscene!</div>';
    return;
  }
  timelineSteps.forEach((step, idx) => {
    const row = document.createElement('div');
    row.className = `timeline-item${idx === activeIdx ? ' active-step' : ''}`;
    row.innerHTML = `<span class="timeline-idx">${idx + 1}.</span><span class="timeline-lbl"></span>`;
    row.querySelector('.timeline-lbl').textContent = step.label || step.state || step.type;

    const upBtn = document.createElement('button');
    upBtn.className = 'clip-icon-btn';
    upBtn.type = 'button';
    upBtn.textContent = '↑';
    upBtn.disabled = idx === 0;
    upBtn.addEventListener('click', () => {
      [timelineSteps[idx - 1], timelineSteps[idx]] = [timelineSteps[idx], timelineSteps[idx - 1]];
      renderTimeline();
    });

    const delBtn = document.createElement('button');
    delBtn.className = 'clip-icon-btn';
    delBtn.type = 'button';
    delBtn.textContent = '×';
    delBtn.addEventListener('click', () => {
      timelineSteps.splice(idx, 1);
      renderTimeline();
    });

    row.append(upBtn, delBtn);
    tlListEl.appendChild(row);
  });
}

function renderSavedCutscenes() {
  if (!savedCutscenesEl) return;
  savedCutscenesEl.innerHTML = '';
  director.savedCutscenes.forEach((cs) => {
    const row = document.createElement('div');
    row.className = 'voice-clip-item';
    const playBtn = document.createElement('button');
    playBtn.className = 'clip-play-btn';
    playBtn.type = 'button';
    playBtn.textContent = 'Play';
    playBtn.addEventListener('click', () => {
      setGameTestMode('off');
      timelineSteps = cs.steps.map((s) => ({ ...s }));
      renderTimeline(0);
      director.playSequence(timelineSteps, { loop: timelineLoop });
    });

    const meta = document.createElement('div');
    meta.className = 'clip-meta';
    meta.innerHTML = `<div class="clip-name"></div><div class="clip-dur">${cs.steps.length} steps</div>`;
    meta.querySelector('.clip-name').textContent = cs.name;

    const delBtn = document.createElement('button');
    delBtn.className = 'clip-icon-btn';
    delBtn.type = 'button';
    delBtn.textContent = 'Del';
    delBtn.addEventListener('click', () => {
      director.deleteCutscene(cs.id);
      renderSavedCutscenes();
    });

    row.append(playBtn, meta, delBtn);
    savedCutscenesEl.appendChild(row);
  });
}

renderTimeline();
renderSavedCutscenes();

document.querySelectorAll('.tl-add-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const factory = STEP_PRESETS[btn.dataset.step];
    if (!factory) return;
    timelineSteps.push(factory());
    renderTimeline();
  });
});

document.getElementById('btn-tl-add-voice')?.addEventListener('click', () => {
  const val = tlVoiceSelect?.value;
  if (val === '__tts__') {
    const text = (ttsInput?.value || 'Home run!').trim();
    timelineSteps.push({ type: 'speak', state: 'talk', text, duration: 2.2, label: `Say "${text.slice(0, 22)}"` });
  } else {
    const clip = voiceEngine.getClips().find((c) => c.id === val);
    if (clip) {
      timelineSteps.push({
        type: 'voiceClip',
        clipId: clip.id,
        state: 'talk',
        duration: Math.max(1.2, clip.duration || 2.0),
        label: `Clip: ${clip.name.slice(0, 20)}`,
      });
    }
  }
  renderTimeline();
});

document.getElementById('btn-tl-play')?.addEventListener('click', () => {
  if (!timelineSteps.length) return;
  setGameTestMode('off');
  director.playSequence(timelineSteps, { loop: timelineLoop });
});

tlLoopBtn?.addEventListener('click', () => {
  timelineLoop = !timelineLoop;
  tlLoopBtn.textContent = `Loop: ${timelineLoop ? 'On' : 'Off'}`;
  tlLoopBtn.classList.toggle('active', timelineLoop);
});

document.getElementById('btn-tl-clear')?.addEventListener('click', () => {
  director.stop();
  timelineSteps = [];
  renderTimeline();
});

document.getElementById('btn-tl-save')?.addEventListener('click', () => {
  const nameInput = document.getElementById('tl-save-name');
  const saved = director.saveCutscene(nameInput?.value, timelineSteps);
  if (saved) {
    if (nameInput) nameInput.value = '';
    renderSavedCutscenes();
    showQuip(`Saved "${saved.name}"!`);
  }
});

// Sound FX buttons & toggle
document.getElementById('toggle-sfx')?.addEventListener('change', (e) => {
  soundFX.enabled = e.target.checked;
});

document.querySelectorAll('.sfx-btn').forEach((btn) => {
  btn.addEventListener('click', () => soundFX.play(btn.dataset.sfx));
});

document.getElementById('btn-sfx-confetti')?.addEventListener('click', () => {
  confetti.burst([rig.root.position.x, 2.3, rig.root.position.z + 0.15], 130);
  soundFX.play('fanfare');
});

// =====================================================================
// PLAYABLE GAME TESTBED (MARIO PLATFORMER & SUBWAY 3-LANE RUNNER)
// =====================================================================
let gameMode = 'off'; // 'off' | 'platformer' | 'runner'
let gameScore = 0;
let runnerLane = 0; // -1, 0, 1
let runnerAction = null; // { kind: 'jump'|'flip'|'slide', timer: 0, dur: 0.9 }
let platX = 0;
let platY = 0;
let platVy = 0;
let platAirJumps = 0;
let platSlideTimer = 0;
let platFacing = Math.PI * 0.5;
const keysHeld = new Set();

const gameHudPill = document.getElementById('game-hud-pill');
const gameHudMode = document.getElementById('game-hud-mode');
const gameHudScore = document.getElementById('game-hud-score');

function setGameTestMode(nextMode = 'off') {
  if (gameMode === nextMode) return;
  gameMode = nextMode;
  document.querySelectorAll('#game-mode-row .chip-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.gamemode === nextMode);
  });

  if (nextMode === 'off') {
    if (gameHudPill) gameHudPill.hidden = true;
    arcadeTrackGroup.visible = false;
    collectibleGroup.visible = false;
    animator.resetStageTransform();
    setActiveAnimationState('heroBat');
    lerpCameraTo(CAM_PRESETS.hero.pos, CAM_PRESETS.hero.target);
  } else {
    director.stop();
    gameScore = 0;
    if (gameHudScore) gameHudScore.textContent = 'Stars: 0';
    if (gameHudPill) gameHudPill.hidden = false;
    collectibleGroup.visible = true;
    collectibleStars.forEach((s) => {
      s.visible = true;
      s.userData.cooldown = 0;
    });

    if (nextMode === 'runner') {
      if (gameHudMode) gameHudMode.textContent = 'Subway Runner';
      arcadeTrackGroup.visible = true;
      runnerLane = 0;
      runnerAction = null;
      animator.setStageTransform(0, 0, Math.PI);
      setActiveAnimationState('run');
      lerpCameraTo([0, 2.35, -4.35], [0, 1.35, 0.8]);
      showQuip('Use ←/→ Lanes · Space Jump · ↓ Slide!');
    } else {
      if (gameHudMode) gameHudMode.textContent = 'Mario Platformer';
      arcadeTrackGroup.visible = false;
      platX = 0;
      platY = 0;
      platVy = 0;
      platAirJumps = 0;
      platSlideTimer = 0;
      platFacing = Math.PI * 0.5;
      animator.setStageTransform(0, 0, platFacing);
      setActiveAnimationState('idle');
      lerpCameraTo([0.2, 1.75, 6.2], [0, 1.35, 0]);
      showQuip('Use ←/→ Run · Space Jump (2× Flip) · ↓ Slide!');
    }
  }
}

document.querySelectorAll('#game-mode-row .chip-btn').forEach((btn) => {
  btn.addEventListener('click', () => setGameTestMode(btn.dataset.gamemode || 'off'));
});
document.getElementById('btn-exit-game-hud')?.addEventListener('click', () => setGameTestMode('off'));

window.addEventListener('keydown', (e) => {
  if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;
  const k = e.key.toLowerCase();

  if (k === 'h' && gameMode === 'off') {
    toggleHudPanel();
    return;
  }
  if (k === 'escape' && gameMode !== 'off') {
    setGameTestMode('off');
    return;
  }
  if (k === 'g') {
    const kind = rig.eyewearMode !== 'none' ? rig.eyewearMode : 'shades';
    const nextPose = rig.eyewearMode === 'none' || rig.eyewearPose === 'head' ? 'eyes' : 'head';
    animator.triggerEyewearGesture({ eyewear: kind, targetPose: nextPose });
    setTimeout(syncStyleChips, 960);
    return;
  }

  if (gameMode === 'off') return;
  if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
    e.preventDefault();
  }
  keysHeld.add(k);

  if (gameMode === 'runner') {
    if ((k === 'arrowleft' || k === 'a') && runnerLane < 1) {
      runnerLane++;
      animator.laneBank = -0.32;
    } else if ((k === 'arrowright' || k === 'd') && runnerLane > -1) {
      runnerLane--;
      animator.laneBank = 0.32;
    } else if (k === ' ' || k === 'arrowup' || k === 'w') {
      const doubleJump = runnerAction && runnerAction.kind === 'jump';
      runnerAction = { kind: doubleJump ? 'flip' : 'jump', timer: 0, dur: doubleJump ? 1.05 : 0.92 };
      setActiveAnimationState(doubleJump ? 'flip' : 'jump');
      soundFX.play(doubleJump ? 'flip' : 'jump');
    } else if (k === 'arrowdown' || k === 's') {
      runnerAction = { kind: 'slide', timer: 0, dur: 0.78 };
      setActiveAnimationState('slide');
      soundFX.play('flip');
    }
  } else if (gameMode === 'platformer') {
    if (k === ' ' || k === 'arrowup' || k === 'w') {
      if (platY <= 0.01) {
        platVy = 5.4;
        platAirJumps = 1;
        setActiveAnimationState('jump');
        soundFX.play('jump');
      } else if (platAirJumps > 0) {
        platAirJumps = 0;
        platVy = 4.9;
        setActiveAnimationState('flip');
        soundFX.play('flip');
      }
    } else if (k === 'arrowdown' || k === 's') {
      platSlideTimer = 0.65;
      setActiveAnimationState('slide');
      soundFX.play('flip');
    }
  }
});

window.addEventListener('keyup', (e) => {
  keysHeld.delete(e.key.toLowerCase());
});

function updateGameTestbed(dt) {
  if (gameMode === 'off') return;

  // Spin & check collectible golden stars
  collectibleStars.forEach((star) => {
    if (star.userData.cooldown > 0) {
      star.userData.cooldown -= dt;
      if (star.userData.cooldown <= 0) star.visible = true;
      return;
    }
    star.rotation.y += dt * 2.8;
    star.position.y = star.userData.baseY + Math.sin(animator.time * 3.5 + star.userData.baseX) * 0.10;
    const dx = rig.root.position.x - star.position.x;
    const dy = (rig.pelvis.position.y + (gameMode === 'platformer' ? platY : 0)) - star.position.y;
    if (Math.hypot(dx, dy) < 0.75) {
      star.visible = false;
      star.userData.cooldown = 2.6;
      gameScore += 1;
      if (gameHudScore) gameHudScore.textContent = `Stars: ${gameScore}`;
      soundFX.play('correct');
      confetti.burst([star.position.x, star.position.y + 0.3, 0], 45);
    }
  });

  if (gameMode === 'runner') {
    const laneX = runnerLane * 1.1;
    animator.setStageTransform(laneX, 0, Math.PI);
    if (runnerAction) {
      runnerAction.timer += dt;
      if (runnerAction.timer >= runnerAction.dur) {
        runnerAction = null;
        setActiveAnimationState('run');
      }
    }
  } else if (gameMode === 'platformer') {
    const left = keysHeld.has('arrowleft') || keysHeld.has('a');
    const right = keysHeld.has('arrowright') || keysHeld.has('d');
    const dir = (right ? 1 : 0) - (left ? 1 : 0);
    if (dir !== 0) {
      platX = Math.max(-1.62, Math.min(1.62, platX + dir * 2.55 * dt));
      platFacing = dir > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
    }
    if (platSlideTimer > 0) {
      platSlideTimer -= dt;
    }
    if (platY > 0 || platVy > 0) {
      platVy -= 14.5 * dt;
      platY = Math.max(0, platY + platVy * dt);
      if (platY === 0) {
        platVy = 0;
        dust.emit([platX, 0.04, 0], 7, 1.1);
        animator.squashSpring.impulse(-0.65);
      }
    }
    animator.setStageTransform(platX, 0, platFacing);

    if (platY <= 0.01 && platSlideTimer <= 0) {
      const targetState = dir !== 0 ? 'run' : 'idle';
      if (animator.state !== targetState) setActiveAnimationState(targetState);
    }
  }
}

// =====================================================================
// PRODUCTION EXPORTS: GAME-READY .GLB, HD PNG SNAPSHOT & CODE TEMPLATES
// =====================================================================
let activeCodeTpl = 'webcomponent';

function buildIntegrationSnippet(tpl) {
  const cfg = rig.getDesignConfig();
  if (tpl === 'platformer') {
    return `// Mario Bros Style Side-Scrolling Platformer (Three.js)
import { MiliRig } from './MiliCharacter.js';
import { MiliAnimator } from './MiliAnimator.js';

const mili = new MiliRig();
mili.applyDesignConfig(${JSON.stringify(cfg)});
scene.add(mili.root);
const anim = new MiliAnimator(mili);

// Inside your platformer update(dt):
if (!onGround && doubleJumped) anim.setState('flip');
else if (!onGround) anim.setState('jump');
else if (crouching) anim.setState('slide');
else if (Math.abs(vx) > 0.1) anim.setState('run');
else anim.setState('idle');
mili.root.rotation.y = vx >= 0 ? Math.PI / 2 : -Math.PI / 2;
anim.update(dt);`;
  }
  if (tpl === 'runner') {
    return `// Subway Surfers 3-Lane Endless Runner (Three.js)
import { MiliRig } from './MiliCharacter.js';
import { MiliAnimator } from './MiliAnimator.js';

const mili = new MiliRig();
mili.applyDesignConfig(${JSON.stringify(cfg)});
mili.root.rotation.y = Math.PI; // face down the track
scene.add(mili.root);
const anim = new MiliAnimator(mili);
anim.setState('run');

function switchLane(dir) {
  targetLane = Math.max(-1, Math.min(1, targetLane + dir));
  anim.laneBank = -dir * 0.34;
}
function jump() { anim.setState('jump'); }
function flip() { anim.setState('flip'); }
function slide() { anim.setState('slide'); }`;
  }
  if (tpl === 'gltf') {
    return `// Unity / Godot / Three.js GLTFLoader with Exported .GLB
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

new GLTFLoader().load('/mili-game-character.glb', (gltf) => {
  scene.add(gltf.scene);
  const mixer = new THREE.AnimationMixer(gltf.scene);
  const clips = Object.fromEntries(gltf.animations.map((c) => [c.name, mixer.clipAction(c)]));
  // Available clips: idle, walk, run, jump, slide, flip, backflip, spin, swing, celebrate, win
  clips.run.play();
});`;
  }
  const attrs = [
    `state="${animator.state}"`,
    cfg.headwear !== 'cap' ? `headwear="${cfg.headwear}"` : '',
    cfg.eyewear !== 'none' ? `eyewear="${cfg.eyewear}"` : '',
    cfg.eyewear !== 'none' && cfg.eyewearPose === 'head' ? `eyewear-pose="head"` : '',
    cfg.neckwear !== 'none' ? `neckwear="${cfg.neckwear}"` : '',
    cfg.prop !== 'bat' ? `prop="${cfg.prop}"` : '',
    cfg.colorPreset !== 'classic' ? `color-preset="${cfg.colorPreset}"` : '',
    cfg.tzitzis ? 'tzitzis' : '',
  ]
    .filter(Boolean)
    .join(' ');
  return `<!-- Drop customized Mili 3D anywhere -->
<script type="module" src="/MiliWebComponent.js"></script>
<mili-mascot id="mili" ${attrs} transparent track-cursor style="width:320px;height:380px;"></mili-mascot>
<script>
  const mili = document.getElementById('mili');
  // mili.react('run' | 'jump' | 'slide' | 'flip' | 'win' | 'celebrate');
  // mili.putOnShades();  mili.shadesOnHead();  mili.command('walk around and do a flip');
</script>`;
}

function updateIntegrationCodePreview() {
  const pre = document.getElementById('integration-code-preview');
  if (pre) pre.textContent = buildIntegrationSnippet(activeCodeTpl);
}

document.querySelectorAll('#code-template-row .chip-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    activeCodeTpl = btn.dataset.tpl || 'webcomponent';
    document.querySelectorAll('#code-template-row .chip-btn').forEach((b) => b.classList.toggle('active', b === btn));
    updateIntegrationCodePreview();
  });
});

updateIntegrationCodePreview();

const exportBtn = document.getElementById('btn-export-glb');
const exportLabel = `Export Game-Ready .GLB (All ${ANIMATION_STATES.length} Clips)`;
if (exportBtn) exportBtn.textContent = exportLabel;
exportBtn?.addEventListener('click', () => {
  exportBtn.disabled = true;
  exportBtn.textContent = `Baking ${ANIMATION_STATES.length} Animations...`;

  setTimeout(() => {
    const prevState = animator.state;
    const restoreCosmetics = rig.prepareForCleanExport();
    const clips = bakeMiliAnimationClips(rig, 30);
    const exporter = new GLTFExporter();
    exporter.parse(
      rig.root,
      (result) => {
        restoreCosmetics();
        const blob = new Blob([result], { type: 'model/gltf-binary' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'mili-game-character.glb';
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);

        rig.bat.scale.setScalar(1);
        animator.setState(prevState);
        exportBtn.disabled = false;
        exportBtn.textContent = exportLabel;
        showQuip('Exported clean mili-game-character.glb!');
      },
      (err) => {
        console.error(err);
        restoreCosmetics();
        exportBtn.disabled = false;
        exportBtn.textContent = exportLabel;
      },
      { binary: true, animations: clips }
    );
  }, 30);
});

document.getElementById('btn-snapshot-png')?.addEventListener('click', () => {
  renderer.render(scene, camera);
  canvas.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mili-${animator.state}.png`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showQuip('HD PNG Snapshot downloaded!');
  }, 'image/png');
});

document.getElementById('btn-copy-config')?.addEventListener('click', async () => {
  const json = JSON.stringify(rig.getDesignConfig(), null, 2);
  try {
    await navigator.clipboard.writeText(json);
    showQuip('Character Preset JSON copied!');
  } catch {
    console.log(json);
    showQuip('Preset JSON logged to console!');
  }
});

document.getElementById('btn-copy-embed')?.addEventListener('click', async () => {
  const code = buildIntegrationSnippet(activeCodeTpl);
  try {
    await navigator.clipboard.writeText(code);
    showQuip('Integration code copied!');
  } catch {
    console.log(code);
    showQuip('Code logged to console!');
  }
});

// =====================================================================
// MAIN RENDER LOOP (with software-WebGL pacing guard)
// =====================================================================
const clock = new THREE.Clock();
function afterDraw(cb) {
  const gl = renderer.getContext();
  const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  if (!sync) {
    setTimeout(cb, 80);
    return;
  }
  gl.flush();
  const poll = () => {
    const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
    if (state === gl.UNSIGNALED) {
      setTimeout(poll, 5);
    } else {
      gl.deleteSync(sync);
      setTimeout(cb, 80);
    }
  };
  setTimeout(poll, 5);
}

function animate() {
  const dt = clock.getDelta();

  if (camLerp) {
    const lam = 7.5;
    camera.position.x = THREE.MathUtils.damp(camera.position.x, camLerp.pos.x, lam, dt);
    camera.position.y = THREE.MathUtils.damp(camera.position.y, camLerp.pos.y, lam, dt);
    camera.position.z = THREE.MathUtils.damp(camera.position.z, camLerp.pos.z, lam, dt);
    controls.target.x = THREE.MathUtils.damp(controls.target.x, camLerp.target.x, lam, dt);
    controls.target.y = THREE.MathUtils.damp(controls.target.y, camLerp.target.y, lam, dt);
    controls.target.z = THREE.MathUtils.damp(controls.target.z, camLerp.target.z, lam, dt);
    if (camera.position.distanceTo(camLerp.pos) < 0.015) {
      camera.position.copy(camLerp.pos);
      controls.target.copy(camLerp.target);
      camLerp = null;
    }
  }

  updateGameTestbed(dt);
  director.update(dt);
  const sync = voiceEngine.update(dt);
  animator.setAudioLipSync(sync.level, sync.vowelOpen, sync.energyPeak, sync.active);
  animator.update(dt);
  if (gameMode === 'platformer' && platY > 0) {
    rig.root.position.y = platY;
  }
  confetti.update(dt);
  dust.update(dt);

  // Dynamic ground contact shadow follows Mili across the stage!
  contactShadow.position.x = rig.root.position.x;
  contactShadow.position.z = rig.root.position.z;
  const pelvisLift = Math.max(0, (rig.pelvis.position.y + rig.root.position.y) - 0.84);
  const shadowScale = Math.max(0.50, 1.0 - pelvisLift * 0.40);
  contactShadow.scale.setScalar(shadowScale);
  contactShadow.material.opacity = Math.max(0.22, 0.85 - pelvisLift * 0.42);

  controls.update();
  renderer.render(scene, camera);

  if (isSoftwareGl) {
    afterDraw(animate);
  } else {
    requestAnimationFrame(animate);
  }
}
animate();

window.miliStudio = {
  rig,
  animator,
  voiceEngine,
  director,
  confetti,
  soundFX,
  setState: setActiveAnimationState,
  command: executeCommandString,
  setGameTestMode,
  poke: () => animator.triggerPoke(),
};
