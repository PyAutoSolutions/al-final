import test from "node:test";
import assert from "node:assert/strict";
import { parseAd } from "../src/parser.js";
import { analyze } from "../src/finance.js";
import { findWarnings } from "../src/warnings.js";

const ids = (ad) => {
  const { offer, claims } = parseAd(ad);
  return findWarnings(offer, analyze(offer), claims).map((w) => w.id);
};

test("flags 'no interest' when the payments add up to more than the cash price", () => {
  assert.deepEqual(ids("12 meses sin intereses de $1,400, contado $15,000"), ["noInterest"]);
});
test("does not flag an honest no-interest offer", () => {
  assert.deepEqual(ids("12 meses sin intereses de $1,250, contado $15,000"), []);
});
test("flags an advertised rate far below the real one", () => {
  assert.deepEqual(ids("$199 semanales por 104 semanas, contado $8,999. CAT 40%"), ["rate"]);
});
test("accepts an advertised rate that matches", () => {
  // 1000 at 1% a month is 12% APR.
  assert.deepEqual(ids("Cash price $1,000. 12 monthly payments of $88.85. 12% APR"), []);
});
test("flags a stated total that is too low", () => {
  assert.deepEqual(ids("$100 semanales por 50 semanas, contado $4,900, total a pagar $4,950"), ["total"]);
});
