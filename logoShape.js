import * as THREE from 'three';

/**
 * Draws the exact rounded-stroke Hebrew letter מ (Mem) matching the milimgames.com logo
 * onto a 2D canvas context centered at (cx, cy) with given half-size `s`.
 */
export function drawMemOnCanvas(ctx, cx, cy, s, color = '#0a1e46') {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = color;
  ctx.lineWidth = s * 0.255;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Main arch: top-left serif -> top horizontal -> rounded corner -> right stem -> bottom bar
  ctx.beginPath();
  ctx.moveTo(-s * 0.44, -s * 0.43);
  ctx.lineTo(-s * 0.20, -s * 0.21);
  ctx.lineTo(s * 0.16, -s * 0.21);
  ctx.quadraticCurveTo(s * 0.42, -s * 0.21, s * 0.42, s * 0.05);
  ctx.lineTo(s * 0.42, s * 0.36);
  ctx.quadraticCurveTo(s * 0.42, s * 0.46, s * 0.30, s * 0.46);
  ctx.lineTo(-s * 0.06, s * 0.46);
  ctx.stroke();

  // Left slanted inner leg branching down-left with slight graceful curve
  ctx.beginPath();
  ctx.moveTo(-s * 0.20, -s * 0.21);
  ctx.quadraticCurveTo(-s * 0.28, s * 0.06, -s * 0.38, s * 0.33);
  ctx.stroke();

  ctx.restore();
}

/**
 * Creates a thick, smooth 3D extruded & sphere-conformed mesh of the Hebrew letter מ
 * so it wraps cleanly across Mili's rounded chest without flat-cardboard overhang.
 */
export function createChestMemMesh({
  scale = 0.29,
  bodyRx = 0.88,
  bodyRy = 0.90,
  bodyRz = 0.66,
  centerY = -0.31,
  color = 0x091d42,
} = {}) {
  const group = new THREE.Group();
  group.name = 'ChestMemEmblem';

  const mat = new THREE.MeshStandardMaterial({
    color,
    roughness: 0.42,
    metalness: 0.05,
  });

  // Note: Three.js 3D Y points UP, whereas Canvas Y points DOWN, so Y is inverted here.
  const ptsArch = [
    new THREE.Vector2(-0.44, 0.43),
    new THREE.Vector2(-0.20, 0.21),
    new THREE.Vector2(0.14, 0.21),
    new THREE.Vector2(0.32, 0.18),
    new THREE.Vector2(0.41, 0.07),
    new THREE.Vector2(0.42, -0.06),
    new THREE.Vector2(0.42, -0.34),
    new THREE.Vector2(0.39, -0.43),
    new THREE.Vector2(0.28, -0.46),
    new THREE.Vector2(-0.07, -0.46),
  ];

  const ptsLeg = [
    new THREE.Vector2(-0.20, 0.21),
    new THREE.Vector2(-0.24, 0.07),
    new THREE.Vector2(-0.30, -0.12),
    new THREE.Vector2(-0.38, -0.33),
  ];

  const tubeRadius = scale * 0.125;

  const buildCurvedStroke = (points2D, name) => {
    const mapped = points2D.map((p) => {
      const x = p.x * scale;
      const y = centerY + p.y * scale;
      // Project onto front ellipsoid dome + slight raised relief
      const nx = x / bodyRx;
      const ny = y / bodyRy;
      const inside = Math.max(0.05, 1 - nx * nx - ny * ny);
      const z = bodyRz * Math.sqrt(inside) + 0.012;
      return new THREE.Vector3(x, y, z);
    });

    const curve = new THREE.CatmullRomCurve3(mapped, false, 'catmullrom', 0.32);
    const geom = new THREE.TubeGeometry(curve, 48, tubeRadius, 14, false);
    const mesh = new THREE.Mesh(geom, mat);
    mesh.name = name;
    mesh.castShadow = true;
    mesh.receiveShadow = true;

    // Rounded end caps so ends match the logo cleanly
    const capGeom = new THREE.SphereGeometry(tubeRadius, 14, 12);
    const capStart = new THREE.Mesh(capGeom, mat);
    capStart.position.copy(mapped[0]);
    const capEnd = new THREE.Mesh(capGeom, mat);
    capEnd.position.copy(mapped[mapped.length - 1]);

    const strokeGroup = new THREE.Group();
    strokeGroup.add(mesh, capStart, capEnd);
    return strokeGroup;
  };

  group.add(buildCurvedStroke(ptsArch, 'MemArch'));
  group.add(buildCurvedStroke(ptsLeg, 'MemLeg'));

  return group;
}
