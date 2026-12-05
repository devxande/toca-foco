import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const root = path.resolve(import.meta.dirname, '..');
const assetsDir = path.join(root, 'assets');
fs.mkdirSync(assetsDir, { recursive: true });

// 32x32 cozy pixel-art icon: warm wooden window frame + twilight sky + crescent moon + tabby cat silhouette
const SIZE = 32;
const SCALE_256 = 256;

const PAL = {
  bg: [27, 22, 43, 255],
  frame: [92, 55, 38, 255],
  frameHi: [158, 99, 59, 255],
  skyTop: [34, 45, 79, 255],
  skyBot: [67, 81, 128, 255],
  moon: [255, 240, 163, 255],
  star: [255, 224, 178, 255],
  cat: [232, 152, 82, 255],
  catDark: [184, 104, 46, 255],
  catOut: [42, 26, 20, 255],
  sill: [196, 136, 88, 255],
  plant: [94, 166, 81, 255],
  pot: [189, 98, 62, 255],
};

function makeBasePixels() {
  const buf = Buffer.alloc(SIZE * SIZE * 4);
  const setPx = (x, y, c) => {
    if (x < 0 || y < 0 || x >= SIZE || y >= SIZE) return;
    const i = (y * SIZE + x) * 4;
    buf[i] = c[0];
    buf[i + 1] = c[1];
    buf[i + 2] = c[2];
    buf[i + 3] = c[3];
  };
  const rect = (x0, y0, w, h, c) => {
    for (let y = y0; y < y0 + h; y++) {
      for (let x = x0; x < x0 + w; x++) setPx(x, y, c);
    }
  };

  // Rounded dark cozy card backdrop
  rect(0, 0, SIZE, SIZE, [0, 0, 0, 0]);
  rect(2, 1, SIZE - 4, SIZE - 2, PAL.bg);
  rect(1, 2, SIZE - 2, SIZE - 4, PAL.bg);

  // Window frame & twilight sky
  rect(4, 3, 24, 24, PAL.frame);
  rect(5, 4, 22, 22, PAL.frameHi);
  rect(6, 5, 20, 10, PAL.skyTop);
  rect(6, 15, 20, 10, PAL.skyBot);

  // Stars & warm crescent moon
  setPx(9, 7, PAL.star);
  setPx(13, 9, PAL.star);
  rect(19, 7, 4, 4, PAL.moon);
  rect(21, 7, 2, 2, PAL.skyTop);

  // Window mullion
  rect(15, 5, 2, 19, PAL.frame);
  rect(6, 14, 20, 1, PAL.frame);

  // Cozy window sill
  rect(3, 24, 26, 3, PAL.sill);
  rect(3, 26, 26, 1, PAL.frame);

  // Small potted plant on left of sill
  rect(7, 21, 4, 3, PAL.pot);
  rect(7, 19, 2, 2, PAL.plant);
  rect(9, 18, 2, 3, PAL.plant);

  // Tabby cat sitting on window sill (pixel silhouette with 1px dark outline)
  rect(15, 16, 7, 8, PAL.catOut);
  rect(16, 14, 2, 3, PAL.catOut);
  rect(20, 14, 2, 3, PAL.catOut);
  rect(16, 17, 5, 7, PAL.cat);
  rect(17, 15, 1, 2, PAL.cat);
  rect(20, 15, 1, 2, PAL.cat);
  rect(17, 18, 1, 1, PAL.catOut);
  rect(20, 18, 1, 1, PAL.catOut);
  rect(18, 20, 2, 2, PAL.catDark);
  // Curled tail
  rect(22, 21, 3, 3, PAL.catOut);
  rect(22, 22, 2, 1, PAL.cat);

  return buf;
}

function upscaleNearest(src, srcSize, dstSize) {
  const out = Buffer.alloc(dstSize * dstSize * 4);
  for (let y = 0; y < dstSize; y++) {
    const sy = Math.floor((y * srcSize) / dstSize);
    for (let x = 0; x < dstSize; x++) {
      const sx = Math.floor((x * srcSize) / dstSize);
      const si = (sy * srcSize + sx) * 4;
      const di = (y * dstSize + x) * 4;
      out[di] = src[si];
      out[di + 1] = src[si + 1];
      out[di + 2] = src[si + 2];
      out[di + 3] = src[si + 3];
    }
  }
  return out;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makePngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const stride = width * 4;
  const raw = Buffer.alloc(height * (stride + 1));
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const idat = zlib.deflateSync(raw);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    makePngChunk('IHDR', ihdr),
    makePngChunk('IDAT', idat),
    makePngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function encodeIco(pngEntries) {
  const count = pngEntries.length;
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type = icon
  header.writeUInt16LE(count, 4);

  const dir = Buffer.alloc(count * 16);
  let offset = 6 + count * 16;

  pngEntries.forEach(({ size, png }, i) => {
    const pos = i * 16;
    dir[pos] = size >= 256 ? 0 : size;
    dir[pos + 1] = size >= 256 ? 0 : size;
    dir[pos + 2] = 0;
    dir[pos + 3] = 0;
    dir.writeUInt16LE(1, pos + 4);
    dir.writeUInt16LE(32, pos + 6);
    dir.writeUInt32LE(png.length, pos + 8);
    dir.writeUInt32LE(offset, pos + 12);
    offset += png.length;
  });

  return Buffer.concat([header, dir, ...pngEntries.map((e) => e.png)]);
}

const base = makeBasePixels();
const png256 = encodePng(SCALE_256, SCALE_256, upscaleNearest(base, SIZE, SCALE_256));
fs.writeFileSync(path.join(assetsDir, 'icon.png'), png256);

const icoSizes = [16, 32, 64, 256];
const icoEntries = icoSizes.map((sz) => ({
  size: sz,
  png: sz === SCALE_256 ? png256 : encodePng(sz, sz, upscaleNearest(base, SIZE, sz)),
}));
fs.writeFileSync(path.join(assetsDir, 'icon.ico'), encodeIco(icoEntries));

console.log('Generated assets/icon.png and assets/icon.ico successfully.');
