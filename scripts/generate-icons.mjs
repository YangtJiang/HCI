// Generates the PWA icons in public/ (no dependencies): a white dumbbell on Northwestern purple.
// Run with: node scripts/generate-icons.mjs
import { writeFileSync, mkdirSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const PURPLE = [0x4e, 0x2a, 0x84];
const WHITE = [0xff, 0xff, 0xff];

function crc32(buf) {
  let c = ~0;
  for (const b of buf) {
    c ^= b;
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}

function png(size, pixel) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      const [r, g, b, a] = pixel(x + 0.5, y + 0.5);
      const o = y * (size * 4 + 1) + 1 + x * 4;
      raw[o] = r;
      raw[o + 1] = g;
      raw[o + 2] = b;
      raw[o + 3] = a;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/** Rounded rectangle test in unit coordinates. */
function inRoundRect(u, v, x0, y0, x1, y1, r) {
  if (u < x0 || u > x1 || v < y0 || v > y1) return false;
  const cx = Math.min(Math.max(u, x0 + r), x1 - r);
  const cy = Math.min(Math.max(v, y0 + r), y1 - r);
  return (u - cx) ** 2 + (v - cy) ** 2 <= r * r;
}

/** Dumbbell, scaled by `s` around the centre (s < 1 leaves room for maskable safe zone). */
function dumbbell(u, v, s) {
  const p = (t) => 0.5 + (t - 0.5) * s;
  const parts = [
    [0.2, 0.47, 0.8, 0.53, 0.01], // bar
    [0.24, 0.3, 0.32, 0.7, 0.03], // left plate
    [0.68, 0.3, 0.76, 0.7, 0.03], // right plate
    [0.15, 0.37, 0.23, 0.63, 0.025], // left collar plate
    [0.77, 0.37, 0.85, 0.63, 0.025], // right collar plate
  ];
  return parts.some(([x0, y0, x1, y1, r]) => inRoundRect(u, v, p(x0), p(y0), p(x1), p(y1), r * s));
}

function icon(size, { maskable }) {
  return png(size, (x, y) => {
    const u = x / size;
    const v = y / size;
    const bg = maskable ? true : inRoundRect(u, v, 0, 0, 1, 1, 0.22);
    if (!bg) return [0, 0, 0, 0];
    const fg = dumbbell(u, v, maskable ? 0.72 : 0.9);
    return [...(fg ? WHITE : PURPLE), 255];
  });
}

mkdirSync('public', { recursive: true });
writeFileSync('public/icon-192.png', icon(192, { maskable: false }));
writeFileSync('public/icon-512.png', icon(512, { maskable: false }));
writeFileSync('public/icon-maskable-512.png', icon(512, { maskable: true }));
writeFileSync('public/apple-touch-icon.png', icon(180, { maskable: true }));
console.log('Icons written to public/');
