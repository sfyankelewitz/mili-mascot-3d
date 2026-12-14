import * as THREE from 'three';

const RING_VERTS = 8;
const SEGMENTS = 28;

/**
 * Generates an 8-point rounded-rectangle cross-section profile (width W, thickness T).
 */
function buildStrapProfile(halfW = 0.046, halfT = 0.013) {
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
 * Creates a metallic gold suspender adjuster buckle + waist clip assembly.
 */
function createGoldHardware(goldMat) {
  // 1. Sliding adjustment buckle frame
  const slider = new THREE.Group();
  slider.name = 'GoldAdjustSlider';

  const frameOuterW = 0.112;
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

  const clipBody = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.075, 0.042), goldMat);
  clipBody.castShadow = true;
  const clipLoop = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.01, 8, 18), goldMat);
  clipLoop.position.y = 0.042;
  clipLoop.scale.set(1.25, 0.7, 0.7);
  clip.add(clipBody, clipLoop);

  return { slider, clip };
}

/**
 * Dynamic stretchy 3D suspender strap system for both sides (Left & Right).
 * Separates naturally off Mili's cream body and deforms elastically when pulled by thumbs!
 */
export class SuspenderSystem {
  constructor({ bodyRx, bodyRy, bodyRz, strapMat, goldMat }) {
    this.bodyRx = bodyRx;
    this.bodyRy = bodyRy;
    this.bodyRz = bodyRz;

    this.group = new THREE.Group();
    this.group.name = 'SuspendersGroup';

    this.profile = buildStrapProfile(0.045, 0.013);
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
          uvs[idx * 2] = j / RING_VERTS;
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

      // Back strap curving cleanly down the rear dome to the back waistband clip
      const backMesh = this._buildBackStrap(sign, strapMat);
      sideGroup.add(backMesh);

      // Gold adjustment buckle + front waist clip + back waist clip
      const hw = createGoldHardware(goldMat);
      hw.clip.position.set(sign * 0.45, -0.71, 0.25);
      hw.clip.rotation.set(-0.35, sign * 0.42, -sign * 0.25);
      sideGroup.add(hw.slider, hw.clip);

      const backClip = createGoldHardware(goldMat).clip;
      backClip.position.set(sign * 0.36, -0.70, -0.34);
      backClip.rotation.set(0.35, -sign * 0.35, -sign * 0.2);
      sideGroup.add(backClip);

      this.sides[sideKey] = {
        sign,
        geom,
        frontMesh,
        slider: hw.slider,
        clip: hw.clip,
        // Current world-local pull offsets (x, y, z)
        pull: new THREE.Vector3(0, 0, 0),
        thumbTargetLocal: new THREE.Vector3(sign * 0.53, 0.05, 0.56),
      };
    });

    // Initialize rest pose geometry
    this.update(0, 0, 0, 0);
  }

  _projectSurf(x, y, clearance = 0.035, zSign = 1) {
    const nx = x / this.bodyRx;
    const ny = y / this.bodyRy;
    const inside = Math.max(0.03, 1 - nx * nx - ny * ny);
    const z = zSign * (this.bodyRz * Math.sqrt(inside) + clearance);
    return new THREE.Vector3(x, y, z);
  }

  _buildBackStrap(sign, strapMat) {
    // Curves from shoulder peak over back down to back waist clip
    const backPts = [
      this._projectSurf(sign * 0.48, 0.63, 0.025, 1),
      this._projectSurf(sign * 0.46, 0.67, 0.035, -1),
      this._projectSurf(sign * 0.44, 0.35, 0.032, -1),
      this._projectSurf(sign * 0.40, -0.05, 0.032, -1),
      this._projectSurf(sign * 0.37, -0.45, 0.030, -1),
      new THREE.Vector3(sign * 0.36, -0.70, -0.34),
    ];
    const curve = new THREE.CatmullRomCurve3(backPts);
    const tube = new THREE.TubeGeometry(curve, 28, 0.030, 8, false);
    tube.scale(1.15, 1, 0.55);
    const mesh = new THREE.Mesh(tube, strapMat);
    mesh.name = `SuspenderStrapBack${sign === -1 ? 'L' : 'R'}`;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  /**
   * Updates both elastic front straps.
   * pullL / pullR in [0, 1.3] control how far forward & outward the suspenders stretch.
   * slackBounce adds subtle natural drape/bounce lag during walking/jumping.
   */
  update(pullL = 0, pullR = 0, slackBounce = 0, swayX = 0) {
    this._updateSide('L', pullL, slackBounce, swayX);
    this._updateSide('R', pullR, slackBounce, swayX);
  }

  _updateSide(sideKey, pullAmt, slackBounce, swayX) {
    const side = this.sides[sideKey];
    const s = side.sign;

    // Anchor points: shoulder crest -> upper chest -> thumb grab middle -> lower chest -> waist clip
    const p0 = this._projectSurf(s * 0.48, 0.63, 0.026, 1);
    const p1 = this._projectSurf(s * 0.53, 0.34, 0.044 + pullAmt * 0.06, 1);

    // Middle grab point: naturally separated from body (+0.058 clearance) and stretches outward!
    const pullZ = pullAmt * 0.34 + Math.max(0, slackBounce) * 0.04;
    const pullX = s * (pullAmt * 0.14) + swayX * 0.035;
    const p2 = this._projectSurf(s * 0.53, 0.02, 0.058, 1);
    p2.x += pullX;
    p2.z += pullZ;
    p2.y -= pullAmt * 0.04;

    // Lower chest & gold adjuster region
    const p3 = this._projectSurf(s * 0.50, -0.34, 0.048 + pullAmt * 0.12, 1);
    p3.x += pullX * 0.45;

    const p4 = new THREE.Vector3(s * 0.45, -0.71, 0.25);

    // Save thumb hook target right behind the stretched strap!
    side.thumbTargetLocal.copy(p2).add(new THREE.Vector3(0, 0, -0.022));

    const curve = new THREE.CatmullRomCurve3([p0, p1, p2, p3, p4], false, 'catmullrom', 0.45);

    const posAttr = side.geom.attributes.position;
    const arr = posAttr.array;

    const upVec = new THREE.Vector3();
    const normal = new THREE.Vector3();
    const binormal = new THREE.Vector3();
    const tangent = new THREE.Vector3();
    const pt = new THREE.Vector3();

    // Strap narrows very slightly under high elastic tension (realistic Poisson effect!)
    const widthScale = 1 - Math.min(0.18, pullAmt * 0.12);

    for (let i = 0; i <= SEGMENTS; i++) {
      const t = i / SEGMENTS;
      curve.getPoint(t, pt);
      curve.getTangent(t, tangent).normalize();

      // Outward direction roughly radial from body center
      normal.set(pt.x * 0.65, pt.y * 0.25, pt.z).normalize();
      // Lateral width axis perpendicular to tangent and outward normal
      binormal.crossVectors(normal, tangent).normalize();
      // Re-orthogonalize outward normal
      upVec.crossVectors(tangent, binormal).normalize();

      for (let j = 0; j < RING_VERTS; j++) {
        const [px, py] = this.profile[j];
        const idx = (i * RING_VERTS + j) * 3;
        arr[idx] = pt.x + binormal.x * px * widthScale + upVec.x * py;
        arr[idx + 1] = pt.y + binormal.y * px * widthScale + upVec.y * py;
        arr[idx + 2] = pt.z + binormal.z * px * widthScale + upVec.z * py;
      }
    }

    posAttr.needsUpdate = true;
    side.geom.computeVertexNormals();

    // Position and orient Gold Adjuster Slider cleanly on the lower-chest portion of the strap
    const sliderT = 0.72;
    const sliderPt = curve.getPoint(sliderT);
    const sliderTan = curve.getTangent(sliderT).normalize();
    const sliderOut = new THREE.Vector3(sliderPt.x * 0.65, sliderPt.y * 0.25, sliderPt.z).normalize();
    const sliderRight = new THREE.Vector3().crossVectors(sliderOut, sliderTan).normalize();
    const sliderNormal = new THREE.Vector3().crossVectors(sliderTan, sliderRight).normalize();

    // Build basis matrix: X = strap width (sliderRight), Y = strap down (-sliderTan), Z = outward (sliderNormal)
    const basis = new THREE.Matrix4().makeBasis(
      sliderRight,
      sliderTan.clone().negate(),
      sliderNormal
    );
    side.slider.position.copy(sliderPt);
    side.slider.quaternion.setFromRotationMatrix(basis);
  }
}
