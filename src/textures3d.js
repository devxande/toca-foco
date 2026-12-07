// Copyright (c) 2026 Toca Foco / DevXande. All rights reserved.
// Visual/audio/copy assets in this file are governed by ASSET-LICENSE.md (not MIT).

import * as THREE from '../node_modules/three/build/three.module.js';

function createPixelCanvas(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  return { canvas, ctx };
}

function finalizeTexture(canvas, repeatX = 1, repeatY = 1) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  } else {
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
  }
  tex.needsUpdate = true;
  return tex;
}

/**
 * Warmer 4-step cel-shaded gradient map so shadows stay soft and cozy.
 */
export function createToonGradientMap() {
  const data = new Uint8Array([
    132, 132, 132, 255,
    178, 178, 178, 255,
    222, 222, 222, 255,
    255, 255, 255, 255,
  ]);
  const tex = new THREE.DataTexture(data, 4, 1, THREE.RGBAFormat);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

/**
 * 64x64 warm honey-oak staggered wooden planks with softer, harmonious contrast.
 */
export function createWoodFloorTexture() {
  const { canvas, ctx } = createPixelCanvas(64, 64);
  const plankColors = ['#ca9362', '#c18a59', '#cf9968', '#bd8555'];

  for (let row = 0; row < 4; row++) {
    const y = row * 16;
    ctx.fillStyle = plankColors[row % plankColors.length];
    ctx.fillRect(0, y, 64, 15);
    ctx.fillStyle = '#ae7748';
    ctx.fillRect(0, y + 14, 64, 1);
    ctx.fillStyle = '#8b5832';
    ctx.fillRect(0, y + 15, 64, 1);

    // Subtle pixel wood grain
    ctx.fillStyle = '#d8a577';
    ctx.fillRect((row * 19 + 4) % 52, y + 4, 9, 1);
    ctx.fillRect((row * 29 + 18) % 50, y + 10, 7, 1);

    // Vertical plank joints
    const jointX = (row * 22 + 12) % 64;
    ctx.fillStyle = '#8b5832';
    ctx.fillRect(jointX, y, 1, 16);
    ctx.fillRect((jointX + 32) % 64, y, 1, 16);
  }

  return finalizeTexture(canvas, 3, 3);
}

/**
 * 64x64 cozy sage-green & cream vertical striped wallpaper with soft contrast.
 */
export function createWallpaperTexture() {
  const { canvas, ctx } = createPixelCanvas(64, 64);
  ctx.fillStyle = '#6c8570';
  ctx.fillRect(0, 0, 64, 64);

  for (let x = 0; x < 64; x += 8) {
    ctx.fillStyle = '#78927c';
    ctx.fillRect(x, 0, 3, 64);
    ctx.fillStyle = '#617965';
    ctx.fillRect(x + 4, 0, 1, 64);
  }

  // Subtle cream diamond motif along stripes
  ctx.fillStyle = '#97ad95';
  for (let y = 8; y < 64; y += 16) {
    for (let x = 1; x < 64; x += 16) {
      ctx.fillRect(x, y, 1, 1);
      ctx.fillRect(x - 1, y + 1, 3, 1);
      ctx.fillRect(x, y + 2, 1, 1);
    }
  }

  return finalizeTexture(canvas, 3, 2);
}

/**
 * 32x32 warm walnut lower wainscoting wood paneling.
 */
export function createWainscotTexture() {
  const { canvas, ctx } = createPixelCanvas(32, 32);
  ctx.fillStyle = '#7d4d32';
  ctx.fillRect(0, 0, 32, 32);

  ctx.fillStyle = '#945f40';
  ctx.fillRect(0, 0, 32, 2);
  ctx.fillStyle = '#5e3722';
  ctx.fillRect(0, 29, 32, 3);

  for (let x = 0; x < 32; x += 16) {
    ctx.fillStyle = '#623a24';
    ctx.fillRect(x, 3, 1, 26);
    ctx.fillStyle = '#8e5a3c';
    ctx.fillRect(x + 1, 3, 1, 26);
    ctx.fillStyle = '#73452b';
    ctx.fillRect(x + 3, 5, 11, 21);
    ctx.fillStyle = '#875539';
    ctx.fillRect(x + 4, 6, 9, 19);
  }

  return finalizeTexture(canvas, 6, 1);
}

/**
 * 64x48 woven cream/terracotta rug with geometric border.
 */
export function createRugTexture() {
  const { canvas, ctx } = createPixelCanvas(64, 48);
  ctx.fillStyle = '#dfd3ba';
  ctx.fillRect(0, 0, 64, 48);

  ctx.fillStyle = '#a34d44';
  ctx.fillRect(2, 2, 60, 44);
  ctx.fillStyle = '#e3d7be';
  ctx.fillRect(5, 5, 54, 38);

  ctx.fillStyle = '#6c8772';
  ctx.fillRect(7, 7, 50, 34);
  ctx.fillStyle = '#ebe0c8';
  ctx.fillRect(9, 9, 46, 30);

  for (let cx = 18; cx <= 46; cx += 14) {
    const cy = 24;
    ctx.fillStyle = '#ba6050';
    ctx.fillRect(cx - 1, cy - 4, 2, 8);
    ctx.fillRect(cx - 3, cy - 2, 6, 4);
    ctx.fillRect(cx - 5, cy - 1, 10, 2);
    ctx.fillStyle = '#e5c17d';
    ctx.fillRect(cx - 1, cy - 1, 2, 2);
  }

  return finalizeTexture(canvas);
}

/**
 * 32x32 cozy checkered pixel blanket for the bed.
 */
export function createQuiltTexture() {
  const { canvas, ctx } = createPixelCanvas(32, 32);
  const colors = ['#7ea18c', '#6e907c', '#8fb39b', '#b86c58'];

  for (let y = 0; y < 32; y += 8) {
    for (let x = 0; x < 32; x += 8) {
      const idx = ((x / 8) + (y / 8)) % 2 === 0 ? 0 : 1;
      ctx.fillStyle = colors[idx];
      ctx.fillRect(x, y, 8, 8);
      ctx.fillStyle = '#97ba9f';
      ctx.fillRect(x, y, 8, 1);
      ctx.fillRect(x, y, 1, 8);
    }
  }
  ctx.fillStyle = '#c6735a';
  ctx.fillRect(0, 0, 32, 4);
  ctx.fillStyle = '#ebd0a8';
  ctx.fillRect(0, 4, 32, 1);

  return finalizeTexture(canvas);
}

/**
 * 32x32 cozy cream/oatmeal woven sofa upholstery pixel pattern.
 */
export function createSofaTexture() {
  const { canvas, ctx } = createPixelCanvas(32, 32);
  ctx.fillStyle = '#e6d8c3';
  ctx.fillRect(0, 0, 32, 32);

  for (let y = 0; y < 32; y += 4) {
    for (let x = 0; x < 32; x += 4) {
      ctx.fillStyle = ((x + y) / 4) % 2 === 0 ? '#ede0cd' : '#ded0ba';
      ctx.fillRect(x, y, 2, 2);
    }
  }
  ctx.fillStyle = '#cbbba4';
  ctx.fillRect(0, 30, 32, 2);

  return finalizeTexture(canvas, 2, 2);
}

/**
 * 32x32 framed chalkboard steaming coffee cup poster.
 */
export function createPosterTexture() {
  const { canvas, ctx } = createPixelCanvas(32, 32);
  ctx.fillStyle = '#2d3336';
  ctx.fillRect(0, 0, 32, 32);

  ctx.fillStyle = '#d9cbb3';
  ctx.fillRect(2, 2, 28, 1);
  ctx.fillRect(2, 29, 28, 1);
  ctx.fillRect(2, 2, 1, 28);
  ctx.fillRect(29, 2, 1, 28);

  ctx.fillStyle = '#f2e8d5';
  ctx.fillRect(10, 14, 11, 8);
  ctx.fillRect(11, 22, 9, 2);
  ctx.fillRect(21, 15, 3, 1);
  ctx.fillRect(23, 16, 1, 3);
  ctx.fillRect(21, 19, 3, 1);
  ctx.fillStyle = '#ccb99b';
  ctx.fillRect(8, 24, 15, 2);
  ctx.fillStyle = '#e5dac7';
  ctx.fillRect(12, 9, 1, 3);
  ctx.fillRect(13, 7, 1, 2);
  ctx.fillRect(16, 8, 1, 4);
  ctx.fillRect(19, 9, 1, 3);

  return finalizeTexture(canvas);
}

/**
 * 32x20 glowing pixel-art laptop screen with code & lo-fi waveform bars.
 */
export function createLaptopScreenTexture() {
  const { canvas, ctx } = createPixelCanvas(32, 20);
  ctx.fillStyle = '#182b3a';
  ctx.fillRect(0, 0, 32, 20);

  ctx.fillStyle = '#2c4c63';
  ctx.fillRect(0, 0, 32, 3);
  ctx.fillStyle = '#f28b79';
  ctx.fillRect(2, 1, 1, 1);
  ctx.fillStyle = '#f2cc79';
  ctx.fillRect(4, 1, 1, 1);
  ctx.fillStyle = '#79e2a8';
  ctx.fillRect(6, 1, 1, 1);

  ctx.fillStyle = '#6fe3f5';
  ctx.fillRect(3, 5, 11, 1);
  ctx.fillStyle = '#a8f0c6';
  ctx.fillRect(5, 8, 15, 1);
  ctx.fillStyle = '#ffd185';
  ctx.fillRect(5, 11, 9, 1);
  ctx.fillStyle = '#6fe3f5';
  ctx.fillRect(3, 14, 13, 1);

  const bars = [4, 7, 5, 9, 6, 4];
  ctx.fillStyle = '#8ef5ff';
  bars.forEach((h, i) => {
    ctx.fillRect(22 + i * 2, 16 - h, 1, h);
  });

  return finalizeTexture(canvas);
}

/**
 * 64x48 sage/emerald woven botanical pixel rug (Shop item).
 */
export function createBotanicalRugTexture() {
  const { canvas, ctx } = createPixelCanvas(64, 48);
  ctx.fillStyle = '#5f7d64';
  ctx.fillRect(0, 0, 64, 48);

  ctx.fillStyle = '#8fb08c';
  ctx.fillRect(2, 2, 60, 44);
  ctx.fillStyle = '#d9e3cc';
  ctx.fillRect(5, 5, 54, 38);
  ctx.fillStyle = '#6c8c6f';
  ctx.fillRect(8, 8, 48, 32);

  // Leafy sprigs across center
  for (let cx = 16; cx <= 48; cx += 16) {
    ctx.fillStyle = '#b9cfa8';
    ctx.fillRect(cx, 16, 1, 16);
    ctx.fillStyle = '#e8f0d8';
    ctx.fillRect(cx - 3, 18, 3, 2);
    ctx.fillRect(cx + 1, 21, 3, 2);
    ctx.fillRect(cx - 3, 25, 3, 2);
    ctx.fillRect(cx + 1, 28, 3, 2);
  }

  return finalizeTexture(canvas);
}

/**
 * 64x48 deep twilight indigo rug with golden stars & crescent moon (Shop item).
 */
export function createStarlightRugTexture() {
  const { canvas, ctx } = createPixelCanvas(64, 48);
  ctx.fillStyle = '#2b2547';
  ctx.fillRect(0, 0, 64, 48);

  ctx.fillStyle = '#d9b166';
  ctx.fillRect(2, 2, 60, 44);
  ctx.fillStyle = '#362e59';
  ctx.fillRect(4, 4, 56, 40);
  ctx.fillStyle = '#251f40';
  ctx.fillRect(8, 8, 48, 32);

  // Center golden crescent moon
  ctx.fillStyle = '#ffe08a';
  ctx.fillRect(29, 17, 6, 14);
  ctx.fillRect(27, 19, 8, 10);
  ctx.fillStyle = '#251f40';
  ctx.fillRect(32, 18, 5, 12);

  // Scattered twinkling pixel stars
  const stars = [[14, 14], [19, 30], [45, 15], [49, 29], [22, 18], [41, 27]];
  ctx.fillStyle = '#fff0b8';
  stars.forEach(([sx, sy]) => {
    ctx.fillRect(sx, sy, 2, 2);
  });

  return finalizeTexture(canvas);
}

/**
 * 32x32 pastel sunset Mount Fuji pixel poster (Shop item).
 */
export function createFujiPosterTexture() {
  const { canvas, ctx } = createPixelCanvas(32, 32);
  ctx.fillStyle = '#f2a288';
  ctx.fillRect(0, 0, 32, 18);
  ctx.fillStyle = '#f7c999';
  ctx.fillRect(0, 12, 32, 8);

  // Sun
  ctx.fillStyle = '#ffeeb0';
  ctx.fillRect(21, 5, 5, 5);

  // Mountain silhouette & snow cap
  ctx.fillStyle = '#534770';
  for (let r = 0; r < 14; r++) {
    ctx.fillRect(16 - r, 12 + r, r * 2, 1);
  }
  ctx.fillStyle = '#fff7ed';
  for (let r = 0; r < 5; r++) {
    ctx.fillRect(16 - r, 12 + r, r * 2, 1);
  }

  // Foreground lake reflection
  ctx.fillStyle = '#403b63';
  ctx.fillRect(0, 25, 32, 7);
  ctx.fillStyle = '#e8968b';
  ctx.fillRect(11, 27, 10, 1);
  ctx.fillRect(13, 29, 6, 1);

  return finalizeTexture(canvas);
}

/**
 * 32x32 twilight moon & sleeping cat pixel poster (Shop item).
 */
export function createCatPosterTexture() {
  const { canvas, ctx } = createPixelCanvas(32, 32);
  ctx.fillStyle = '#1e2142';
  ctx.fillRect(0, 0, 32, 32);

  ctx.fillStyle = '#ffe59c';
  ctx.fillRect(19, 5, 6, 7);
  ctx.fillStyle = '#1e2142';
  ctx.fillRect(21, 6, 5, 5);

  // Stars
  ctx.fillStyle = '#d9e3ff';
  [[6, 7], [11, 11], [9, 17], [25, 16]].forEach(([x, y]) => ctx.fillRect(x, y, 1, 1));

  // Cozy windowsill & cat silhouette
  ctx.fillStyle = '#4a3242';
  ctx.fillRect(0, 24, 32, 8);
  ctx.fillStyle = '#d98448';
  ctx.fillRect(10, 19, 9, 5);
  ctx.fillRect(11, 16, 2, 3);
  ctx.fillRect(16, 16, 2, 3);
  ctx.fillStyle = '#fbe4c4';
  ctx.fillRect(13, 21, 3, 2);

  return finalizeTexture(canvas);
}
