import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { VERSION, BUILD_DATE } from '../src/version.mjs';

const read = p => readFile(new URL('../' + p, import.meta.url), 'utf8');

test('バージョン番号が、画面・version.json・index.html で揃っている', async () => {
  const json = JSON.parse(await read('version.json'));
  assert.equal(json.version, VERSION);
  assert.equal(json.date, BUILD_DATE);
  const html = await read('index.html');
  assert.ok(html.includes(`styles.css?v=${VERSION}`), 'styles.css の ?v= が違う');
  assert.ok(html.includes(`main.mjs?v=${VERSION}`), 'main.mjs の ?v= が違う');
  assert.match(VERSION, /^\d+$/);
});
