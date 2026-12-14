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
  const r = size * 0.46;

  ctx.clearRect(0, 0, size, size);

  // Cream circle base
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = '#f5efe2';
  ctx.fill();

  // Golden yellow border ring
  ctx.lineWidth = size * 0.068;
  ctx.strokeStyle = '#f5bf14';
  ctx.stroke();

  // Clip interior for red wavy seams
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r - size * 0.032, 0, Math.PI * 2);
  ctx.clip();

  const drawWavySeam = (side) => {
    ctx.strokeStyle = '#d41f27';
    ctx.lineWidth = size * 0.058;
    ctx.lineCap = 'round';
    ctx.beginPath();
    const steps = 40;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const y = cy - r * 0.78 + t * (r * 1.56);
      const curve = Math.cos((t - 0.5) * Math.PI) * (r * 0.12);
      const wave = Math.sin(t * Math.PI * 8) * (size * 0.014);
      const x = cx + side * (r * 0.50 - curve + wave);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  };

  drawWavySeam(-1);
  drawWavySeam(1);
  ctx.restore();

  // Crisp navy Hebrew מ in center
  drawMemOnCanvas(ctx, cx, cy + size * 0.01, size * 0.34, '#091d42');

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/**
 * Generates warm amber-brown radial iris + dark limbal ring + pupil texture.
 */
export function createIrisTexture(size = 512) {
  const { canvas, ctx } = makeCanvas(size, size);
  const cx = size / 2;
  const cy = size / 2;

  // White sclera background
  ctx.fillStyle = '#fcfaf4';
  ctx.fillRect(0, 0, size, size);

  // Outer iris circle (normalized to fit UV disc cleanly)
  const irisR = size * 0.44;
  const grad = ctx.createRadialGradient(cx, cy, irisR * 0.25, cx, cy, irisR);
  grad.addColorStop(0.0, '#b06428');
  grad.addColorStop(0.48, '#6e3210');
  grad.addColorStop(0.80, '#361506');
  grad.addColorStop(1.0, '#120702');

  ctx.beginPath();
  ctx.arc(cx, cy, irisR, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();

  // Subtle iris fibers
  ctx.save();
  ctx.translate(cx, cy);
  for (let i = 0; i < 72; i++) {
    const a = (i / 72) * Math.PI * 2;
    ctx.rotate(a);
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(225,145,70,0.24)' : 'rgba(25,10,3,0.22)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(irisR * 0.50, 0);
    ctx.lineTo(irisR * 0.90, 0);
    ctx.stroke();
    ctx.rotate(-a);
  }
  ctx.restore();

  // Larger expressive pupil
  ctx.beginPath();
  ctx.arc(cx, cy, irisR * 0.56, 0, Math.PI * 2);
  ctx.fillStyle = '#060609';
  ctx.fill();

  // Dual crisp Pixar catchlights
  ctx.beginPath();
  ctx.arc(cx - irisR * 0.30, cy - irisR * 0.30, irisR * 0.19, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.94)';
  ctx.fill();

  ctx.beginPath();
  ctx.arc(cx + irisR * 0.28, cy + irisR * 0.26, irisR * 0.08, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.72)';
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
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

/**
 * Generates woven elastic baseball-seam red (#d41f27) suspender strap color + bump textures
 * with subtle baseball stitch markings so the straps echo classic baseball seams.
 */
export function createSuspenderTexture() {
  const w = 128;
  const h = 256;
  const { canvas: colCanvas, ctx: colCtx } = makeCanvas(w, h);
  const { canvas: bumpCanvas, ctx: bumpCtx } = makeCanvas(w, h);

  // Signature Mili baseball-seam crimson red
  colCtx.fillStyle = '#d41f27';
  colCtx.fillRect(0, 0, w, h);

  bumpCtx.fillStyle = '#7c7c7c';
  bumpCtx.fillRect(0, 0, w, h);

  // Woven horizontal elastic ribs
  for (let y = 0; y < h; y += 4) {
    colCtx.fillStyle = y % 8 === 0 ? 'rgba(255, 110, 110, 0.16)' : 'rgba(110, 10, 16, 0.22)';
    colCtx.fillRect(0, y, w, 2);

    bumpCtx.fillStyle = y % 8 === 0 ? '#a4a4a4' : '#5a5a5a';
    bumpCtx.fillRect(0, y, w, 2);
  }

  // Subtle darker crimson edge trim
  colCtx.fillStyle = 'rgba(120, 12, 18, 0.45)';
  colCtx.fillRect(0, 0, 8, h);
  colCtx.fillRect(w - 8, 0, 8, h);

  // Subtle baseball-style chevron stitch pattern down the center
  colCtx.strokeStyle = 'rgba(255, 225, 220, 0.34)';
  colCtx.lineWidth = 3.5;
  colCtx.lineCap = 'round';
  bumpCtx.strokeStyle = '#c8c8c8';
  bumpCtx.lineWidth = 4;
  bumpCtx.lineCap = 'round';

  for (let y = 16; y < h; y += 32) {
    for (const targetCtx of [colCtx, bumpCtx]) {
      targetCtx.beginPath();
      targetCtx.moveTo(w * 0.24, y - 8);
      targetCtx.lineTo(w * 0.5, y + 6);
      targetCtx.lineTo(w * 0.76, y - 8);
      targetCtx.stroke();
    }
  }

  const map = new THREE.CanvasTexture(colCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(1, 3.5);
  map.anisotropy = 8;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(1, 3.5);

  return { map, bumpMap };
}

