import * as THREE from 'three';

const RING_VERTS = 8;
const SEGMENTS = 28;
const STRAP_U_COORDS = [0.1, 0.9, 1.0, 1.0, 0.9, 0.1, 0.0, 0.0];

// Pre-allocated math helpers for zero GC in the render loop
const _upVec = new THREE.Vector3();
const _normal = new THREE.Vector3();
const _binormal = new THREE.Vector3();
const _tangent = new THREE.Vector3();
const _pt = new THREE.Vector3();
const _sliderOut = new THREE.Vector3();
const _sliderRight = new THREE.Vector3();
const _sliderNormal = new THREE.Vector3();
const _negTan = new THREE.Vector3();
const _basis = new THREE.Matrix4();

/**
 * Damped harmonic spring solver (Hooke's law + viscous damping + mass)
 * with substepping and dt clamping (max 0.05s) for frame-rate-independent stability.
 */
export class DampedHarmonicSpring {
  constructor({ stiffness = 180, damping = 13, mass = 1.0, initial = 0 } = {}) {
    this.stiffness = stiffness;
    this.damping = damping;
    this.mass = Math.max(0.05, mass);
    this.value = initial;
    this.velocity = 0;
    this.target = initial;
  }

  impulse(deltaVelocity) {
    this.velocity += deltaVelocity / this.mass;
  }

  step(rawDt, target = this.target) {
    const dt = Math.min(Math.max(rawDt, 0), 0.05);
    this.target = target;
    if (dt === 0) return this.value;

    const substeps = 2;
    const h = dt / substeps;
    for (let i = 0; i < substeps; i++) {
      const displacement = this.value - this.target;
      const springForce = -this.stiffness * displacement;
      const dampingForce = -this.damping * this.velocity;
      const accel = (springForce + dampingForce) / this.mass;
      this.velocity += accel * h;
      this.value += this.velocity * h;
    }
    return this.value;
  }
}

/**
 * Generates an 8-point rounded-rectangle cross-section profile (width W, thickness T).
 */
function buildStrapProfile(halfW = 0.044, halfT = 0.013) {
  const bevel = halfT * 0.65;
  return [
    [-halfW + bevel, halfT],
    [halfW - bevel, halfT],
    [halfW, halfT * 0.4],
    [halfW, -halfT * 0.4],
    [halfW - bevel, -halfT],
    [-halfW + bevel, -halfT],
    [-halfW, -halfT * 0.4],
    [-halfW, halfT * 0.4],
  ];
}

/**
 * Creates metallic gold suspender hardware:
 * - Sliding adjustment buckle frame
 * - Waistband alligator clip
 * - Shoulder D-ring / rivet anchor
 */
function createGoldHardware(goldMat) {
  // 1. Sliding adjustment buckle frame
  const slider = new THREE.Group();
  slider.name = 'GoldAdjustSlider';

  const frameOuterW = 0.11;
  const frameOuterH = 0.072;
  const barThick = 0.014;
  const depth = 0.036;

  const topBar = new THREE.Mesh(new THREE.BoxGeometry(frameOuterW, barThick, depth), goldMat);
  topBar.position.y = frameOuterH * 0.5 - barThick * 0.5;

  const botBar = new THREE.Mesh(new THREE.BoxGeometry(frameOuterW, barThick, depth), goldMat);
  botBar.position.y = -frameOuterH * 0.5 + barThick * 0.5;

  const midBar = new THREE.Mesh(new THREE.BoxGeometry(frameOuterW * 0.96, barThick * 0.85, depth * 0.88), goldMat);

  const leftPost = new THREE.Mesh(new THREE.BoxGeometry(barThick, frameOuterH, depth), goldMat);
  leftPost.position.x = -frameOuterW * 0.5 + barThick * 0.5;

  const rightPost = new THREE.Mesh(new THREE.BoxGeometry(barThick, frameOuterH, depth), goldMat);
  rightPost.position.x = frameOuterW * 0.5 - barThick * 0.5;

  [topBar, botBar, midBar, leftPost, rightPost].forEach((m) => {
    m.castShadow = true;
    slider.add(m);
  });

  // 2. Waistband alligator clip
  const clip = new THREE.Group();
  clip.name = 'GoldWaistClip';

  const clipBody = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.072, 0.042), goldMat);
  clipBody.castShadow = true;
  const clipLatch = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.024, 0.048), goldMat);
  clipLatch.position.y = -0.01;
  const clipLoop = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.01, 8, 18), goldMat);
  clipLoop.position.y = 0.04;
  clipLoop.scale.set(1.25, 0.7, 0.7);
  clip.add(clipBody, clipLatch, clipLoop);

  // 3. Shoulder anchor loop/stud
  const shoulderAnchor = new THREE.Group();
  shoulderAnchor.name = 'GoldShoulderAnchor';
  const studPlate = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.04, 0.018, 16), goldMat);
  studPlate.rotation.x = Math.PI * 0.5;
  studPlate.castShadow = true;
  const studRing = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.008, 8, 16), goldMat);
  studRing.position.z = 0.012;
  shoulderAnchor.add(studPlate, studRing);

  return { slider, clip, shoulderAnchor };
}

/**
 * Dynamic stretchy 3D suspender strap system for both sides (Left & Right).
 * Anchored from shoulder attachment points to front & back waistband clips via
 * CatmullRomCurve3 control points and metallic buckle meshes.
 */
export class SuspenderSystem {
  constructor({ bodyRx, bodyRy, bodyRz, strapMat, goldMat }) {
    this.bodyRx = bodyRx;
    this.bodyRy = bodyRy;
    this.bodyRz = bodyRz;

    this.group = new THREE.Group();
    this.group.name = 'SuspendersGroup';

    this.profile = buildStrapProfile(0.043, 0.013);
    this.sides = {};

    [-1, 1].forEach((sign) => {
      const sideKey = sign === -1 ? 'L' : 'R';
      const sideGroup = new THREE.Group();
      sideGroup.name = `Suspender${sideKey}`;
      this.group.add(sideGroup);

      // Front elastic strap dynamic BufferGeometry
      const vertCount = (SEGMENTS + 1) * RING_VERTS;
      const positions = new Float32Array(vertCount * 3);
      const uvs = new Float32Array(vertCount * 2);
      const indices = [];

      for (let i = 0; i <= SEGMENTS; i++) {
        const v = i / SEGMENTS;
        for (let j = 0; j < RING_VERTS; j++) {
          const idx = i * RING_VERTS + j;
          uvs[idx * 2] = STRAP_U_COORDS[j];
          uvs[idx * 2 + 1] = v;
        }
      }

      for (let i = 0; i < SEGMENTS; i++) {
        for (let j = 0; j < RING_VERTS; j++) {
          const nextJ = (j + 1) % RING_VERTS;
          const a = i * RING_VERTS + j;
          const b = i * RING_VERTS + nextJ;
          const c = (i + 1) * RING_VERTS + nextJ;
          const d = (i + 1) * RING_VERTS + j;
          indices.push(a, b, c, a, c, d);
        }
      }

      const geom = new THREE.BufferGeometry();
      geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geom.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
      geom.setIndex(indices);

      const frontMesh = new THREE.Mesh(geom, strapMat);
      frontMesh.name = `SuspenderStrapFront${sideKey}`;
      frontMesh.castShadow = true;
      frontMesh.receiveShadow = true;
      sideGroup.add(frontMesh);

      // Back strap curving cleanly over the shoulder and down the rear dome to the back waistband clip
      const backMesh = this._buildBackStrap(sign, strapMat);
      sideGroup.add(backMesh);

      // Gold adjustment buckle, front waist clip, back waist clip, and shoulder anchor
      const hw = createGoldHardware(goldMat);
      hw.clip.position.set(sign * 0.38, -0.71, 0.24);
      hw.clip.rotation.set(-0.35, sign * 0.36, -sign * 0.22);
      sideGroup.add(hw.slider, hw.clip);

      const shoulderPos = this._projectSurf(sign * 0.43, 0.49, 0.028, 1);
      hw.shoulderAnchor.position.copy(shoulderPos);
      hw.shoulderAnchor.lookAt(shoulderPos.x * 1.4, shoulderPos.y * 1.35, shoulderPos.z * 2.2);
      sideGroup.add(hw.shoulderAnchor);

      const backClip = createGoldHardware(goldMat).clip;
      backClip.position.set(sign * 0.34, -0.70, -0.32);
      backClip.rotation.set(0.35, -sign * 0.32, -sign * 0.18);
      sideGroup.add(backClip);

      // Pre-allocate CatmullRomCurve3 control points so update() allocates zero objects
      const controlPoints = [
        new THREE.Vector3(),
        new THREE.Vector3(),
        new THREE.Vector3(),
        new THREE.Vector3(),
        new THREE.Vector3(),
      ];
      const curve = new THREE.CatmullRomCurve3(controlPoints, false, 'catmullrom', 0.45);

      this.sides[sideKey] = {
        sign,
        geom,
        frontMesh,
        slider: hw.slider,
        clip: hw.clip,
        shoulderAnchor: hw.shoulderAnchor,
        controlPoints,
        curve,
        thumbTargetLocal: new THREE.Vector3(sign * 0.43, 0.02, 0.56),
      };
    });

    // Initialize rest pose geometry
    this.update(0, 0, 0, 0);
  }

  _projectSurf(x, y, clearance = 0.035, zSign = 1, out = new THREE.Vector3()) {
    const nx = x / this.bodyRx;
    const ny = y / this.bodyRy;
    const inside = Math.max(0.03, 1 - nx * nx - ny * ny);
    const z = zSign * (this.bodyRz * Math.sqrt(inside) + clearance);
    return out.set(x, y, z);
  }

  _buildBackStrap(sign, strapMat) {
    // Curves from front shoulder anchor over top shoulder crest and down the back to back waist clip
    const backPts = [
      this._projectSurf(sign * 0.43, 0.51, 0.024, 1),
      this._projectSurf(sign * 0.44, 0.63, 0.032, 0.25),
      this._projectSurf(sign * 0.43, 0.61, 0.034, -1),
      this._projectSurf(sign * 0.41, 0.32, 0.032, -1),
      this._projectSurf(sign * 0.38, -0.08, 0.032, -1),
      this._projectSurf(sign * 0.35, -0.45, 0.030, -1),
      new THREE.Vector3(sign * 0.34, -0.70, -0.32),
    ];
    const curve = new THREE.CatmullRomCurve3(backPts);
    const tube = new THREE.TubeGeometry(curve, 28, 0.028, 8, false);
    tube.scale(1.18, 1, 0.52);
    const mesh = new THREE.Mesh(tube, strapMat);
    mesh.name = `SuspenderStrapBack${sign === -1 ? 'L' : 'R'}`;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  /**
   * Updates both elastic front straps.
   * pullL / pullR: outward bow & elastic stretch magnitude (can be negative slightly when taut, positive when bowing/pulled).
   * bounceY: vertical secondary follow-through sag/lift.
   * swayX: lateral inertia sway.
   */
  update(pullL = 0, pullR = 0, bounceY = 0, swayX = 0) {
    this._updateSide('L', pullL, bounceY, swayX);
    this._updateSide('R', pullR, bounceY, swayX);
  }

  _updateSide(sideKey, pullAmt, bounceY, swayX) {
    const side = this.sides[sideKey];
    const s = side.sign;
    const [p0, p1, p2, p3, p4] = side.controlPoints;

    // Anchor points: shoulder attachment -> upper chest -> mid bow -> lower chest/buckle -> waist clip
    this._projectSurf(s * 0.43, 0.51, 0.028, 1, p0);
    this._projectSurf(s * 0.435, 0.28, 0.042 + Math.max(0, pullAmt) * 0.055, 1, p1);
    p1.x += swayX * 0.015;
    p1.y += bounceY * 0.02;

    // Middle elastic bow point: clears eye/mouth/Mem cleanly between ±0.34 and ±0.52
    const bowZ = Math.max(-0.02, pullAmt * 0.28 + Math.max(0, bounceY) * 0.04);
    const bowX = s * (pullAmt * 0.075) + swayX * 0.05;
    this._projectSurf(s * 0.43, 0.0, 0.056, 1, p2);
    p2.x += bowX;
    p2.z += bowZ;
    p2.y += bounceY * 0.05 - Math.max(0, pullAmt) * 0.025;

    // Lower chest & gold adjuster buckle region
    this._projectSurf(s * 0.41, -0.34, 0.046 + Math.max(0, pullAmt) * 0.09, 1, p3);
    p3.x += bowX * 0.45;
    p3.y += bounceY * 0.025;

    p4.set(s * 0.38, -0.71, 0.24);

    // Save thumb hook target right behind the stretched strap
    side.thumbTargetLocal.copy(p2);
    side.thumbTargetLocal.z -= 0.022;

    const curve = side.curve;
    const posAttr = side.geom.attributes.position;
    const arr = posAttr.array;

    // Strap narrows slightly under elastic tension (Poisson effect)
    const tension = Math.abs(pullAmt) + Math.abs(bounceY) * 0.25;
    const widthScale = Math.max(0.78, 1 - Math.min(0.20, tension * 0.14));

    for (let i = 0; i <= SEGMENTS; i++) {
      const t = i / SEGMENTS;
      curve.getPoint(t, _pt);
      curve.getTangent(t, _tangent).normalize();

      _normal.set(_pt.x * 0.65, _pt.y * 0.25, _pt.z).normalize();
      _binormal.crossVectors(_normal, _tangent).normalize();
      _upVec.crossVectors(_tangent, _binormal).normalize();

      for (let j = 0; j < RING_VERTS; j++) {
        const [px, py] = this.profile[j];
        const idx = (i * RING_VERTS + j) * 3;
        arr[idx] = _pt.x + _binormal.x * px * widthScale + _upVec.x * py;
        arr[idx + 1] = _pt.y + _binormal.y * px * widthScale + _upVec.y * py;
        arr[idx + 2] = _pt.z + _binormal.z * px * widthScale + _upVec.z * py;
      }
    }

    posAttr.needsUpdate = true;
    side.geom.computeVertexNormals();

    // Position and orient Gold Adjuster Slider cleanly on the lower-chest portion of the strap
    const sliderT = 0.72;
    curve.getPoint(sliderT, _pt);
    curve.getTangent(sliderT, _tangent).normalize();
    _sliderOut.set(_pt.x * 0.65, _pt.y * 0.25, _pt.z).normalize();
    _sliderRight.crossVectors(_sliderOut, _tangent).normalize();
    _sliderNormal.crossVectors(_tangent, _sliderRight).normalize();
    _negTan.copy(_tangent).negate();

    _basis.makeBasis(_sliderRight, _negTan, _sliderNormal);
    side.slider.position.copy(_pt);
    side.slider.quaternion.setFromRotationMatrix(_basis);
  }
}
