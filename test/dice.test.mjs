import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import tray, { manifest } from '../index.js';
const { parse, roll } = tray.methods;

test('mixed dice, percentile alias and signed modifiers', () => {
  assert.deepEqual(parse('D4 + 2d6 + d8 + D10 + d12 + d20 + d% - 5 + 2'), {
    dice: [4, 6, 6, 8, 10, 12, 20, 100],
    modifier: -3,
  });
});
test('40 body limit includes both percentile dice', () => {
  assert.equal(parse('40d6').dice.length, 40);
  assert.equal(parse('19d100+2d4').dice.length, 21);
  for (const text of ['41d6', '21d100', '20d%+d20', '999999999999999d6']) assert.equal(parse(text), null);
});
test('reject unsupported notation', () => {
  for (const text of ['', '0d6', '-d6', 'd20-d4', 'd2', '1.5d4', 'd6++3', 'd6+10000', '1', 'd6+hello'])
    assert.equal(parse(text), null);
});
test('structured input is checked before physics', async () => {
  for (const what of [{ dice: [7] }, { dice: [20], modifier: Infinity }, { dice: Array(41).fill(6) }])
    await assert.rejects(roll.call({ ctx: { signal: { aborted: false } } }, what), /Could not read/);
});
test('root manifest points at the self-contained client', () => {
  const a = JSON.parse(readFileSync(new URL('../addon.json', import.meta.url)));
  for (const k of ['id', 'name', 'description', 'version']) assert.equal(a[k], manifest[k]);
  assert.equal(a.client.entry, 'index.js');
  assert.equal(a.server, undefined);
  assert.equal(a.version, JSON.parse(readFileSync(new URL('../package.json', import.meta.url))).version);
  assert.ok(readFileSync(new URL('../index.js', import.meta.url)).length <= 1024 * 1024);
});
