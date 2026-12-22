import test from "node:test";
import assert from "node:assert/strict";
globalThis.document = { querySelector: () => null };
globalThis.addEventListener = () => {};
const { ROUNDS, totalOf, answerOf } = await import("../story/play.js");

test("game: every round has one clear answer, and not always on the same side", () => {
  const sides = ROUNDS.map(answerOf);
  assert.ok(new Set(sides).size === 2);
  for (const r of ROUNDS) {
    if (r.trap) assert.ok(totalOf(r.a) === null && totalOf(r.b) > 0);
    else assert.ok(Math.abs(totalOf(r.a) - totalOf(r.b)) > 100, r.es);
  }
});
test("game: the explanations match the numbers", () => {
  const [phone, washer, bike, blender] = ROUNDS;
  assert.equal(phone.a.count - phone.b.count, 22);
  assert.equal(answerOf(phone), "b");
  assert.ok(totalOf(bike.b) > totalOf(bike.a));
  assert.equal(answerOf(washer), "b");
  assert.equal(answerOf(blender), "a");
  assert.deepEqual([blender.b.payment, blender.a.payment], [55, 210]);
});
