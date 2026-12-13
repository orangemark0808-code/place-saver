import test from 'node:test';
import assert from 'node:assert/strict';
import { GENRES, PALETTE, genreColor } from '../src/core.mjs';

function lum(hex) {
  const f = c => { const v = parseInt(c, 16) / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const h = hex.slice(1);
  return 0.2126 * f(h.slice(0, 2)) + 0.7152 * f(h.slice(2, 4)) + 0.0722 * f(h.slice(4, 6));
}
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const hue = hex => {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  if (!d) return -1;
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return (h * 60 + 360) % 360;
};

test('どのジャンルにも色がある（その他以外は灰青にならない）', () => {
  for (const list of Object.values(GENRES)) {
    for (const g of list) {
      const c = genreColor(g.id);
      assert.ok(c.bg && c.fg && c.on, g.id);
      if (!g.id.startsWith('その他')) assert.notEqual(c, PALETTE.slate, `${g.id} に色がない`);
    }
  }
  assert.equal(genreColor(''), PALETTE.slate);
});

test('店名（白地の上の文字）とタグの文字が読める明るさの差がある', () => {
  for (const [name, c] of Object.entries(PALETTE)) {
    assert.ok(contrast(c.fg, '#ffffff') >= 4.5, `${name}: 白地の上の文字`);
    assert.ok(contrast(c.on, c.bg) >= 3, `${name}: タグの文字`);
  }
});

test('オレンジと緑は使わない', () => {
  for (const [name, c] of Object.entries(PALETTE)) {
    for (const hex of [c.bg, c.fg]) {
      const h = hue(hex);
      assert.ok(!(h >= 20 && h <= 50) && !(h >= 80 && h <= 170), `${name} ${hex} の色相 ${Math.round(h)}`);
    }
  }
});
