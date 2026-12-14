import * as THREE from 'three';
import { createChestMemMesh } from './logoShape.js';
import {
  createBadgeTexture,
  createBatWoodTexture,
  createIrisTexture,
  createLeatherTextures,
  createSuspenderTexture,
  createTwillTextures,
  createYarmulkaTexture,
} from './textures.js';
import { SuspenderSystem } from './suspenders.js';

const BODY_RX = 0.88;
const BODY_RY = 0.88;
const BODY_RZ = 0.63;

/**
 * Projects an (x, y) coordinate onto the front ellipsoid surface of Mili's body.
 */
function projectOnBody(x, y, offset = 0.01) {
  const nx = x / BODY_RX;
  const ny = y / BODY_RY;
  const inside = Math.max(0.02, 1 - nx * nx - ny * ny);
  return BODY_RZ * Math.sqrt(inside) + offset;
}

/**
 * Creates a crisp circular badge patch with an upright front CircleGeometry face
 * so the Hebrew מ and red seams are never rotated by CylinderGeometry cap UVs.
 */
function createCircularBadge(radius, rimMat, badgeMat) {
  const group = new THREE.Group();
  const backing = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius, 0.018, 28),
    rimMat
  );
  backing.rotation.x = Math.PI * 0.5;
  group.add(backing);

  const face = new THREE.Mesh(new THREE.CircleGeometry(radius * 0.98, 32), badgeMat);
  face.position.z = 0.0105;
  group.add(face);
  return group;
}

/**
 * Builds a morphable 3D mouth cavity + outer lip rim + upper teeth + tongue
 * projected onto Mili's front leather surface.
 * Morph targets: [0]=smile, [1]=smirk, [2]=openLaugh, [3]=oh, [4]=frown
 */
function createMorphableMouth(leatherMat, lipShadeMat) {
  const mouthGroup = new THREE.Group();
  mouthGroup.name = 'MouthGroup';

  const segs = 32;
  const rings = 3; // 0: deep interior center, 1: inner mouth wall, 2: outer lip ridge

  // Helper to generate lip ring vertices for a given expression shape
  const computeShapePositions = (preset) => {
    const verts = [];
    // Compute upper and lower lip curves across t in [0, 1] around the loop
    const loopPts = [];
    for (let i = 0; i < segs; i++) {
      const theta = (i / segs) * Math.PI * 2;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      let width = 0.25;
      let upperY = 0.02;
      let lowerY = -0.06;
      let cornerLiftL = 0.03;
      let cornerLiftR = 0.03;
      let skewX = 0;

      if (preset === 'base') {
        width = 0.22;
        upperY = 0.015;
        lowerY = -0.018;
        cornerLiftL = 0.02;
        cornerLiftR = 0.02;
      } else if (preset === 'smile') {
        width = 0.28;
        upperY = 0.035;
        lowerY = -0.11;
        cornerLiftL = 0.065;
        cornerLiftR = 0.065;
      } else if (preset === 'smirk') {
        width = 0.25;
        upperY = 0.02;
        lowerY = -0.055;
        cornerLiftL = -0.005;
        cornerLiftR = 0.075;
        skewX = 0.025;
      } else if (preset === 'openLaugh') {
        width = 0.29;
        upperY = 0.048;
        lowerY = -0.195;
        cornerLiftL = 0.065;
        cornerLiftR = 0.065;
      } else if (preset === 'oh') {
        width = 0.115;
        upperY = 0.065;
        lowerY = -0.105;
        cornerLiftL = -0.015;
        cornerLiftR = -0.015;
      } else if (preset === 'frown') {
        width = 0.21;
        upperY = 0.01;
        lowerY = -0.05;
        cornerLiftL = -0.045;
        cornerLiftR = -0.045;
      }

      const x = cosT * width + skewX;
      // Blend corner lift horizontally
      const sideFactor = (cosT + 1) * 0.5;
      const cornerBoost = (cornerLiftL * (1 - sideFactor) + cornerLiftR * sideFactor) * Math.pow(Math.abs(cosT), 1.4);

      let y;
      if (sinT >= 0) {
        y = upperY * Math.sin(sinT * Math.PI * 0.5) + cornerBoost;
        // Slight smile arch downward in center for wide grins
        if (preset === 'smile' || preset === 'openLaugh') {
          y -= 0.018 * (1 - cosT * cosT);
        }
      } else {
        y = lowerY * Math.sin(-sinT * Math.PI * 0.5) + cornerBoost;
      }
      loopPts.push({ x, y });
    }

    // Center vertex + outer contour rings layered cleanly in front of BodySphere (no sphere occlusion!)
    const centerYOffset = preset === 'openLaugh' ? -0.065 : preset === 'oh' ? -0.02 : -0.025;
    const centerZ = projectOnBody(0, -0.06 + centerYOffset, 0.009);
    verts.push(0, centerYOffset, centerZ - BODY_RZ);

    // Ring 0: inner mouth field
    for (let i = 0; i < segs; i++) {
      const p = loopPts[i];
      const z = projectOnBody(p.x * 0.94, -0.06 + p.y * 0.94, 0.0095);
      verts.push(p.x * 0.94, p.y * 0.94 + centerYOffset * 0.1, z - BODY_RZ);
    }
    // Ring 1: mouth opening rim
    for (let i = 0; i < segs; i++) {
      const p = loopPts[i];
      const z = projectOnBody(p.x, -0.06 + p.y, 0.015);
      verts.push(p.x, p.y, z - BODY_RZ);
    }
    // Ring 2: outer bevel lip border
    for (let i = 0; i < segs; i++) {
      const p = loopPts[i];
      const ox = p.x * 1.08;
      const oy = p.y * 1.16 + (p.y >= 0 ? 0.013 : -0.013);
      const z = projectOnBody(ox, -0.06 + oy, 0.008);
      verts.push(ox, oy, z - BODY_RZ);
    }

    return new Float32Array(verts);
  };

  const basePositions = computeShapePositions('base');
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(basePositions, 3));

  // Build triangle indices + material groups (group 0 = dark mouth interior, group 1 = subtle lip rim)
  const indicesInner = [];
  const indicesLip = [];

  for (let i = 0; i < segs; i++) {
    const next = (i + 1) % segs;
    const r0a = 1 + i;
    const r0b = 1 + next;
    const r1a = 1 + segs + i;
    const r1b = 1 + segs + next;
    const r2a = 1 + segs * 2 + i;
    const r2b = 1 + segs * 2 + next;

    // Back wall fan
    indicesInner.push(0, r0a, r0b);
    // Cavity side wall
    indicesInner.push(r0a, r1a, r1b, r0a, r1b, r0b);
    // Outer lip rim
    indicesLip.push(r1a, r2a, r2b, r1a, r2b, r1b);
  }

  const allIndices = [...indicesInner, ...indicesLip];
  geom.setIndex(allIndices);
  geom.addGroup(0, indicesInner.length, 0);
  geom.addGroup(indicesInner.length, indicesLip.length, 1);

  const presets = ['smile', 'smirk', 'openLaugh', 'oh', 'frown'];
  geom.morphAttributes.position = presets.map((name) => {
    const arr = computeShapePositions(name);
    const attr = new THREE.BufferAttribute(arr, 3);
    attr.name = name;
    return attr;
  });

  geom.computeVertexNormals();

  const innerMat = new THREE.MeshStandardMaterial({
    color: 0x33070f,
    roughness: 0.88,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });

  const mouthMesh = new THREE.Mesh(geom, [innerMat, lipShadeMat]);
  mouthMesh.name = 'MouthMesh';
  mouthMesh.position.set(0, -0.06, BODY_RZ);
  mouthMesh.morphTargetInfluences = [0.7, 0, 0, 0, 0];
  mouthGroup.add(mouthMesh);

  // Upper teeth strip layered cleanly inside upper mouth cavity
  const teethGeom = new THREE.CylinderGeometry(0.155, 0.155, 0.024, 24, 1, true, -Math.PI * 0.34, Math.PI * 0.68);
  const teethMat = new THREE.MeshStandardMaterial({
    color: 0xfcfbf6,
    roughness: 0.20,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  const teeth = new THREE.Mesh(teethGeom, teethMat);
  teeth.name = 'UpperTeeth';
  teeth.position.set(0, -0.036, BODY_RZ - 0.130);
  teeth.rotation.x = 0.06;
  mouthGroup.add(teeth);

  // 3D coral tongue inside lower mouth
  const tongueGeom = new THREE.SphereGeometry(0.088, 20, 14);
  tongueGeom.scale(1.18, 0.34, 0.25);
  const tongueMat = new THREE.MeshStandardMaterial({
    color: 0xe85a6a,
    roughness: 0.45,
    metalness: 0.0,
  });
  const tongue = new THREE.Mesh(tongueGeom, tongueMat);
  tongue.name = 'Tongue';
  tongue.position.set(0, -0.104, BODY_RZ - 0.002);
  tongue.rotation.x = -0.22;
  mouthGroup.add(tongue);

  return { mouthGroup, mouthMesh, teeth, tongue };
}

/**
 * Builds one Pixar-style expressive eye assembly (eyeball + iris + cornea + upper/lower eyelids + eyebrow).
 */
function createEyeAssembly(side, irisMat, corneaMat, scleraMat, eyelidMat, browMat) {
  const sign = side === 'L' ? -1 : 1;
  const eyeSocket = new THREE.Group();
  eyeSocket.name = `EyeSocket${side}`;
  eyeSocket.position.set(sign * 0.175, 0.195, BODY_RZ * 0.855);
  // Subtle outward splay matching spherical head curvature
  eyeSocket.rotation.y = sign * 0.13;
  eyeSocket.rotation.x = -0.06;

  // Eyeball rotator (tracks cursor & saccades)
  const eyeballGroup = new THREE.Group();
  eyeballGroup.name = `Eye${side}`;
  eyeSocket.add(eyeballGroup);

  const eyeball = new THREE.Mesh(new THREE.SphereGeometry(0.15, 32, 24), scleraMat);
  eyeball.name = `Eyeball${side}`;
  eyeball.castShadow = false;
  eyeballGroup.add(eyeball);

  // Textured Iris cap on front of eyeball (sized so crisp white sclera frames the eye!)
  const irisGeom = new THREE.SphereGeometry(0.1518, 32, 24, 0, Math.PI * 2, 0, Math.PI * 0.22);
  irisGeom.rotateX(Math.PI * 0.5);
  const maxR = 0.1518 * Math.sin(Math.PI * 0.22);
  const pos = irisGeom.attributes.position;
  const uv = irisGeom.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    uv.setXY(i, 0.5 + (x / maxR) * 0.44, 0.5 + (y / maxR) * 0.44);
  }
  const iris = new THREE.Mesh(irisGeom, irisMat);
  iris.name = `Iris${side}`;
  eyeballGroup.add(iris);

  // Glossy cornea dome for crisp studio catchlight
  const cornea = new THREE.Mesh(new THREE.SphereGeometry(0.154, 28, 20), corneaMat);
  cornea.name = `Cornea${side}`;
  eyeballGroup.add(cornea);

  // Upper eyelid shell
  const upperLidGeom = new THREE.SphereGeometry(0.162, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.52);
  const upperLid = new THREE.Mesh(upperLidGeom, eyelidMat);
  upperLid.name = `EyelidUpper${side}`;
  upperLid.rotation.x = -0.78;
  eyeSocket.add(upperLid);

  // Expressive dark lash rim along upper eyelid edge
  const lashRim = new THREE.Mesh(
    new THREE.TorusGeometry(0.162, 0.011, 10, 28),
    browMat
  );
  lashRim.rotation.x = Math.PI * 0.5;
  upperLid.add(lashRim);

  // Lower eyelid shell (for squints & happy laughing cheeks)
  const lowerLidGeom = new THREE.SphereGeometry(0.160, 28, 14, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5);
  const lowerLid = new THREE.Mesh(lowerLidGeom, eyelidMat);
  lowerLid.name = `EyelidLower${side}`;
  lowerLid.rotation.x = 0.72;
  eyeSocket.add(lowerLid);

  // Sculpted 3D Eyebrow
  const browCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-sign * 0.125, -0.015, 0.01),
    new THREE.Vector3(-sign * 0.03, 0.032, 0.032),
    new THREE.Vector3(sign * 0.075, 0.022, 0.022),
    new THREE.Vector3(sign * 0.135, -0.02, -0.005),
  ]);
  const browGeom = new THREE.TubeGeometry(browCurve, 24, 0.024, 12, false);
  const browMesh = new THREE.Mesh(browGeom, browMat);
  browMesh.name = `Brow${side}`;
  browMesh.castShadow = true;

  // Rounded brow end caps
  const capG = new THREE.SphereGeometry(0.024, 10, 10);
  const c1 = new THREE.Mesh(capG, browMat);
  c1.position.copy(browCurve.getPoint(0));
  const c2 = new THREE.Mesh(capG, browMat);
  c2.position.copy(browCurve.getPoint(1));
  browMesh.add(c1, c2);

  const browPivot = new THREE.Group();
  browPivot.name = `BrowPivot${side}`;
  browPivot.position.set(0, 0.195, 0.045);
  browPivot.add(browMesh);
  eyeSocket.add(browPivot);

  return { eyeSocket, eyeballGroup, upperLid, lowerLid, browPivot };
}

/**
 * Builds Mili's 6-panel navy baseball cap with yellow-trimmed visor,
 * front circular emblem patch, top button, and back snapback strap.
 */
function createBaseballCap(twillMat, yellowMat, badgeMat) {
  const cap = new THREE.Group();
  cap.name = 'HeadCap';

  // Crown dome
  const crownGeom = new THREE.SphereGeometry(0.68, 40, 24, 0, Math.PI * 2, 0, Math.PI * 0.56);
  crownGeom.scale(1.04, 0.86, 1.06);
  const crown = new THREE.Mesh(crownGeom, twillMat);
  crown.name = 'CapCrown';
  crown.castShadow = true;
  crown.receiveShadow = true;
  cap.add(crown);

  // Subtle yellow sweatband inner lip
  const rimGeom = new THREE.TorusGeometry(0.68, 0.02, 12, 48);
  rimGeom.scale(1.04, 1.06, 1);
  rimGeom.rotateX(Math.PI * 0.5);
  const innerRim = new THREE.Mesh(rimGeom, twillMat);
  innerRim.position.y = -0.08;
  cap.add(innerRim);

  // Top squatchee button
  const button = new THREE.Mesh(new THREE.SphereGeometry(0.055, 16, 12), twillMat);
  button.scale.set(1, 0.55, 1);
  button.position.y = 0.585;
  cap.add(button);

  // 6 panel seam ribs
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2 + Math.PI / 6;
    const pts = [];
    for (let s = 0; s <= 10; s++) {
      const phi = (s / 10) * Math.PI * 0.52;
      const r = 0.683;
      pts.push(
        new THREE.Vector3(
          Math.sin(phi) * Math.cos(angle) * r * 1.04,
          Math.cos(phi) * r * 0.86,
          Math.sin(phi) * Math.sin(angle) * r * 1.06
        )
      );
    }
    const seamCurve = new THREE.CatmullRomCurve3(pts);
    const seamMesh = new THREE.Mesh(new THREE.TubeGeometry(seamCurve, 16, 0.008, 6, false), twillMat);
    cap.add(seamMesh);
  }

  // Curved visor brim with golden-yellow outer piping
  const brimShape = new THREE.Shape();
  brimShape.moveTo(-0.52, 0);
  brimShape.bezierCurveTo(-0.50, 0.42, -0.30, 0.64, 0, 0.66);
  brimShape.bezierCurveTo(0.30, 0.64, 0.50, 0.42, 0.52, 0);
  brimShape.quadraticCurveTo(0, 0.14, -0.52, 0);

  const brimGeom = new THREE.ExtrudeGeometry(brimShape, {
    depth: 0.032,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.012,
    bevelSegments: 3,
    curveSegments: 24,
  });
  brimGeom.rotateX(Math.PI * 0.5);

  // Bend visor downward across X and Z for realistic curved athletic bill
  const bPos = brimGeom.attributes.position;
  for (let i = 0; i < bPos.count; i++) {
    const x = bPos.getX(i);
    const y = bPos.getY(i);
    const z = bPos.getZ(i);
    const archDrop = -0.34 * x * x - 0.14 * z * z;
    bPos.setY(i, y + archDrop);
  }
  brimGeom.computeVertexNormals();

  const brim = new THREE.Mesh(brimGeom, twillMat);
  brim.name = 'CapBrim';
  brim.position.set(0, -0.02, 0.58);
  brim.rotation.x = 0.06;
  brim.castShadow = true;
  brim.receiveShadow = true;
  cap.add(brim);

  // Golden yellow piping around brim front edge
  const brimPipePts = [];
  for (let i = 0; i <= 28; i++) {
    const t = i / 28;
    const ang = -Math.PI * 0.46 + t * Math.PI * 0.92;
    const x = Math.sin(ang) * 0.525;
    const z = Math.cos(ang) * 0.66;
    const y = -0.34 * x * x - 0.14 * z * z - 0.016;
    brimPipePts.push(new THREE.Vector3(x, y, z));
  }
  const brimPipeCurve = new THREE.CatmullRomCurve3(brimPipePts);
  const brimPipe = new THREE.Mesh(new THREE.TubeGeometry(brimPipeCurve, 32, 0.02, 10, false), yellowMat);
  brimPipe.name = 'CapBrimTrim';
  brim.add(brimPipe);

  // Front circular emblem patch (upright CircleGeometry)
  const patch = createCircularBadge(0.17, yellowMat, badgeMat);
  patch.name = 'CapLogoPatch';
  patch.position.set(0, 0.255, 0.655);
  patch.rotation.x = -0.36;
  cap.add(patch);

  // Back snapback plastic strap & detail
  const strapMat = new THREE.MeshStandardMaterial({ color: 0x0b1630, roughness: 0.45 });
  const strap = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.055, 0.03), strapMat);
  strap.name = 'SnapbackStrap';
  strap.position.set(0, -0.04, -0.71);
  cap.add(strap);

  const archCut = new THREE.Mesh(
    new THREE.TorusGeometry(0.15, 0.022, 10, 24, Math.PI),
    strapMat
  );
  archCut.position.set(0, -0.03, -0.705);
  cap.add(archCut);

  return cap;
}

/**
 * Builds an articulated arm with sleeve cuff, wristband + Mili badge, and 5-fingered glove
 * (with posable thumb, index, and curled finger group).
 */
function createArmAssembly(side, twillMat, gloveMat, badgeMat, navyDarkMat) {
  const sign = side === 'L' ? -1 : 1;

  const shoulder = new THREE.Group();
  shoulder.name = `Shoulder${side}`;
  shoulder.position.set(sign * 0.89, 0.04, 0.04);

  // Shoulder sleeve cap
  const shoulderCap = new THREE.Mesh(new THREE.SphereGeometry(0.125, 20, 16), twillMat);
  shoulderCap.castShadow = true;
  shoulder.add(shoulderCap);

  // Upper arm
  const upperArmGeom = new THREE.CylinderGeometry(0.105, 0.095, 0.34, 20);
  upperArmGeom.translate(0, -0.17, 0);
  const upperArm = new THREE.Mesh(upperArmGeom, twillMat);
  upperArm.name = `UpperArm${side}`;
  upperArm.castShadow = true;
  shoulder.add(upperArm);

  // Rolled sleeve cuff near elbow
  const sleeveCuff = new THREE.Mesh(new THREE.TorusGeometry(0.108, 0.026, 12, 24), twillMat);
  sleeveCuff.rotation.x = Math.PI * 0.5;
  sleeveCuff.position.y = -0.28;
  sleeveCuff.castShadow = true;
  shoulder.add(sleeveCuff);

  // Elbow pivot
  const elbow = new THREE.Group();
  elbow.name = `Elbow${side}`;
  elbow.position.set(0, -0.34, 0);
  shoulder.add(elbow);

  const elbowBall = new THREE.Mesh(new THREE.SphereGeometry(0.094, 16, 14), twillMat);
  elbow.add(elbowBall);

  // Forearm
  const forearmGeom = new THREE.CylinderGeometry(0.092, 0.082, 0.28, 20);
  forearmGeom.translate(0, -0.14, 0);
  const forearm = new THREE.Mesh(forearmGeom, twillMat);
  forearm.name = `Forearm${side}`;
  forearm.castShadow = true;
  elbow.add(forearm);

  // Athletic wristband + circular Mili badge
  const wristband = new THREE.Mesh(new THREE.CylinderGeometry(0.098, 0.098, 0.11, 24), navyDarkMat);
  wristband.name = `Wristband${side}`;
  wristband.position.y = -0.24;
  wristband.castShadow = true;
  elbow.add(wristband);

  const wristBadge = createCircularBadge(0.045, navyDarkMat, badgeMat);
  wristBadge.rotation.y = sign * Math.PI * 0.5;
  wristBadge.position.set(sign * 0.092, 0, 0.01);
  wristband.add(wristBadge);

  // Hand pivot
  const hand = new THREE.Group();
  hand.name = `Hand${side}`;
  hand.position.set(0, -0.31, 0);
  elbow.add(hand);

  // Glove palm
  const palmGeom = new THREE.SphereGeometry(0.115, 22, 18);
  palmGeom.scale(0.95, 1.05, 0.72);
  const palm = new THREE.Mesh(palmGeom, gloveMat);
  palm.position.y = -0.08;
  palm.castShadow = true;
  hand.add(palm);

  // Helper to build a two-segment posable cartoon glove finger
  const makeFinger = (name, radius, len1, len2, x, y, z) => {
    const basePivot = new THREE.Group();
    basePivot.name = name;
    basePivot.position.set(x, y, z);

    const seg1G = new THREE.CapsuleGeometry(radius, len1, 6, 12);
    seg1G.translate(0, -len1 * 0.5, 0);
    const seg1 = new THREE.Mesh(seg1G, gloveMat);
    seg1.castShadow = true;
    basePivot.add(seg1);

    const midPivot = new THREE.Group();
    midPivot.name = `${name}Tip`;
    midPivot.position.set(0, -len1, 0);
    basePivot.add(midPivot);

    const seg2G = new THREE.CapsuleGeometry(radius * 0.92, len2, 6, 12);
    seg2G.translate(0, -len2 * 0.5, 0);
    const seg2 = new THREE.Mesh(seg2G, gloveMat);
    seg2.castShadow = true;
    midPivot.add(seg2);

    return { basePivot, midPivot };
  };

  // Posable Thumb (points inward/forward)
  const thumb = makeFinger(`Thumb${side}`, 0.032, 0.075, 0.06, -sign * 0.085, -0.045, 0.045);
  thumb.basePivot.rotation.z = -sign * 0.65;
  hand.add(thumb.basePivot);

  // Posable Index finger
  const indexFinger = makeFinger(`Index${side}`, 0.028, 0.085, 0.065, -sign * 0.048, -0.175, 0.02);
  hand.add(indexFinger.basePivot);

  // Middle, Ring, Pinky grouped cleanly on a FingerBank pivot + individual curls
  const otherFingers = new THREE.Group();
  otherFingers.name = `OtherFingers${side}`;
  otherFingers.position.set(sign * 0.028, -0.175, 0.01);
  hand.add(otherFingers);

  const midF = makeFinger(`Middle${side}`, 0.028, 0.092, 0.068, -sign * 0.022, 0, 0.008);
  const ringF = makeFinger(`Ring${side}`, 0.026, 0.084, 0.062, sign * 0.024, 0.004, 0);
  const pinkyF = makeFinger(`Pinky${side}`, 0.024, 0.068, 0.052, sign * 0.066, 0.015, -0.012);
  otherFingers.add(midF.basePivot, ringF.basePivot, pinkyF.basePivot);

  return {
    shoulder,
    elbow,
    hand,
    thumb,
    indexFinger,
    otherFingers,
    otherFingerTips: [midF.midPivot, ringF.midPivot, pinkyF.midPivot],
  };
}

/**
 * Builds an articulated leg + navy pants with yellow side stripe + detailed high-top sneaker.
 */
function createLegAssembly(side, twillMat, yellowMat, soleMat, whiteLeatherMat, badgeMat) {
  const sign = side === 'L' ? -1 : 1;

  const hip = new THREE.Group();
  hip.name = `Hip${side}`;
  hip.position.set(sign * 0.27, 0.0, 0.01);

  // Thigh
  const thighGeom = new THREE.CylinderGeometry(0.135, 0.115, 0.30, 20);
  thighGeom.translate(0, -0.15, 0);
  const thigh = new THREE.Mesh(thighGeom, twillMat);
  thigh.name = `Thigh${side}`;
  thigh.castShadow = true;
  hip.add(thigh);

  // Yellow side stripe on thigh
  const stripe1 = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.28, 0.04), yellowMat);
  stripe1.position.set(sign * 0.122, -0.15, 0);
  hip.add(stripe1);

  // Knee pivot
  const knee = new THREE.Group();
  knee.name = `Knee${side}`;
  knee.position.set(0, -0.30, 0);
  hip.add(knee);

  const kneeBall = new THREE.Mesh(new THREE.SphereGeometry(0.112, 16, 14), twillMat);
  knee.add(kneeBall);

  // Shin
  const shinGeom = new THREE.CylinderGeometry(0.112, 0.102, 0.28, 20);
  shinGeom.translate(0, -0.14, 0);
  const shin = new THREE.Mesh(shinGeom, twillMat);
  shin.name = `Shin${side}`;
  shin.castShadow = true;
  knee.add(shin);

  const stripe2 = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.24, 0.04), yellowMat);
  stripe2.position.set(sign * 0.105, -0.13, 0);
  knee.add(stripe2);

  // Rolled pant cuff above sneaker
  const pantCuff = new THREE.Mesh(new THREE.TorusGeometry(0.112, 0.025, 12, 24), twillMat);
  pantCuff.rotation.x = Math.PI * 0.5;
  pantCuff.position.y = -0.26;
  knee.add(pantCuff);

  // Ankle / High-Top Sneaker pivot (sole bottom sits cleanly at local y = -0.26 => world y = 0.0)
  const ankle = new THREE.Group();
  ankle.name = `Ankle${side}`;
  ankle.position.set(0, -0.28, 0);
  knee.add(ankle);

  const sneaker = new THREE.Group();
  sneaker.name = `Sneaker${side}`;
  sneaker.scale.setScalar(1.15);
  ankle.add(sneaker);

  // Chunky athletic sole (from y = -0.26 to -0.18)
  const soleShape = new THREE.Shape();
  soleShape.moveTo(-0.115, -0.16);
  soleShape.quadraticCurveTo(-0.13, 0.02, -0.125, 0.16);
  soleShape.quadraticCurveTo(-0.115, 0.27, 0, 0.28);
  soleShape.quadraticCurveTo(0.115, 0.27, 0.125, 0.16);
  soleShape.quadraticCurveTo(0.13, 0.02, 0.115, -0.16);
  soleShape.quadraticCurveTo(0, -0.20, -0.115, -0.16);

  const soleGeom = new THREE.ExtrudeGeometry(soleShape, {
    depth: 0.065,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.014,
    bevelSegments: 3,
    curveSegments: 20,
  });
  soleGeom.rotateX(Math.PI * 0.5);
  const sole = new THREE.Mesh(soleGeom, soleMat);
  sole.position.set(0, -0.18, 0.045);
  sole.castShadow = true;
  sole.receiveShadow = true;
  sneaker.add(sole);

  // Toe cap (cream/white rounded dome)
  const toeGeom = new THREE.SphereGeometry(0.128, 22, 16);
  toeGeom.scale(1.0, 0.72, 1.38);
  const toe = new THREE.Mesh(toeGeom, whiteLeatherMat);
  toe.position.set(0, -0.135, 0.16);
  toe.castShadow = true;
  sneaker.add(toe);

  // Main high-top navy upper shaft
  const upperBody = new THREE.Mesh(new THREE.CylinderGeometry(0.116, 0.134, 0.22, 22), twillMat);
  upperBody.scale.set(1.0, 1.0, 1.18);
  upperBody.position.set(0, -0.075, -0.01);
  upperBody.castShadow = true;
  sneaker.add(upperBody);

  // Golden yellow padded ankle collar
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.118, 0.032, 12, 24), yellowMat);
  collar.rotation.x = Math.PI * 0.5;
  collar.scale.set(1, 1.15, 1);
  collar.position.set(0, 0.032, -0.01);
  collar.castShadow = true;
  sneaker.add(collar);

  // Yellow sneaker side swoosh/stripe
  const sStripe = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.10, 0.16), yellowMat);
  sStripe.position.set(sign * 0.125, -0.11, 0.03);
  sStripe.rotation.x = -0.35;
  sneaker.add(sStripe);

  // Tongue & criss-cross white laces
  const tongue = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.16, 0.04), yellowMat);
  tongue.position.set(0, -0.02, 0.11);
  tongue.rotation.x = -0.35;
  sneaker.add(tongue);

  for (let i = 0; i < 3; i++) {
    const lace = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.11, 4, 8), whiteLeatherMat);
    lace.rotation.z = Math.PI * 0.5;
    lace.position.set(0, -0.105 + i * 0.042, 0.135 - i * 0.012);
    sneaker.add(lace);
  }

  // Mini Mili circular badge on outer ankle (upright)
  const ankleBadge = createCircularBadge(0.052, yellowMat, badgeMat);
  ankleBadge.rotation.y = sign * Math.PI * 0.5;
  ankleBadge.position.set(sign * 0.122, -0.055, -0.02);
  sneaker.add(ankleBadge);

  return { hip, knee, ankle };
}

/**
 * Builds Mili's wooden baseball bat with navy grip tape and stamped emblem.
 */
function createBaseballBat(woodMat, gripMat) {
  const batGroup = new THREE.Group();
  batGroup.name = 'BatProp';

  // Profile along Y from 0 (pommel knob) to 1.48 (barrel tip)
  const points = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.052, 0.01),
    new THREE.Vector2(0.054, 0.032),
    new THREE.Vector2(0.032, 0.048),
    new THREE.Vector2(0.032, 0.44),
    new THREE.Vector2(0.042, 0.62),
    new THREE.Vector2(0.072, 0.88),
    new THREE.Vector2(0.094, 1.18),
    new THREE.Vector2(0.096, 1.41),
    new THREE.Vector2(0.078, 1.465),
    new THREE.Vector2(0.0, 1.48),
  ];

  // Wood upper shaft/barrel
  const woodGeom = new THREE.LatheGeometry(points, 32);
  const woodBat = new THREE.Mesh(woodGeom, woodMat);
  woodBat.castShadow = true;
  woodBat.receiveShadow = true;
  batGroup.add(woodBat);

  // Navy taped grip overlay along handle (y = 0.045..0.44)
  const gripGeom = new THREE.CylinderGeometry(0.036, 0.035, 0.39, 24);
  gripGeom.translate(0, 0.24, 0);
  const grip = new THREE.Mesh(gripGeom, gripMat);
  grip.castShadow = true;
  batGroup.add(grip);

  // Spiral grip rings
  for (let i = 0; i < 8; i++) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.0365, 0.004, 6, 20), gripMat);
    ring.rotation.x = Math.PI * 0.5 + 0.14;
    ring.position.y = 0.08 + i * 0.044;
    batGroup.add(ring);
  }

  return batGroup;
}

/**
 * Builds a knitted navy blue Yarmulka (Kippah) contoured cleanly to Mili's upper dome.
 */
function createYarmulka(yarmulkaMat, trimMat) {
  const group = new THREE.Group();
  group.name = 'Yarmulka';

  const thetaLen = Math.PI * 0.32;
  const rx = BODY_RX * 0.80;
  const ry = BODY_RY * 0.72;
  const rz = BODY_RZ * 0.84;

  const geom = new THREE.SphereGeometry(1, 48, 22, 0, Math.PI * 2, 0, thetaLen);
  geom.scale(rx, ry, rz);

  // Remap planar top-down UVs so concentric knit texture radiates from the crown center
  const pos = geom.attributes.position;
  const uv = geom.attributes.uv;
  const maxX = rx * Math.sin(thetaLen);
  const maxZ = rz * Math.sin(thetaLen);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    uv.setXY(i, 0.5 + (x / maxX) * 0.46, 0.5 + (z / maxZ) * 0.46);
  }

  const dome = new THREE.Mesh(geom, yarmulkaMat);
  dome.castShadow = true;
  dome.receiveShadow = true;
  group.add(dome);

  // Thick knitted border rim around the kippah perimeter
  const rimY = ry * Math.cos(thetaLen);
  const rimGeom = new THREE.TorusGeometry(1, 0.022, 12, 48);
  rimGeom.rotateX(Math.PI * 0.5);
  rimGeom.scale(maxX, 1, maxZ);
  const rim = new THREE.Mesh(rimGeom, trimMat);
  rim.position.y = rimY;
  rim.castShadow = true;
  group.add(rim);

  // Seat visibly on top of the head crown (clear of the yellow equator ring and above eyebrows)
  group.position.set(0, 0.365, -0.01);
  group.rotation.x = 0.06;
  group.visible = false;
  return group;
}

/**
 * Builds 4 corner Tzitzis (Tzitzit) assemblies with knotted chulyot and flowing white cords.
 */
function createTzitzis(whiteCordMat, knotMat) {
  const group = new THREE.Group();
  group.name = 'TzitzisGroup';

  const corners = [
    { name: 'TzitzisFL', pos: [-0.41, 0.03, 0.30], splayX: -0.14, splayZ: 0.14 },
    { name: 'TzitzisFR', pos: [0.41, 0.03, 0.30], splayX: 0.14, splayZ: 0.14 },
    { name: 'TzitzisBL', pos: [-0.39, 0.03, -0.28], splayX: -0.14, splayZ: -0.12 },
    { name: 'TzitzisBR', pos: [0.39, 0.03, -0.28], splayX: 0.14, splayZ: -0.12 },
  ];

  const pivots = {};

  for (const c of corners) {
    const pivot = new THREE.Group();
    pivot.name = c.name;
    pivot.position.set(...c.pos);
    // Slight natural outward drape away from hips/thighs
    pivot.rotation.z = -c.splayX * 0.8;
    pivot.rotation.x = c.splayZ * 0.6;
    group.add(pivot);

    // Small cloth corner tab tucked under lower torso edge
    const tab = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.055, 0.025), whiteCordMat);
    tab.position.y = 0.01;
    tab.castShadow = true;
    pivot.add(tab);

    // Knotted upper stem + chulyot rings
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.014, 0.13, 10), whiteCordMat);
    stem.position.y = -0.075;
    stem.castShadow = true;
    pivot.add(stem);

    for (let k = 0; k < 4; k++) {
      const knot = new THREE.Mesh(new THREE.SphereGeometry(0.021, 10, 8), knotMat);
      knot.scale.set(1.05, 0.78, 1.05);
      knot.position.y = -0.032 - k * 0.032;
      pivot.add(knot);
    }

    // 4 flowing twisted cotton strands per corner
    const strandOffsets = [
      [-0.016, 0.012, -0.37],
      [0.016, 0.012, -0.40],
      [-0.012, -0.014, -0.39],
      [0.014, -0.014, -0.36],
    ];

    strandOffsets.forEach(([ox, oz, len], idx) => {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(ox * 0.4, -0.135, oz * 0.4),
        new THREE.Vector3(ox * 1.4 + c.splayX * 0.14, -0.135 + len * 0.42, oz * 1.4 + c.splayZ * 0.12),
        new THREE.Vector3(ox * 2.2 + c.splayX * 0.28, -0.135 + len * 0.82, oz * 2.2 + c.splayZ * 0.22),
        new THREE.Vector3(ox * 2.4 + c.splayX * 0.34, -0.135 + len, oz * 2.4 + c.splayZ * 0.26),
      ]);
      const strandGeom = new THREE.TubeGeometry(curve, 14, 0.0085, 7, false);
      const strand = new THREE.Mesh(strandGeom, whiteCordMat);
      strand.name = `${c.name}_Strand${idx}`;
      strand.castShadow = true;
      pivot.add(strand);
    });

    pivots[c.name] = pivot;
  }

  group.visible = false;
  return { group, pivots };
}

/**
 * Full 3D Rigged Mili Character.
 */
export class MiliRig {
  constructor() {
    this.root = new THREE.Group();
    this.root.name = 'MiliRoot';

    // Shared PBR Materials
    const leather = createLeatherTextures();
    const twill = createTwillTextures();
    const badgeTex = createBadgeTexture(512);
    const irisTex = createIrisTexture(512);
    const woodTex = createBatWoodTexture();
    const yarmulkaTex = createYarmulkaTexture(512);
    const suspenderTex = createSuspenderTexture();

    this.materials = {
      leather: new THREE.MeshStandardMaterial({
        map: leather.map,
        bumpMap: leather.bumpMap,
        bumpScale: 0.008,
        roughness: 0.56,
        metalness: 0.02,
      }),
      eyelid: new THREE.MeshStandardMaterial({
        color: 0xf1e7d5,
        roughness: 0.54,
        metalness: 0.02,
      }),
      lipShade: new THREE.MeshStandardMaterial({
        color: 0xdfd1bb,
        roughness: 0.55,
        metalness: 0.02,
      }),
      yellow: new THREE.MeshStandardMaterial({
        color: 0xf7be14,
        roughness: 0.36,
        metalness: 0.06,
      }),
      redSeam: new THREE.MeshStandardMaterial({
        color: 0xd41f27,
        roughness: 0.45,
        metalness: 0.04,
      }),
      twill: new THREE.MeshStandardMaterial({
        map: twill.map,
        bumpMap: twill.bumpMap,
        bumpScale: 0.006,
        roughness: 0.68,
        metalness: 0.04,
      }),
      navyDark: new THREE.MeshStandardMaterial({
        color: 0x091d42,
        roughness: 0.5,
        metalness: 0.06,
      }),
      glove: new THREE.MeshStandardMaterial({
        color: 0xf6f3eb,
        roughness: 0.46,
        metalness: 0.02,
      }),
      sole: new THREE.MeshStandardMaterial({
        color: 0xefe9db,
        roughness: 0.62,
        metalness: 0.02,
      }),
      badge: new THREE.MeshStandardMaterial({
        map: badgeTex,
        roughness: 0.42,
        metalness: 0.04,
      }),
      sclera: new THREE.MeshStandardMaterial({
        color: 0xfcfaf4,
        roughness: 0.18,
        metalness: 0.0,
      }),
      iris: new THREE.MeshStandardMaterial({
        map: irisTex,
        roughness: 0.16,
        metalness: 0.0,
      }),
      cornea: new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        roughness: 0.03,
        metalness: 0.0,
        clearcoat: 1.0,
        clearcoatRoughness: 0.04,
        transparent: true,
        opacity: 0.18,
      }),
      wood: new THREE.MeshStandardMaterial({
        map: woodTex,
        roughness: 0.34,
        metalness: 0.04,
      }),
      yarmulka: new THREE.MeshStandardMaterial({
        map: yarmulkaTex,
        roughness: 0.82,
        metalness: 0.02,
      }),
      tzitzisCord: new THREE.MeshStandardMaterial({
        color: 0xf7f5ef,
        roughness: 0.75,
        metalness: 0.0,
      }),
      tzitzisKnot: new THREE.MeshStandardMaterial({
        color: 0xebe7dc,
        roughness: 0.78,
        metalness: 0.0,
      }),
      goldHardware: new THREE.MeshStandardMaterial({
        color: 0xf7c331,
        roughness: 0.22,
        metalness: 0.88,
      }),
      suspenderStrap: new THREE.MeshStandardMaterial({
        map: suspenderTex.map,
        bumpMap: suspenderTex.bumpMap,
        bumpScale: 0.008,
        roughness: 0.52,
        metalness: 0.05,
      }),
    };

    // Pelvis / Center of mass pivot
    this.pelvis = new THREE.Group();
    this.pelvis.name = 'Pelvis';
    this.pelvis.position.set(0, 0.84, 0);
    this.root.add(this.pelvis);

    // Torso pivot sits centered inside the ball body
    this.torso = new THREE.Group();
    this.torso.name = 'Torso';
    this.torso.position.set(0, 0.78, 0);
    this.pelvis.add(this.torso);

    // 1. Cream leather medallion body sphere
    const bodyGeom = new THREE.SphereGeometry(1, 64, 48);
    bodyGeom.scale(BODY_RX, BODY_RY, BODY_RZ);
    this.bodyMesh = new THREE.Mesh(bodyGeom, this.materials.leather);
    this.bodyMesh.name = 'BodySphere';
    this.bodyMesh.castShadow = true;
    this.bodyMesh.receiveShadow = true;
    this.torso.add(this.bodyMesh);

    // 2. Golden yellow outer rim ring
    const ringGeom = new THREE.TorusGeometry(0.882, 0.068, 24, 96);
    ringGeom.scale(1.0, 1.0, 0.86);
    const rimRing = new THREE.Mesh(ringGeom, this.materials.yellow);
    rimRing.name = 'YellowRimRing';
    rimRing.castShadow = true;
    rimRing.receiveShadow = true;
    this.torso.add(rimRing);

    // 3. 3D Wavy Red Baseball Seams on Left & Right of front dome
    this._buildBaseballSeams();

    // 4. 3D Sculpted Hebrew מ emblem on chest
    const chestMem = createChestMemMesh({
      scale: 0.285,
      bodyRx: BODY_RX,
      bodyRy: BODY_RY,
      bodyRz: BODY_RZ,
      centerY: -0.36,
      color: 0x091d42,
    });
    this.torso.add(chestMem);

    // 5. Face Rig (Eyes, Eyelids, Eyebrows, Morphable Mouth, Teeth, Tongue)
    this.face = new THREE.Group();
    this.face.name = 'FaceGroup';
    this.torso.add(this.face);

    this.eyeL = createEyeAssembly(
      'L',
      this.materials.iris,
      this.materials.cornea,
      this.materials.sclera,
      this.materials.eyelid,
      this.materials.navyDark
    );
    this.eyeR = createEyeAssembly(
      'R',
      this.materials.iris,
      this.materials.cornea,
      this.materials.sclera,
      this.materials.eyelid,
      this.materials.navyDark
    );
    this.face.add(this.eyeL.eyeSocket, this.eyeR.eyeSocket);

    const mouthParts = createMorphableMouth(this.materials.leather, this.materials.lipShade);
    this.mouthGroup = mouthParts.mouthGroup;
    this.mouthMesh = mouthParts.mouthMesh;
    this.teeth = mouthParts.teeth;
    this.tongue = mouthParts.tongue;
    this.face.add(this.mouthGroup);

    // 6. Baseball Cap (with secondary spring pivot) + Removable Yarmulka underneath
    this.capPivot = new THREE.Group();
    this.capPivot.name = 'CapPivot';
    this.capPivot.position.set(0, 0.56, -0.02);
    this.capPivot.rotation.set(-0.10, 0.04, -0.03);
    this.cap = createBaseballCap(this.materials.twill, this.materials.yellow, this.materials.badge);
    this.capPivot.add(this.cap);
    this.torso.add(this.capPivot);

    this.yarmulka = createYarmulka(this.materials.yarmulka, this.materials.navyDark);
    this.torso.add(this.yarmulka);

    // 6b. Stretchy 3D Suspenders with metallic gold hardware
    this.suspenders = new SuspenderSystem({
      bodyRx: BODY_RX,
      bodyRy: BODY_RY,
      bodyRz: BODY_RZ,
      strapMat: this.materials.suspenderStrap,
      goldMat: this.materials.goldHardware,
    });
    this.torso.add(this.suspenders.group);
    this.suspendersEnabled = true;

    // 6c. Optional 3D Tzitzis hanging from the 4 corners beneath the torso rim
    const tzitzis = createTzitzis(this.materials.tzitzisCord, this.materials.tzitzisKnot);
    this.tzitzisGroup = tzitzis.group;
    this.tzitzisPivots = tzitzis.pivots;
    this.pelvis.add(this.tzitzisGroup);

    this.headwearMode = 'cap';
    this.tzitzisEnabled = false;

    // 7. Articulated Arms & Hands
    this.armL = createArmAssembly(
      'L',
      this.materials.twill,
      this.materials.glove,
      this.materials.badge,
      this.materials.navyDark
    );
    this.armR = createArmAssembly(
      'R',
      this.materials.twill,
      this.materials.glove,
      this.materials.badge,
      this.materials.navyDark
    );
    this.torso.add(this.armL.shoulder, this.armR.shoulder);

    // 8. Articulated Legs & High-Top Sneakers
    this.legL = createLegAssembly(
      'L',
      this.materials.twill,
      this.materials.yellow,
      this.materials.sole,
      this.materials.glove,
      this.materials.badge
    );
    this.legR = createLegAssembly(
      'R',
      this.materials.twill,
      this.materials.yellow,
      this.materials.sole,
      this.materials.glove,
      this.materials.badge
    );
    this.pelvis.add(this.legL.hip, this.legR.hip);

    // 9. Wooden Baseball Bat Prop (can attach to ground lean or right hand!)
    this.batWorldPivot = new THREE.Group();
    this.batWorldPivot.name = 'BatWorldPivot';
    this.root.add(this.batWorldPivot);

    this.bat = createBaseballBat(this.materials.wood, this.materials.navyDark);
    this.batWorldPivot.add(this.bat);
  }

  setHeadwear(mode) {
    this.headwearMode = mode;
    this.capPivot.visible = mode === 'cap';
    this.yarmulka.visible = mode === 'yarmulka';
  }

  setTzitzis(enabled) {
    this.tzitzisEnabled = Boolean(enabled);
    this.tzitzisGroup.visible = this.tzitzisEnabled;
  }

  setSuspenders(enabled) {
    this.suspendersEnabled = Boolean(enabled);
    this.suspenders.group.visible = this.suspendersEnabled;
  }

  _buildBaseballSeams() {
    const seamGroup = new THREE.Group();
    seamGroup.name = 'BaseballSeams';

    [-1, 1].forEach((side) => {
      const pts = [];
      const steps = 48;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const y = 0.56 - t * 1.12;
        const arc = Math.cos((t - 0.5) * Math.PI) * 0.085;
        const wave = Math.sin(t * Math.PI * 8) * 0.017;
        const x = side * (0.60 - arc + wave);
        const z = projectOnBody(x, y, 0.012);
        pts.push(new THREE.Vector3(x, y, z));
      }

      const curve = new THREE.CatmullRomCurve3(pts);
      const seamMesh = new THREE.Mesh(
        new THREE.TubeGeometry(curve, 72, 0.040, 14, false),
        this.materials.redSeam
      );
      seamMesh.castShadow = true;
      seamMesh.receiveShadow = true;
      seamGroup.add(seamMesh);

      // Rounded ends
      const capG = new THREE.SphereGeometry(0.040, 12, 12);
      const cap1 = new THREE.Mesh(capG, this.materials.redSeam);
      cap1.position.copy(pts[0]);
      const cap2 = new THREE.Mesh(capG, this.materials.redSeam);
      cap2.position.copy(pts[pts.length - 1]);
      seamGroup.add(cap1, cap2);
    });

    this.torso.add(seamGroup);
  }
}
