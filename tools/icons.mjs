// Minimalist thermal slip with a vermilion stamp mark (pure Node zlib PNG, zero external deps).
import { deflateSync, crc32 } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';

function number(n) {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n);
  return b;
}

function chunk(type, data) {
  const input = Buffer.concat([Buffer.from(type), data]);
  return Buffer.concat([number(data.length), input, number(crc32(input))]);
}

function blend(bg, fg, alpha) {
  const a = Math.max(0, Math.min(1, alpha));
  const r = Math.round(((bg >> 16) & 255) * (1 - a) + ((fg >> 16) & 255) * a);
  const g = Math.round(((bg >> 8) & 255) * (1 - a) + ((fg >> 8) & 255) * a);
  const b = Math.round((bg & 255) * (1 - a) + (fg & 255) * a);
  return (r << 16) | (g << 8) | b;
}

function roundedRectMask(px, py, x0, y0, x1, y1, r) {
  const cx = Math.max(x0 + r, Math.min(px, x1 - r));
  const cy = Math.max(y0 + r, Math.min(py, y1 - r));
  const dist = Math.hypot(px - cx, py - cy);
  if (px >= x0 + r && px <= x1 - r && py >= y0 && py <= y1) return 1;
  if (py >= y0 + r && py <= y1 - r && px >= x0 && px <= x1) return 1;
  return Math.max(0, Math.min(1, r + 0.5 - dist));
}

const BG = 0x2c2a27;
const PAPER = 0xfaf6ee;
const PAPER_SHADOW = 0xdfd8cb;
const INK = 0x3b3833;
const INK_LIGHT = 0xaba396;
const STAMP = 0xb33b2e;

mkdirSync('icons', { recursive: true });
for (const n of [180, 192, 512]) {
  const data = Buffer.alloc((n * 3 + 1) * n);
  const left = n * 0.255;
  const right = n * 0.745;
  const top = n * 0.16;
  const bottom = n * 0.84;
  const teeth = 7;
  const toothW = (right - left) / teeth;
  const toothH = n * 0.036;

  // Slip slot line at top
  const slotX0 = n * 0.18;
  const slotX1 = n * 0.82;
  const slotY0 = n * 0.15;
  const slotY1 = n * 0.195;

  // Printed rule lines
  const lines = [
    { x0: n * 0.33, x1: n * 0.67, y: n * 0.28, h: n * 0.022, c: INK },
    { x0: n * 0.33, x1: n * 0.62, y: n * 0.36, h: n * 0.017, c: INK_LIGHT },
    { x0: n * 0.33, x1: n * 0.57, y: n * 0.425, h: n * 0.017, c: INK_LIGHT },
    { x0: n * 0.33, x1: n * 0.64, y: n * 0.49, h: n * 0.017, c: INK_LIGHT }
  ];

  // Vermilion stamp seal at bottom-right of slip
  const stampCx = n * 0.555;
  const stampCy = n * 0.665;
  const stampHalf = n * 0.095;
  const stampAngle = -0.09;
  const cosA = Math.cos(stampAngle);
  const sinA = Math.sin(stampAngle);

  for (let y = 0; y < n; y++) {
    const row = y * (n * 3 + 1);
    data[row] = 0;
    for (let x = 0; x < n; x++) {
      const px = x + 0.5;
      const py = y + 0.5;
      let col = BG;

      // Subtle slot behind top edge
      if (px >= slotX0 && px <= slotX1 && py >= slotY0 && py <= slotY1) {
        const sm = roundedRectMask(px, py, slotX0, slotY0, slotX1, slotY1, n * 0.022);
        col = blend(col, 0x1a1816, sm);
      }

      // Paper silhouette with sawtooth bottom edge
      if (px >= left && px <= right && py >= top && py <= bottom + toothH) {
        const localX = (px - left) / toothW;
        const frac = localX - Math.floor(localX);
        const zig = Math.abs(frac - 0.5) * 2; // 1 at edges, 0 at center
        const edgeY = bottom - toothH * 0.45 + zig * toothH;
        const shadowEdgeY = edgeY + n * 0.018;
        if (py <= shadowEdgeY && py > top + n * 0.012 && px <= right + n * 0.01) {
          col = blend(col, 0x1f1d1b, 0.35);
        }
        if (py <= edgeY) {
          col = PAPER;
          // Soft bottom shade crease near slot
          if (py < top + n * 0.06) {
            const shade = 1 - (py - top) / (n * 0.06);
            col = blend(col, PAPER_SHADOW, shade * 0.55);
          }
          // Subtle printed header rule and body lines
          for (const line of lines) {
            if (px >= line.x0 && px <= line.x1 && py >= line.y - line.h / 2 && py <= line.y + line.h / 2) {
              col = line.c;
            }
          }
          // Rotated square stamp outline + inner seal bars
          const rx = (px - stampCx) * cosA - (py - stampCy) * sinA;
          const ry = (px - stampCx) * sinA + (py - stampCy) * cosA;
          const ax = Math.abs(rx);
          const ay = Math.abs(ry);
          const stroke = Math.max(1.5, n * 0.018);
          if (ax <= stampHalf && ay <= stampHalf) {
            const onBorder = ax >= stampHalf - stroke || ay >= stampHalf - stroke;
            const innerBarH = n * 0.014;
            const inInner =
              (ax <= stampHalf * 0.56 && Math.abs(ry + stampHalf * 0.24) <= innerBarH * 0.7) ||
              (rx >= -stampHalf * 0.56 && rx <= stampHalf * 0.28 && Math.abs(ry - stampHalf * 0.24) <= innerBarH * 0.7);
            if (onBorder || inInner) {
              col = blend(col, STAMP, 0.92);
            }
          }
        }
      }

      data.writeUIntBE(col, row + 1 + x * 3, 3);
    }
  }

  const png = Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', Buffer.concat([number(n), number(n), Buffer.from([8, 2, 0, 0, 0])])),
    chunk('IDAT', deflateSync(data)),
    chunk('IEND', Buffer.alloc(0))
  ]);
  writeFileSync('icons/app-' + n + '.png', png);
}
console.log('Generated icons/app-{180,192,512}.png');
