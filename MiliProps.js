import * as THREE from 'three';

/**
 * Modular library of perfectly fitted 3D hats, eyewear, neck/back wearables, and held props
 * engineered to match Mili's exact head curvature (capPivot), eye sockets, chest, and glove grips.
 */

export const HEADWEAR_OPTIONS = [
  { id: 'cap', label: 'Baseball Cap' },
  { id: 'backwardCap', label: 'Backward Cap' },
  { id: 'yarmulka', label: 'Blue Yarmulka' },
  { id: 'velvetKippah', label: 'Velvet Kippah' },
  { id: 'crown', label: 'Gold Crown' },
  { id: 'topHat', label: 'Top Hat' },
  { id: 'propellerBeanie', label: 'Propeller Hat' },
  { id: 'partyHat', label: 'Party Hat' },
  { id: 'chefHat', label: 'Chef Toque' },
  { id: 'beanie', label: 'Knit Beanie' },
  { id: 'headband', label: 'Sweatband' },
  { id: 'none', label: 'No Hat' },
];

export const EYEWEAR_OPTIONS = [
  { id: 'none', label: 'No Glasses' },
  { id: 'shades', label: 'Aviator Shades' },
  { id: 'round', label: 'Scholar Glasses' },
  { id: 'star', label: 'Star Shades' },
];

export const NECKWEAR_OPTIONS = [
  { id: 'none', label: 'None' },
  { id: 'bowtie', label: 'Bow Tie' },
  { id: 'medal', label: 'Gold Medal' },
  { id: 'cape', label: 'Hero Cape' },
];

export const PROP_OPTIONS = [
  { id: 'bat', label: 'Baseball Bat' },
  { id: 'trophy', label: 'Gold Trophy' },
  { id: 'mic', label: 'Stage Mic' },
  { id: 'flag', label: 'Milim Pennant' },
  { id: 'megaphone', label: 'Megaphone' },
  { id: 'goldenBall', label: 'Gold Baseball' },
  { id: 'none', label: 'No Prop' },
];

export const COLOR_PRESET_OPTIONS = [
  { id: 'classic', label: 'Classic Navy', swatch: '#091d42' },
  { id: 'royal', label: 'Royal Blue', swatch: '#1d4ed8' },
  { id: 'crimson', label: 'Crimson Red', swatch: '#b91c1c' },
  { id: 'emerald', label: 'Emerald Turf', swatch: '#047857' },
  { id: 'obsidian', label: 'Jet Black', swatch: '#111827' },
  { id: 'ice', label: 'Clean White', swatch: '#e2e8f0' },
];

/**
 * Builds extra headwear items mounted inside Mili's capPivot (0, 0.56, -0.02)
 * so every hat inherits cap spring physics cleanly.
 */
export function createExtraHeadwear({ capTwillMat, capTrimMat, gloveMat, redSeamMat, navyDarkMat }) {
  const items = {};
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xf7be14, roughness: 0.24, metalness: 0.72 });
  const darkWoolMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.78, metalness: 0.04 });
  const velvetMat = new THREE.MeshStandardMaterial({ color: 0x0b1020, roughness: 0.92, metalness: 0.02 });
  const cyanMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.35, metalness: 0.12 });

  // 1. Black Velvet Kippah with subtle gold trim (mounted on torso crown, returned separately if needed — or inside capPivot!)
  const velvetKippah = new THREE.Group();
  velvetKippah.name = 'VelvetKippah';
  const vkGeom = new THREE.SphereGeometry(1, 44, 20, 0, Math.PI * 2, 0, Math.PI * 0.30);
  vkGeom.scale(0.68, 0.60, 0.52);
  const vkDome = new THREE.Mesh(vkGeom, velvetMat);
  vkDome.castShadow = true;
  velvetKippah.add(vkDome);
  const vkRimY = 0.60 * Math.cos(Math.PI * 0.30);
  const vkRim = new THREE.Mesh(new THREE.TorusGeometry(1, 0.015, 10, 44), goldMat);
  vkRim.rotation.x = Math.PI * 0.5;
  vkRim.scale.set(0.68 * Math.sin(Math.PI * 0.30), 0.52 * Math.sin(Math.PI * 0.30), 1);
  vkRim.position.y = vkRimY;
  velvetKippah.add(vkRim);
  velvetKippah.position.set(0, -0.20, 0.02);
  velvetKippah.visible = false;
  items.velvetKippah = velvetKippah;

  // 2. Champion Gold Crown with jewel cabochons
  const crown = new THREE.Group();
  crown.name = 'GoldCrown';
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.42, 0.22, 32, 1, true), goldMat);
  band.material.side = THREE.DoubleSide;
  band.position.y = 0.22;
  band.castShadow = true;
  crown.add(band);

  const crownVelvet = new THREE.Mesh(
    new THREE.SphereGeometry(0.41, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.5),
    redSeamMat
  );
  crownVelvet.position.y = 0.18;
  crown.add(crownVelvet);

  const crownRim = new THREE.Mesh(new THREE.TorusGeometry(0.425, 0.032, 12, 36), goldMat);
  crownRim.rotation.x = Math.PI * 0.5;
  crownRim.position.y = 0.12;
  crown.add(crownRim);

  const jewelColors = [0xef4444, 0x38bdf8, 0x10b981];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.095, 0.22, 12), goldMat);
    spike.position.set(Math.sin(a) * 0.44, 0.38, Math.cos(a) * 0.44);
    spike.rotation.z = -Math.sin(a) * 0.15;
    spike.rotation.x = Math.cos(a) * 0.15;
    spike.castShadow = true;
    crown.add(spike);

    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.038, 12, 10), goldMat);
    orb.position.set(Math.sin(a) * 0.46, 0.49, Math.cos(a) * 0.46);
    crown.add(orb);

    const gemMat = new THREE.MeshStandardMaterial({
      color: jewelColors[i % jewelColors.length],
      roughness: 0.12,
      metalness: 0.3,
    });
    const gem = new THREE.Mesh(new THREE.SphereGeometry(0.032, 12, 10), gemMat);
    gem.scale.set(1, 1.2, 0.65);
    gem.position.set(Math.sin(a) * 0.445, 0.22, Math.cos(a) * 0.445);
    gem.lookAt(Math.sin(a) * 2, 0.22, Math.cos(a) * 2);
    crown.add(gem);
  }
  crown.position.set(0, 0.14, 0.02);
  crown.visible = false;
  items.crown = crown;

  // 3. Classic Top Hat
  const topHat = new THREE.Group();
  topHat.name = 'TopHat';
  const thBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.72, 0.038, 36), darkWoolMat);
  thBrim.scale.set(1.0, 1.0, 1.04);
  thBrim.position.y = 0.18;
  thBrim.castShadow = true;
  topHat.add(thBrim);

  const thBody = new THREE.Mesh(new THREE.CylinderGeometry(0.49, 0.44, 0.56, 32), darkWoolMat);
  thBody.position.y = 0.47;
  thBody.castShadow = true;
  topHat.add(thBody);

  const thRibbon = new THREE.Mesh(new THREE.CylinderGeometry(0.456, 0.446, 0.10, 32), capTrimMat);
  thRibbon.position.y = 0.25;
  topHat.add(thRibbon);

  const thRim = new THREE.Mesh(new THREE.TorusGeometry(0.49, 0.02, 10, 32), darkWoolMat);
  thRim.rotation.x = Math.PI * 0.5;
  thRim.position.y = 0.75;
  topHat.add(thRim);
  topHat.position.set(0, 0.06, 0.02);
  topHat.visible = false;
  items.topHat = topHat;

  // 4. Spinning Propeller Beanie
  const propBeanie = new THREE.Group();
  propBeanie.name = 'PropellerBeanie';
  const panelColors = [redSeamMat, capTrimMat, cyanMat, capTwillMat];
  for (let i = 0; i < 4; i++) {
    const q = new THREE.Mesh(
      new THREE.SphereGeometry(0.64, 20, 16, i * Math.PI * 0.5, Math.PI * 0.5, 0, Math.PI * 0.52),
      panelColors[i]
    );
    q.scale.set(1.03, 0.82, 1.05);
    q.castShadow = true;
    propBeanie.add(q);
  }
  const pbBand = new THREE.Mesh(new THREE.TorusGeometry(0.64, 0.036, 12, 40), navyDarkMat);
  pbBand.rotation.x = Math.PI * 0.5;
  pbBand.scale.set(1.03, 1.05, 1);
  pbBand.position.y = -0.02;
  propBeanie.add(pbBand);

  const propShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.10, 12), goldMat);
  propShaft.position.y = 0.56;
  propBeanie.add(propShaft);

  const propellerPivot = new THREE.Group();
  propellerPivot.name = 'PropellerRotor';
  propellerPivot.position.y = 0.61;
  for (let b = 0; b < 2; b++) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.015, 0.08), b === 0 ? capTrimMat : redSeamMat);
    blade.position.x = b === 0 ? 0.23 : -0.23;
    blade.rotation.x = b === 0 ? 0.24 : -0.24;
    propellerPivot.add(blade);
  }
  const propCap = new THREE.Mesh(new THREE.SphereGeometry(0.04, 12, 10), goldMat);
  propellerPivot.add(propCap);
  propBeanie.add(propellerPivot);
  propBeanie.visible = false;
  items.propellerBeanie = propBeanie;
  items.propellerRotor = propellerPivot;

  // 5. Celebration Party Hat
  const partyHat = new THREE.Group();
  partyHat.name = 'PartyHat';
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.38, 0.68, 28), capTwillMat);
  cone.position.y = 0.46;
  cone.castShadow = true;
  partyHat.add(cone);
  const phRing = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.036, 12, 28), capTrimMat);
  phRing.rotation.x = Math.PI * 0.5;
  phRing.position.y = 0.13;
  partyHat.add(phRing);
  const phStripe = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.022, 10, 24), redSeamMat);
  phStripe.rotation.x = Math.PI * 0.5;
  phStripe.position.y = 0.38;
  partyHat.add(phStripe);
  const pom = new THREE.Mesh(new THREE.SphereGeometry(0.085, 14, 12), gloveMat);
  pom.position.y = 0.81;
  partyHat.add(pom);
  partyHat.position.set(0, 0.12, 0.02);
  partyHat.visible = false;
  items.partyHat = partyHat;

  // 6. Puffy Chef Toque
  const chefHat = new THREE.Group();
  chefHat.name = 'ChefHat';
  const chBand = new THREE.Mesh(new THREE.CylinderGeometry(0.50, 0.52, 0.24, 28), gloveMat);
  chBand.position.y = 0.22;
  chBand.castShadow = true;
  chefHat.add(chBand);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const puff = new THREE.Mesh(new THREE.SphereGeometry(0.27, 16, 14), gloveMat);
    puff.position.set(Math.sin(a) * 0.24, 0.46, Math.cos(a) * 0.24);
    puff.scale.set(1, 1.15, 1);
    puff.castShadow = true;
    chefHat.add(puff);
  }
  const topPuff = new THREE.Mesh(new THREE.SphereGeometry(0.32, 18, 14), gloveMat);
  topPuff.position.y = 0.52;
  topPuff.scale.set(1.15, 0.85, 1.15);
  chefHat.add(topPuff);
  chefHat.position.set(0, 0.08, 0.02);
  chefHat.visible = false;
  items.chefHat = chefHat;

  // 7. Cozy Ribbed Knit Pom Beanie
  const beanie = new THREE.Group();
  beanie.name = 'KnitBeanie';
  const bDome = new THREE.Mesh(
    new THREE.SphereGeometry(0.67, 36, 20, 0, Math.PI * 2, 0, Math.PI * 0.56),
    capTwillMat
  );
  bDome.scale.set(1.03, 0.92, 1.05);
  bDome.castShadow = true;
  beanie.add(bDome);
  const bCuff = new THREE.Mesh(new THREE.TorusGeometry(0.67, 0.075, 14, 36), capTrimMat);
  bCuff.rotation.x = Math.PI * 0.5;
  bCuff.scale.set(1.04, 1.06, 1.15);
  bCuff.position.y = -0.02;
  bCuff.castShadow = true;
  beanie.add(bCuff);
  const bPom = new THREE.Mesh(new THREE.SphereGeometry(0.125, 16, 14), gloveMat);
  bPom.position.y = 0.66;
  bPom.castShadow = true;
  beanie.add(bPom);
  beanie.visible = false;
  items.beanie = beanie;

  // 8. Athletic Sweatband
  const headband = new THREE.Group();
  headband.name = 'Sweatband';
  const hbMain = new THREE.Mesh(new THREE.CylinderGeometry(0.70, 0.72, 0.14, 40, 1, true), capTwillMat);
  hbMain.material.side = THREE.DoubleSide;
  hbMain.scale.set(1.04, 1, 0.96);
  hbMain.position.y = -0.05;
  headband.add(hbMain);
  const hbStripe = new THREE.Mesh(new THREE.TorusGeometry(0.71, 0.018, 10, 40), capTrimMat);
  hbStripe.rotation.x = Math.PI * 0.5;
  hbStripe.scale.set(1.04, 0.96, 1);
  hbStripe.position.y = -0.05;
  headband.add(hbStripe);
  headband.visible = false;
  items.headband = headband;

  return items;
}

/**
 * Builds perfectly aligned 3D Eyewear mounted on Mili's face group.
 */
export function createEyewearGroup(goldMat, navyDarkMat) {
  const group = new THREE.Group();
  group.name = 'EyewearGroup';
  // EyeSockets sit at (±0.175, 0.195, 0.539), upperLid extends to z ~ 0.701 => 0.728 gives clean clearance
  group.position.set(0, 0.20, 0.728);

  const aviatorGoldMat = new THREE.MeshStandardMaterial({
    color: 0xf4c44e,
    roughness: 0.16,
    metalness: 0.88,
  });
  const templeTipMat = new THREE.MeshStandardMaterial({
    color: 0x111827,
    roughness: 0.42,
    metalness: 0.1,
  });
  const aviatorLensMat = new THREE.MeshPhysicalMaterial({
    color: 0x0b1628,
    emissive: 0x04101d,
    emissiveIntensity: 0.25,
    roughness: 0.05,
    metalness: 0.34,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    reflectivity: 1.0,
    transparent: true,
    opacity: 0.86,
    side: THREE.DoubleSide,
  });
  const clearLensMat = new THREE.MeshPhysicalMaterial({
    color: 0xdbeafe,
    roughness: 0.05,
    metalness: 0.0,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.28,
  });

  // 1. Classic Teardrop Pilot Aviator Sunglasses
  const shades = new THREE.Group();
  shades.name = 'EyewearShades';

  // Helper to trace seamless closed asymmetric teardrop lens in (lx, ly) where +lx is outward, -lx is toward nose
  const makeAviatorShape = (sign) => {
    const pts = [
      new THREE.Vector3(-0.116 * sign, 0.088, 0),
      new THREE.Vector3(-0.020 * sign, 0.102, 0),
      new THREE.Vector3(0.095 * sign, 0.094, 0),
      new THREE.Vector3(0.155 * sign, 0.056, 0),
      new THREE.Vector3(0.164 * sign, -0.018, 0),
      new THREE.Vector3(0.128 * sign, -0.106, 0),
      new THREE.Vector3(0.055 * sign, -0.146, 0),
      new THREE.Vector3(-0.032 * sign, -0.124, 0),
      new THREE.Vector3(-0.104 * sign, -0.054, 0),
      new THREE.Vector3(-0.128 * sign, 0.022, 0),
    ];
    if (sign < 0) pts.reverse();
    const curve = new THREE.CatmullRomCurve3(pts, true, 'centripetal', 0.5);
    const sampled3 = curve.getSpacedPoints(56);
    const shape = new THREE.Shape(sampled3.map((p) => new THREE.Vector2(p.x, p.y)));
    return { shape, sampled3 };
  };

  [-1, 1].forEach((side) => {
    const lensGroup = new THREE.Group();
    const lgPos = new THREE.Vector3(side * 0.194, -0.014, -0.008);
    const lgRotY = side * 0.18;
    const lgRotX = 0.04;
    lensGroup.position.copy(lgPos);
    lensGroup.rotation.set(lgRotX, lgRotY, 0);
    shades.add(lensGroup);

    const { shape, sampled3 } = makeAviatorShape(side);

    // Subtle domed aviator lens glass
    const lensGeom = new THREE.ShapeGeometry(shape, 24);
    const lPos = lensGeom.attributes.position;
    for (let i = 0; i < lPos.count; i++) {
      const lx = lPos.getX(i);
      const ly = lPos.getY(i);
      const r2 = Math.min(1, (lx * lx + ly * ly) / 0.028);
      lPos.setZ(i, 0.016 * (1 - r2));
    }
    lensGeom.computeVertexNormals();
    const lens = new THREE.Mesh(lensGeom, aviatorLensMat);
    lensGroup.add(lens);

    // Thin precision metallic gold wire rim following exact teardrop contour
    const rimPts3 = sampled3.map((p) => {
      const r2 = Math.min(1, (p.x * p.x + p.y * p.y) / 0.028);
      return new THREE.Vector3(p.x, p.y, 0.016 * (1 - r2));
    });
    const rimCurve = new THREE.CatmullRomCurve3(rimPts3, true);
    const rimMesh = new THREE.Mesh(new THREE.TubeGeometry(rimCurve, 64, 0.0095, 10, true), aviatorGoldMat);
    rimMesh.castShadow = true;
    lensGroup.add(rimMesh);

    // Sleek hinge lug at outer top corner
    const lugLocal = new THREE.Vector3(side * 0.160, 0.056, -0.002);
    const lug = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.018, 0.024), aviatorGoldMat);
    lug.position.copy(lugLocal);
    lensGroup.add(lug);

    // Compute exact hinge start in EyewearGroup space so temple arm connects with zero gap
    const hingeInGroup = lugLocal
      .clone()
      .applyEuler(new THREE.Euler(lgRotX, lgRotY, 0))
      .add(lgPos);

    // Nose pad arm & soft translucent pad
    const pad = new THREE.Mesh(new THREE.SphereGeometry(0.013, 10, 8), clearLensMat);
    pad.scale.set(0.65, 1.3, 0.55);
    pad.position.set(-side * 0.120, -0.018, -0.014);
    lensGroup.add(pad);

    // Temple arm starting directly at hingeInGroup and sweeping smoothly around Mili's head
    const armWorldPts = [hingeInGroup];
    for (let s = 1; s <= 10; s++) {
      const t = s / 10;
      const wz = THREE.MathUtils.lerp(0.728 + hingeInGroup.z, 0.10, t);
      const wy = THREE.MathUtils.lerp(0.20 + hingeInGroup.y, 0.255, t) - (t > 0.72 ? (t - 0.72) * 0.18 : 0);
      const ny = wy / 0.88;
      const nz = wz / 0.63;
      const radX = 0.88 * Math.sqrt(Math.max(0.08, 1 - ny * ny - nz * nz));
      const wx = side * Math.max(Math.abs(hingeInGroup.x), radX + 0.028);
      armWorldPts.push(new THREE.Vector3(wx, wy - 0.20, wz - 0.728));
    }
    const armCurve = new THREE.CatmullRomCurve3(armWorldPts);
    const armMetal = new THREE.Mesh(new THREE.TubeGeometry(armCurve, 24, 0.0085, 8, false), aviatorGoldMat);
    armMetal.castShadow = true;
    shades.add(armMetal);

    // Sleek dark temple tip ear sock
    const tipCurve = new THREE.CatmullRomCurve3(armWorldPts.slice(6));
    const tipMesh = new THREE.Mesh(new THREE.TubeGeometry(tipCurve, 10, 0.012, 8, false), templeTipMat);
    shades.add(tipMesh);
  });

  // Signature Aviator Double Bridge: curved top sweat bar + lower nose bridge
  const browBarCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.185, 0.088, -0.012),
    new THREE.Vector3(-0.08, 0.096, 0.014),
    new THREE.Vector3(0, 0.098, 0.020),
    new THREE.Vector3(0.08, 0.096, 0.014),
    new THREE.Vector3(0.185, 0.088, -0.012),
  ]);
  const browBar = new THREE.Mesh(new THREE.TubeGeometry(browBarCurve, 24, 0.0095, 10, false), aviatorGoldMat);
  shades.add(browBar);

  const noseBridgeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.070, 0.020, 0.012),
    new THREE.Vector3(0, 0.036, 0.026),
    new THREE.Vector3(0.070, 0.020, 0.012),
  ]);
  const noseBridge = new THREE.Mesh(new THREE.TubeGeometry(noseBridgeCurve, 16, 0.0085, 8, false), aviatorGoldMat);
  shades.add(noseBridge);

  shades.visible = false;
  group.add(shades);

  // Helper for curved temple arms hugging Mili's spherical head (rx=0.88, rz=0.63)
  const addCurvedTemples = (targetGroup, startX, startY, startZ, endZ, mat, tipMat = null) => {
    [-1, 1].forEach((side) => {
      const hingePt = new THREE.Vector3(side * startX, startY, startZ);
      const pts = [hingePt];
      for (let s = 1; s <= 10; s++) {
        const t = s / 10;
        const wz = THREE.MathUtils.lerp(0.728 + hingePt.z, endZ, t);
        const wy = THREE.MathUtils.lerp(0.20 + hingePt.y, 0.255, t) - (t > 0.72 ? (t - 0.72) * 0.18 : 0);
        const ny = wy / 0.88;
        const nz = wz / 0.63;
        const radX = 0.88 * Math.sqrt(Math.max(0.08, 1 - ny * ny - nz * nz));
        const wx = side * Math.max(Math.abs(hingePt.x), radX + 0.028);
        pts.push(new THREE.Vector3(wx, wy - 0.20, wz - 0.728));
      }
      const armCurve = new THREE.CatmullRomCurve3(pts);
      const armMesh = new THREE.Mesh(new THREE.TubeGeometry(armCurve, 22, 0.009, 8, false), mat);
      armMesh.castShadow = true;
      targetGroup.add(armMesh);
      if (tipMat) {
        const tipCurve = new THREE.CatmullRomCurve3(pts.slice(6));
        targetGroup.add(new THREE.Mesh(new THREE.TubeGeometry(tipCurve, 10, 0.012, 8, false), tipMat));
      }
    });
  };

  // 2. Scholar Round Glasses
  const round = new THREE.Group();
  round.name = 'EyewearRound';
  [-1, 1].forEach((side) => {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.155, 0.016, 10, 32), navyDarkMat);
    rim.position.set(side * 0.188, 0, -0.010);
    rim.rotation.y = side * 0.16;
    round.add(rim);

    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.148, 28), clearLensMat);
    lens.position.set(side * 0.188, 0, -0.010);
    lens.rotation.y = side * 0.16;
    round.add(lens);
  });
  addCurvedTemples(round, 0.340, 0.010, -0.032, 0.10, navyDarkMat);
  const rBridge = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.011, 8, 16, Math.PI), navyDarkMat);
  rBridge.position.set(0, 0.015, 0.008);
  round.add(rBridge);
  round.visible = false;
  group.add(round);

  // 3. Superstar Gold Star Shades
  const star = new THREE.Group();
  star.name = 'EyewearStar';
  const starShape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 - Math.PI * 0.5;
    const rad = i % 2 === 0 ? 0.165 : 0.075;
    const x = Math.cos(a) * rad;
    const y = Math.sin(a) * rad;
    if (i === 0) starShape.moveTo(x, y);
    else starShape.lineTo(x, y);
  }
  starShape.closePath();
  const starGeom = new THREE.ExtrudeGeometry(starShape, { depth: 0.016, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.006 });
  [-1, 1].forEach((side) => {
    const sMesh = new THREE.Mesh(starGeom, aviatorGoldMat);
    sMesh.position.set(side * 0.192, 0, -0.012);
    sMesh.rotation.y = side * 0.18;
    star.add(sMesh);
  });
  addCurvedTemples(star, 0.342, 0.030, -0.030, 0.10, aviatorGoldMat, templeTipMat);
  const stBridge = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.12, 10), aviatorGoldMat);
  stBridge.rotation.z = Math.PI * 0.5;
  stBridge.position.set(0, 0.02, 0.010);
  star.add(stBridge);
  star.visible = false;
  group.add(star);

  return { group, options: { shades, round, star } };
}

/**
 * Builds Chest / Back Neckwear & Hero Cape mounted inside torso.
 */
export function createNeckwearGroup(goldMat, redSeamMat, twillMat) {
  const group = new THREE.Group();
  group.name = 'NeckwearGroup';

  // 1. Dapper Bow Tie (tucked cleanly between chin and chest מ)
  const bowtie = new THREE.Group();
  bowtie.name = 'BowTie';
  bowtie.position.set(0, -0.22, 0.625);
  bowtie.rotation.x = 0.24;
  [-1, 1].forEach((side) => {
    const wing = new THREE.Mesh(new THREE.ConeGeometry(0.072, 0.13, 14), redSeamMat);
    wing.rotation.z = side * Math.PI * 0.5;
    wing.scale.set(1, 1, 0.45);
    wing.position.x = side * 0.065;
    wing.castShadow = true;
    bowtie.add(wing);
  });
  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.036, 14, 12), goldMat);
  knot.scale.set(0.95, 1.05, 0.72);
  bowtie.add(knot);
  bowtie.visible = false;
  group.add(bowtie);

  // 2. Champion Gold Medal + Ribbon
  const medal = new THREE.Group();
  medal.name = 'GoldMedal';
  const ribbonCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.22, 0.18, 0.58),
    new THREE.Vector3(-0.10, -0.14, 0.635),
    new THREE.Vector3(0, -0.25, 0.64),
    new THREE.Vector3(0.10, -0.14, 0.635),
    new THREE.Vector3(0.22, 0.18, 0.58),
  ]);
  const ribbon = new THREE.Mesh(new THREE.TubeGeometry(ribbonCurve, 24, 0.022, 8, false), redSeamMat);
  medal.add(ribbon);
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.024, 28), goldMat);
  disc.rotation.x = Math.PI * 0.5 + 0.25;
  disc.position.set(0, -0.29, 0.635);
  disc.castShadow = true;
  medal.add(disc);
  medal.visible = false;
  group.add(medal);

  // 3. Dramatic Hero Cape draped down the back (with animated flutter pivot!)
  const capePivot = new THREE.Group();
  capePivot.name = 'HeroCape';
  capePivot.position.set(0, 0.26, -0.58);
  capePivot.rotation.x = 0.18;

  const capeShape = new THREE.Shape();
  capeShape.moveTo(-0.36, 0);
  capeShape.quadraticCurveTo(0, 0.06, 0.36, 0);
  capeShape.lineTo(0.68, -1.18);
  capeShape.quadraticCurveTo(0, -1.30, -0.68, -1.18);
  capeShape.closePath();

  const capeGeom = new THREE.ExtrudeGeometry(capeShape, {
    depth: 0.02,
    bevelEnabled: true,
    bevelSize: 0.01,
    bevelThickness: 0.01,
  });
  const capeMat = new THREE.MeshStandardMaterial({
    color: 0xd41f27,
    roughness: 0.62,
    metalness: 0.04,
    side: THREE.DoubleSide,
  });
  const capeMesh = new THREE.Mesh(capeGeom, capeMat);
  capeMesh.castShadow = true;
  capePivot.add(capeMesh);

  // Gold shoulder clasp & collar trim
  const claspL = new THREE.Mesh(new THREE.SphereGeometry(0.055, 14, 12), goldMat);
  claspL.position.set(-0.36, 0.0, 0.02);
  const claspR = new THREE.Mesh(new THREE.SphereGeometry(0.055, 14, 12), goldMat);
  claspR.position.set(0.36, 0.0, 0.02);
  capePivot.add(claspL, claspR);

  capePivot.visible = false;
  group.add(capePivot);

  return { group, capePivot, options: { bowtie, medal, cape: capePivot } };
}

/**
 * Builds 5 additional props aligned cleanly with the bat's 1.48-unit ground-lean & handR grip.
 */
export function createExtraProps({ woodMat, navyDarkMat, redSeamMat, gloveMat, badgeMat }) {
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xf7be14, roughness: 0.22, metalness: 0.78 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe5e7eb, roughness: 0.18, metalness: 0.85 });
  const props = {};

  // 1. Gold Championship Trophy (length ~1.48 so groundLean & handR match cleanly!)
  const trophy = new THREE.Group();
  trophy.name = 'PropTrophy';
  const tStem = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.046, 0.72, 20), navyDarkMat);
  tStem.position.y = 0.36;
  trophy.add(tStem);
  const cupPts = [
    new THREE.Vector2(0.0, 0.72),
    new THREE.Vector2(0.24, 0.74),
    new THREE.Vector2(0.22, 0.84),
    new THREE.Vector2(0.09, 0.96),
    new THREE.Vector2(0.22, 1.18),
    new THREE.Vector2(0.30, 1.45),
    new THREE.Vector2(0.27, 1.47),
    new THREE.Vector2(0.0, 1.38),
  ];
  const cup = new THREE.Mesh(new THREE.LatheGeometry(cupPts, 28), goldMat);
  cup.castShadow = true;
  trophy.add(cup);
  [-1, 1].forEach((side) => {
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.024, 10, 20, Math.PI * 1.15), goldMat);
    handle.position.set(side * 0.24, 1.24, 0);
    handle.rotation.z = side < 0 ? Math.PI * 0.45 : -Math.PI * 1.45;
    trophy.add(handle);
  });
  trophy.visible = false;
  props.trophy = trophy;

  // 2. Stage Microphone
  const mic = new THREE.Group();
  mic.name = 'PropMic';
  const mHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.036, 1.12, 24), navyDarkMat);
  mHandle.position.y = 0.56;
  mHandle.castShadow = true;
  mic.add(mHandle);
  const mCollar = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.018, 10, 24), goldMat);
  mCollar.rotation.x = Math.PI * 0.5;
  mCollar.position.y = 1.12;
  mic.add(mCollar);
  const mHead = new THREE.Mesh(new THREE.SphereGeometry(0.155, 24, 18), chromeMat);
  mHead.position.y = 1.28;
  mHead.castShadow = true;
  mic.add(mHead);
  mic.visible = false;
  props.mic = mic;

  // 3. Milim Pennant Flag
  const flag = new THREE.Group();
  flag.name = 'PropFlag';
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 1.44, 16), woodMat);
  pole.position.y = 0.72;
  pole.castShadow = true;
  flag.add(pole);
  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.055, 14, 12), goldMat);
  finial.position.y = 1.46;
  flag.add(finial);
  const penShape = new THREE.Shape();
  penShape.moveTo(0, 0);
  penShape.lineTo(0.72, -0.18);
  penShape.lineTo(0, -0.38);
  penShape.closePath();
  const pen = new THREE.Mesh(
    new THREE.ExtrudeGeometry(penShape, { depth: 0.016, bevelEnabled: false }),
    navyDarkMat
  );
  pen.position.set(0.02, 1.38, -0.008);
  pen.castShadow = true;
  flag.add(pen);
  const penBadge = new THREE.Mesh(new THREE.CircleGeometry(0.11, 24), badgeMat);
  penBadge.position.set(0.24, 1.19, 0.012);
  flag.add(penBadge);
  flag.visible = false;
  props.flag = flag;

  // 4. Hype Megaphone
  const megaphone = new THREE.Group();
  megaphone.name = 'PropMegaphone';
  const mgStick = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.034, 0.92, 18), navyDarkMat);
  mgStick.position.y = 0.46;
  megaphone.add(mgStick);
  const mgCone = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.075, 0.56, 28, 1, true), redSeamMat);
  mgCone.material.side = THREE.DoubleSide;
  mgCone.position.y = 1.18;
  mgCone.castShadow = true;
  megaphone.add(mgCone);
  const mgRim = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.024, 10, 28), goldMat);
  mgRim.rotation.x = Math.PI * 0.5;
  mgRim.position.y = 1.46;
  megaphone.add(mgRim);
  megaphone.visible = false;
  props.megaphone = megaphone;

  // 5. Golden Collector's Baseball on Trophy Stand
  const goldenBall = new THREE.Group();
  goldenBall.name = 'PropGoldenBall';
  const gbStand = new THREE.Mesh(new THREE.CylinderGeometry(0.040, 0.044, 1.05, 18), navyDarkMat);
  gbStand.position.y = 0.525;
  goldenBall.add(gbStand);
  const gbOrb = new THREE.Mesh(new THREE.SphereGeometry(0.22, 28, 22), goldMat);
  gbOrb.position.y = 1.24;
  gbOrb.castShadow = true;
  goldenBall.add(gbOrb);
  [-1, 1].forEach((side) => {
    const seamPts = [];
    for (let i = 0; i <= 20; i++) {
      const t = (i / 20) * Math.PI - Math.PI * 0.5;
      const x = side * (0.14 - Math.cos(t) * 0.04);
      const y = 1.24 + Math.sin(t) * 0.16;
      const z = Math.sqrt(Math.max(0.005, 0.22 * 0.22 - x * x - (y - 1.24) ** 2)) + 0.005;
      seamPts.push(new THREE.Vector3(x, y, z));
    }
    const seam = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(seamPts), 20, 0.012, 8, false), redSeamMat);
    goldenBall.add(seam);
  });
  goldenBall.visible = false;
  props.goldenBall = goldenBall;

  return props;
}
