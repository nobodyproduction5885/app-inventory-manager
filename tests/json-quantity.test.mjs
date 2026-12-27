import test from 'node:test';
import assert from 'node:assert/strict';
import { parseJSON, canonical, keys } from '../app/lib/json.mjs';
import { quantity, formatQuantity, convert, add } from '../app/lib/quantity.mjs';
import { inspectImage } from '../app/lib/media.mjs';
import { png } from './helpers.mjs';
const bad = [['duplicate keys', '{"a":1,"a":2}'], ['nested duplicate', '{"a":{"x":1,"x":2}}'], ['prototype', '{"__proto__":{}}'], ['constructor', '{"constructor":3}'], ['NaN', '{"a":NaN}'], ['infinite exponent', '1e999'], ['unsafe integer', '9007199254740993'], ['trailing comma', '[1,]'], ['comment', '{/*bad*/"a":1}'], ['trailing text', '{}x'], ['invalid escape', '"\\x"'], ['unclosed object', '{"a":1'], ['depth', '['.repeat(35) + '0' + ']'.repeat(35)]];
for (const [name, value] of bad)
    test('strict JSON rejects ' + name, () => assert.throws(() => parseJSON(value)));
test('strict JSON accepts ordinary escaped strings and nulls', () => assert.deepEqual(parseJSON('{"a":[1,true,null,"hi\\nthere","quote\\\""]}'), { a: [1, true, null, 'hi\nthere', 'quote"'] }));
test('JSON byte bound enforced', () => assert.throws(() => parseJSON('"hello"', 3)));
test('canonical keys sorted', () => assert.equal(canonical({ b: 1, a: 2 }), '{"a":2,"b":1}'));
test('quantity uses exact scaled arithmetic', () => { assert.equal(quantity('0.1', 'm') + quantity('0.2', 'm'), quantity('0.3', 'm')); assert.equal(formatQuantity(quantity('10.123456', 'm')), '10.123456'); });
test('integer count rejects fractional quantity', () => assert.throws(() => quantity('1.5', 'each')));
test('unknown and negative are not zero', () => { assert.equal(formatQuantity(null), null); assert.throws(() => quantity('-1', 'each')); assert.equal(quantity('-1', 'each', { negative: true }), -1000000); });
test('unit conversions are dimension-aware and exact', () => { assert.equal(convert(quantity('2', 'm'), 'm', 'cm'), quantity('200', 'cm')); assert.throws(() => convert(1000000, 'g', 'm')); assert.throws(() => convert(1, 'mm', 'm')); });
test('negative balances and overflow refused', () => { assert.throws(() => add(0, -1)); assert.throws(() => quantity('999999999999', 'kg')); assert.throws(() => add(Number.MAX_SAFE_INTEGER, 1)); });
test('PNG header inspection reports bounded dimensions', () => { assert.equal(inspectImage(png()).width, 640); assert.throws(() => inspectImage(Buffer.from('<svg onload=alert(1)>'))); const b = Buffer.from(png()); b.writeUInt32BE(100000, 16); assert.throws(() => inspectImage(b)); });
