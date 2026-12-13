import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = p => readFile(new URL('../' + p, import.meta.url), 'utf8');

test('OrangeMania UI の書体（本文・見出し・ラベル）を使う', async () => {
  const css = await read('styles.css');
  assert.match(css, /--font-sans:\s*"Nunito",\s*"Zen Maru Gothic",\s*"Noto Sans JP"/);
  assert.match(css, /--font-mono:\s*"DM Mono"/);
  const html = await read('index.html');
  for (const family of ['Nunito', 'Zen+Maru+Gothic', 'DM+Mono', 'Noto+Sans+JP']) assert.ok(html.includes(family), `${family} を読み込んでいない`);
});

test('配色はロイヤルブルー。オレンジ系と緑は使わない', async () => {
  const css = (await read('styles.css')).toLowerCase();
  assert.ok(css.includes('--accent: #1f5eff'));
  const hexes = [...css.matchAll(/#([0-9a-f]{6})\b/g)].map(m => m[1]);
  const hue = hex => {
    const [r, g, b] = [0, 2, 4].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
    const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
    if (d < 0.18) return null; // ほぼ無彩色
    const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return (h * 60 + 360) % 360;
  };
  for (const hex of hexes) {
    const h = hue(hex);
    if (h === null) continue;
    assert.ok(!(h >= 20 && h <= 50), `オレンジ系の色 #${hex}`);
    assert.ok(!(h >= 80 && h <= 170), `緑系の色 #${hex}`);
  }
  // 影は使わない（OrangeMania UI）。写真の上の文字の読みやすさのための text-shadow だけ許可
  assert.ok(!/box-shadow:\s*0 \d/.test(css.replace('box-shadow: 0 0 0 2px var(--accent-light)', '')), '影が残っている');
});
