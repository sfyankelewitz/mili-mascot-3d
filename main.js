import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { MiliRig } from './mili/MiliCharacter.js';
import { ANIMATION_STATES, MiliAnimator } from './mili/MiliAnimator.js';
import { bakeMiliAnimationClips } from './mili/bakeClips.js';

const canvas = document.getElementById('mili-canvas');
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  alpha: true,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
pmrem.dispose();

const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 60);
camera.position.set(1.25, 1.82, 5.75);

const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.dampingFactor = 0.07;
controls.target.set(0, 1.38, 0);
controls.minDistance = 2.0;
controls.maxDistance = 8.5;
controls.maxPolarAngle = Math.PI * 0.54;

// Studio / Stadium Three-Point Lighting
const hemiLight = new THREE.HemisphereLight(0xdceaff, 0x101c36, 0.72);
scene.add(hemiLight);

const keyLight = new THREE.DirectionalLight(0xfff5e4, 1.75);
keyLight.position.set(3.2, 5.2, 4.4);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(2048, 2048);
keyLight.shadow.camera.near = 1;
keyLight.shadow.camera.far = 14;
keyLight.shadow.camera.left = -3;
keyLight.shadow.camera.right = 3;
keyLight.shadow.camera.top = 3.5;
keyLight.shadow.camera.bottom = -1;
keyLight.shadow.bias = -0.0005;
scene.add(keyLight);

// Cool electric blue stadium rim light (inspired by Hero concept image!)
const rimLightL = new THREE.DirectionalLight(0x38bdf8, 1.45);
rimLightL.position.set(-3.8, 3.0, -3.2);
scene.add(rimLightL);

const rimLightR = new THREE.DirectionalLight(0xfbbf24, 0.65);
rimLightR.position.set(3.5, 2.2, -3.5);
scene.add(rimLightR);

// Stadium floor disc + subtle neon ring
const stageGroup = new THREE.Group();
scene.add(stageGroup);

const floorMesh = new THREE.Mesh(
  new THREE.CircleGeometry(4.2, 64),
  new THREE.MeshStandardMaterial({
    color: 0x091631,
    roughness: 0.48,
    metalness: 0.25,
  })
);
floorMesh.rotation.x = -Math.PI * 0.5;
floorMesh.receiveShadow = true;
stageGroup.add(floorMesh);

const neonRing = new THREE.Mesh(
  new THREE.TorusGeometry(2.15, 0.02, 12, 96),
  new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
);
neonRing.rotation.x = Math.PI * 0.5;
neonRing.position.y = 0.008;
stageGroup.add(neonRing);

const shadowOnlyFloor = new THREE.Mesh(
  new THREE.PlaneGeometry(8, 8),
  new THREE.ShadowMaterial({ opacity: 0.35 })
);
shadowOnlyFloor.rotation.x = -Math.PI * 0.5;
shadowOnlyFloor.receiveShadow = true;
shadowOnlyFloor.visible = false;
scene.add(shadowOnlyFloor);

// Build Mili 3D Rig & Animator
const rig = new MiliRig();
scene.add(rig.root);
const animator = new MiliAnimator(rig);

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
  'Ready to crush some מילים! 💥',
  'Home run word! ⚾',
  'Let’s gooo! 🔥',
  'Wait... you sure about that letter? 🤨',
  'Easy W. 🏆',
];
let quipTimer = null;
const quipBubble = document.getElementById('quip-bubble');

function showQuip(text) {
  quipBubble.textContent = text;
  quipBubble.classList.add('visible');
  clearTimeout(quipTimer);
  quipTimer = setTimeout(() => quipBubble.classList.remove('visible'), 2200);
}

canvas.addEventListener('pointerup', (e) => {
  const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
  if (dist > 6) return; // ignore orbit drags

  const rect = canvas.getBoundingClientRect();
  pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  pointerNdc.y = -(((e.clientY - rect.top) / rect.height) * 2 - 1);

  raycaster.setFromCamera(pointerNdc, camera);
  const hits = raycaster.intersectObject(rig.root, true);
  if (hits.length > 0) {
    animator.triggerPoke();
    const quip = QUIPS[Math.floor(Math.random() * QUIPS.length)];
    showQuip(quip);
  }
});

// Populate Animation Buttons
const animGrid = document.getElementById('anim-grid');
ANIMATION_STATES.forEach((st) => {
  const btn = document.createElement('button');
  btn.className = `state-btn${st.id === animator.state ? ' active' : ''}`;
  btn.dataset.state = st.id;
  btn.innerHTML = `<strong>${st.label}</strong><span>${st.description}</span>`;
  btn.addEventListener('click', () => {
    animator.setState(st.id);
    document.querySelectorAll('.state-btn').forEach((b) => b.classList.toggle('active', b === btn));
  });
  animGrid.appendChild(btn);
});

// Expression Override Chips
document.querySelectorAll('#expr-row .chip-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const expr = btn.dataset.expr || null;
    animator.setExpressionOverride(expr);
    document.querySelectorAll('#expr-row .chip-btn').forEach((b) => b.classList.toggle('active', b === btn));
  });
});

// Camera Preset Buttons
const CAM_PRESETS = {
  hero: { pos: [1.25, 1.82, 5.75], target: [0, 1.38, 0] },
  front: { pos: [0, 1.68, 5.65], target: [0, 1.38, 0] },
  side: { pos: [5.2, 1.62, 0.15], target: [0, 1.38, 0] },
  back: { pos: [0, 1.72, -5.55], target: [0, 1.38, 0] },
  face: { pos: [0.32, 1.88, 2.55], target: [0, 1.72, 0.35] },
};

let camLerp = null;
document.querySelectorAll('.cam-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const p = CAM_PRESETS[btn.dataset.cam];
    if (!p) return;
    camLerp = {
      pos: new THREE.Vector3(...p.pos),
      target: new THREE.Vector3(...p.target),
    };
    document.querySelectorAll('.cam-btn').forEach((b) => b.classList.toggle('active', b === btn));
  });
});

// Headwear & Tzitzis Controls
document.querySelectorAll('#headwear-row .chip-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const mode = btn.dataset.headwear || 'cap';
    rig.setHeadwear(mode);
    document.querySelectorAll('#headwear-row .chip-btn').forEach((b) => b.classList.toggle('active', b === btn));
  });
});

document.getElementById('toggle-tzitzis').addEventListener('change', (e) => {
  rig.setTzitzis(e.target.checked);
});

// Optional URL preset params (e.g. ?headwear=yarmulka&tzitzis=1&state=idle)
const urlParams = new URLSearchParams(window.location.search);
if (urlParams.get('headwear')) {
  const hw = urlParams.get('headwear');
  rig.setHeadwear(hw);
  document.querySelectorAll('#headwear-row .chip-btn').forEach((b) => b.classList.toggle('active', b.dataset.headwear === hw));
}
if (urlParams.get('tzitzis') === '1') {
  rig.setTzitzis(true);
  document.getElementById('toggle-tzitzis').checked = true;
}
if (urlParams.get('state')) {
  const st = urlParams.get('state');
  animator.setState(st);
  document.querySelectorAll('.state-btn').forEach((b) => b.classList.toggle('active', b.dataset.state === st));
}

// Toggles
document.getElementById('toggle-cursor').addEventListener('change', (e) => {
  animator.followCursor = e.target.checked;
});

document.getElementById('toggle-bat').addEventListener('change', (e) => {
  animator.showBat = e.target.checked;
});

document.getElementById('toggle-rotate').addEventListener('change', (e) => {
  controls.autoRotate = e.target.checked;
  controls.autoRotateSpeed = 2.2;
});

document.getElementById('toggle-transparent').addEventListener('change', (e) => {
  const on = e.target.checked;
  document.body.classList.toggle('transparent-preview', on);
  stageGroup.visible = !on;
  shadowOnlyFloor.visible = on;
});

// Export Animated .GLB
const exportBtn = document.getElementById('btn-export-glb');
exportBtn.addEventListener('click', () => {
  exportBtn.disabled = true;
  exportBtn.textContent = 'Baking 10 Animations...';

  setTimeout(() => {
    const prevState = animator.state;
    const clips = bakeMiliAnimationClips(rig, 30);
    const exporter = new GLTFExporter();
    exporter.parse(
      rig.root,
      (result) => {
        const blob = new Blob([result], { type: 'model/gltf-binary' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'mili-game-character.glb';
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);

        // Restore live animator state cleanly
        rig.bat.scale.setScalar(1);
        animator.setState(prevState);
        exportBtn.disabled = false;
        exportBtn.textContent = '⬇ Export Animated .GLB (All 10 Clips)';
        showQuip('Exported mili-game-character.glb! 🎉');
      },
      (err) => {
        console.error(err);
        exportBtn.disabled = false;
        exportBtn.textContent = '⬇ Export Animated .GLB (All 10 Clips)';
      },
      { binary: true, animations: clips }
    );
  }, 30);
});

// Copy <mili-mascot> Embed Code
const copyBtn = document.getElementById('btn-copy-embed');
copyBtn.addEventListener('click', async () => {
  const hw = rig.headwearMode !== 'cap' ? ` headwear="${rig.headwearMode}"` : '';
  const tz = rig.tzitzisEnabled ? ' tzitzis' : '';
  const snippet = `<!-- Drop Mili 3D anywhere on milimgames.com -->
<script type="module" src="/mili/MiliWebComponent.js"></script>
<mili-mascot id="mili" state="${animator.state}"${hw}${tz} transparent track-cursor style="width:320px;height:380px;"></mili-mascot>
<script>
  const mili = document.getElementById('mili');
  // Trigger game reactions: 'win' | 'homerun' | 'wrong' | 'hello' | 'think' | 'run' | 'jump'
  // mili.react('win');
</script>`;
  try {
    await navigator.clipboard.writeText(snippet);
    showQuip('Embed snippet copied! 📋');
  } catch {
    console.log(snippet);
    showQuip('Snippet logged to console!');
  }
});

// Main Render Loop
const clock = new THREE.Clock();
function animate() {
  requestAnimationFrame(animate);
  const dt = clock.getDelta();

  if (camLerp) {
    camera.position.lerp(camLerp.pos, 0.12);
    controls.target.lerp(camLerp.target, 0.12);
    if (camera.position.distanceTo(camLerp.pos) < 0.02) {
      camLerp = null;
    }
  }

  animator.update(dt);
  controls.update();
  renderer.render(scene, camera);
}
animate();
