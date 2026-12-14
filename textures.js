import * as THREE from 'three';
import { drawMemOnCanvas } from './logoShape.js';

function makeCanvas(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return { canvas, ctx: canvas.getContext('2d') };
}

/**
 * Generates pebbled cream baseball leather color + bump + roughness maps.
 */
export function createLeatherTextures() {
  const size = 512;
  const { canvas: colCanvas, ctx: colCtx } = makeCanvas(size, size);
  const { canvas: bumpCanvas, ctx: bumpCtx } = makeCanvas(size, size);

  colCtx.fillStyle = '#f2e6cf';
  colCtx.fillRect(0, 0, size, size);

  bumpCtx.fillStyle = '#808080';
  bumpCtx.fillRect(0, 0, size, size);

  // Subtle organic leather pebble noise
  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < 6500; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 1.2 + rand() * 2.8;
    const shade = rand();
    colCtx.fillStyle = shade > 0.5 ? 'rgba(255,252,244,0.16)' : 'rgba(222,208,184,0.15)';
    colCtx.beginPath();
    colCtx.arc(x, y, r, 0, Math.PI * 2);
    colCtx.fill();

    const g = Math.floor(110 + shade * 45);
    bumpCtx.fillStyle = `rgba(${g},${g},${g},0.35)`;
    bumpCtx.beginPath();
    bumpCtx.arc(x, y, r, 0, Math.PI * 2);
    bumpCtx.fill();
  }

  const map = new THREE.CanvasTexture(colCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 2);

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(2, 2);

  return { map, bumpMap };
}

/**
 * Generates woven navy twill fabric bump & color texture for cap, sleeves, pants, and sneakers.
 */
export function createTwillTextures() {
  const size = 256;
  const { canvas: colCanvas, ctx: colCtx } = makeCanvas(size, size);
  const { canvas: bumpCanvas, ctx: bumpCtx } = makeCanvas(size, size);

  colCtx.fillStyle = '#142a57';
  colCtx.fillRect(0, 0, size, size);

  bumpCtx.fillStyle = '#787878';
  bumpCtx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y += 4) {
    for (let x = 0; x < size; x += 4) {
      const diag = ((x + y) / 4) % 2 === 0;
      colCtx.fillStyle = diag ? 'rgba(28,55,108,0.28)' : 'rgba(10,22,48,0.28)';
      colCtx.fillRect(x, y, 3, 3);
      bumpCtx.fillStyle = diag ? '#989898' : '#646464';
      bumpCtx.fillRect(x, y, 3, 3);
    }
  }

  const map = new THREE.CanvasTexture(colCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(4, 4);

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(4, 4);

  return { map, bumpMap };
}

/**
 * Generates the exact circular Mili emblem badge texture (used on cap, wristbands, sneakers, and bat).
 */
export function createBadgeTexture(size = 512) {
  const { canvas, ctx } = makeCanvas(size, size);
  const cx = size / 2;
  const cy = size / 2;
  const r = size * 0.465;

  ctx.clearRect(0, 0, size, size);

  // Cream circle base
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = '#f5efe2';
  ctx.fill();

  // Clip interior for red wavy seams
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r - size * 0.028, 0, Math.PI * 2);
  ctx.clip();

  const drawWavySeam = (side) => {
    ctx.strokeStyle = '#d41f27';
    ctx.lineWidth = size * 0.048;
    ctx.lineCap = 'round';
    ctx.beginPath();
    const steps = 48;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const y = cy - r * 0.82 + t * (r * 1.64);
      // Match Mili's body )( baseball curvature: closest near middle (clear of מ), flaring outward to rim at top/bottom
      const curve = Math.cos((t - 0.5) * Math.PI) * (r * 0.22);
      const wave = Math.sin(t * Math.PI * 8) * (size * 0.012);
      const x = cx + side * (r * 0.75 - curve + wave);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  };

  drawWavySeam(-1);
  drawWavySeam(1);
  ctx.restore();

  // Golden yellow border ring drawn cleanly on top
  ctx.beginPath();
  ctx.arc(cx, cy, r - size * 0.014, 0, Math.PI * 2);
  ctx.lineWidth = size * 0.062;
  ctx.strokeStyle = '#f5bf14';
  ctx.stroke();

  // Crisp navy Hebrew מ centered with generous breathing room from both red seams
  drawMemOnCanvas(ctx, cx, cy + size * 0.008, size * 0.295, '#091d42');

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/**
 * Generates warm, friendly honey-amber radial iris + soulful pupil + dual catchlights.
 */
export function createIrisTexture(size = 512) {
  const { canvas, ctx } = makeCanvas(size, size);
  const cx = size / 2;
  const cy = size / 2;

  // Soft warm sclera background
  ctx.fillStyle = '#fcfaf4';
  ctx.fillRect(0, 0, size, size);

  // Outer iris circle
  const irisR = size * 0.45;
  const grad = ctx.createRadialGradient(cx, cy, irisR * 0.25, cx, cy, irisR);
  grad.addColorStop(0.0, '#d98936');
  grad.addColorStop(0.42, '#9e4f16');
  grad.addColorStop(0.76, '#4d1f07');
  grad.addColorStop(0.92, '#240c03');
  grad.addColorStop(1.0, '#120602');

  ctx.beginPath();
  ctx.arc(cx, cy, irisR, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();

  // Warm lower-iris bounce glow
  const bounceGrad = ctx.createRadialGradient(cx, cy + irisR * 0.42, irisR * 0.05, cx, cy + irisR * 0.42, irisR * 0.62);
  bounceGrad.addColorStop(0.0, 'rgba(255, 198, 110, 0.36)');
  bounceGrad.addColorStop(1.0, 'rgba(255, 198, 110, 0.0)');
  ctx.beginPath();
  ctx.arc(cx, cy, irisR * 0.92, 0, Math.PI * 2);
  ctx.fillStyle = bounceGrad;
  ctx.fill();

  // Soft radial iris fibers
  ctx.save();
  ctx.translate(cx, cy);
  for (let i = 0; i < 84; i++) {
    const a = (i / 84) * Math.PI * 2;
    ctx.rotate(a);
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(248, 178, 92, 0.22)' : 'rgba(30, 12, 4, 0.20)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(irisR * 0.50, 0);
    ctx.lineTo(irisR * 0.89, 0);
    ctx.stroke();
    ctx.rotate(-a);
  }
  ctx.restore();

  // Big warm soulful pupil (prevents staring/scary look!)
  ctx.beginPath();
  ctx.arc(cx, cy, irisR * 0.56, 0, Math.PI * 2);
  ctx.fillStyle = '#07070b';
  ctx.fill();

  // Big friendly Pixar catchlights
  ctx.beginPath();
  ctx.arc(cx - irisR * 0.29, cy - irisR * 0.30, irisR * 0.22, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
  ctx.fill();

  ctx.beginPath();
  ctx.arc(cx + irisR * 0.28, cy + irisR * 0.26, irisR * 0.095, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/**
 * Generates soft radial coral-peach cheek blush texture for warm friendly Pixar appeal.
 */
export function createCheekBlushTexture(size = 128) {
  const { canvas, ctx } = makeCanvas(size, size);
  const c = size / 2;
  const grad = ctx.createRadialGradient(c, c, 2, c, c, c * 0.92);
  grad.addColorStop(0.0, 'rgba(244, 118, 108, 0.42)');
  grad.addColorStop(0.55, 'rgba(244, 128, 116, 0.18)');
  grad.addColorStop(1.0, 'rgba(244, 128, 116, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates warm maple wood grain texture with the Mili emblem stamped on the bat barrel.
 */
export function createBatWoodTexture() {
  const w = 512;
  const h = 1024;
  const { canvas, ctx } = makeCanvas(w, h);

  const grad = ctx.createLinearGradient(0, 0, w, 0);
  grad.addColorStop(0, '#c78542');
  grad.addColorStop(0.35, '#e2a663');
  grad.addColorStop(0.65, '#d69450');
  grad.addColorStop(1, '#c78542');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Vertical wood grain streaks
  for (let i = 0; i < 180; i++) {
    const x = (i / 180) * w + Math.sin(i * 1.7) * 6;
    ctx.strokeStyle = i % 3 === 0 ? 'rgba(130,68,22,0.16)' : 'rgba(250,210,155,0.13)';
    ctx.lineWidth = 1 + (i % 4);
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.bezierCurveTo(x + 8, h * 0.33, x - 8, h * 0.66, x, h);
    ctx.stroke();
  }

  // Stamp logo on the barrel (lower-mid section depending on UV v)
  const stampY = h * 0.28;
  const stampX = w * 0.5;
  const s = 54;

  // Red wavy seams beside the stamped Mem
  const drawBarrelSeam = (side) => {
    ctx.strokeStyle = '#c41c23';
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i <= 20; i++) {
      const t = i / 20;
      const y = stampY - s * 0.85 + t * s * 1.7;
      const x = stampX + side * (s * 0.72 + Math.sin(t * Math.PI * 5) * 3.5);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  };
  drawBarrelSeam(-1);
  drawBarrelSeam(1);
  drawMemOnCanvas(ctx, stampX, stampY, s * 0.85, '#091d42');

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/**
 * Generates a fine knitted navy blue yarmulka (kippah) texture with a crisp trim band.
 */
export function createYarmulkaTexture(size = 512) {
  const { canvas, ctx } = makeCanvas(size, size);
  const cx = size / 2;
  const cy = size / 2;

  ctx.fillStyle = '#112858';
  ctx.fillRect(0, 0, size, size);

  // Subtle concentric knit rings from crown center
  for (let r = 8; r < size * 0.5; r += 7) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.strokeStyle = r % 14 === 0 ? 'rgba(35, 70, 140, 0.35)' : 'rgba(8, 18, 42, 0.35)';
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  // Subtle knit stitch ticks around rings
  for (let r = 18; r < size * 0.46; r += 10) {
    const count = Math.floor((2 * Math.PI * r) / 10);
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.12)';
      ctx.fillRect(x - 1, y - 1, 2.2, 2.2);
    }
  }

  // Subtle royal-gold inner accent ring near the outer edge
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.445, 0, Math.PI * 2);
  ctx.strokeStyle = '#f5bf14';
  ctx.lineWidth = size * 0.022;
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

