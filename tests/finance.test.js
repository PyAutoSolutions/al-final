import test from "node:test";
import assert from "node:assert/strict";
import { analyze, presentValue, ratePerPeriod } from "../src/finance.js";

const near = (a, b, tol = 1e-6) => assert.ok(Math.abs(a - b) < tol, `${a} is not near ${b}`);

test("recovers a known rate: 1000 at 1% monthly for 12 months", () => {
  // Textbook payment for this loan is 88.8488.
  near(ratePerPeriod(1000, 88.84878867834166, 12), 0.01, 1e-9);
});

test("the rate found always prices the loan back to what was received", () => {
  for (const [received, payment, n] of [[8999, 199, 104], [500, 60, 10], [100, 90, 3], [20000, 410, 60]]) {
    near(presentValue(payment, n, ratePerPeriod(received, payment, n)), received, 1e-4);
  }
});

test("no interest means a rate of zero", () => {
  const r = analyze({ cash: 15000, payment: 1250, count: 12, frequency: "monthly" });
  assert.equal(r.extra, 0);
  assert.equal(r.effective, 0);
  assert.equal(r.paymentsForCredit, 0);
});

test("weekly TV example", () => {
  const r = analyze({ cash: 8999, payment: 199, count: 104, frequency: "weekly" });
  assert.equal(r.total, 20696);
  assert.equal(r.extra, 11697);
  assert.equal(r.paymentsForItem, 46);
  assert.equal(r.paymentsForCredit, 58);
  assert.equal(r.years, 2);
  assert.ok(r.effective > r.nominal);
});

test("down payment and fees count toward the total and raise the rate", () => {
  const base = { cash: 5000, payment: 300, count: 24, frequency: "quincenal", down: 500 };
  const plain = analyze(base);
  const withFee = analyze({ ...base, fees: 250 });
  assert.equal(plain.total, 7700);
  assert.equal(withFee.total, 7950);
  assert.ok(withFee.effective > plain.effective);
});

test("insurance charged with every payment is included", () => {
  const r = analyze({ cash: 1000, payment: 100, extraPerPayment: 10, count: 12, frequency: "monthly" });
  assert.equal(r.total, 1320);
});

test("without a cash price it still gives the total, and no rate", () => {
  const r = analyze({ payment: 50, count: 10, frequency: "weekly" });
  assert.equal(r.total, 500);
  assert.equal(r.hasCash, false);
  assert.equal(r.effective, undefined);
});

test("incomplete or impossible offers return null", () => {
  assert.equal(analyze({}), null);
  assert.equal(analyze({ payment: 10, count: 0, frequency: "weekly" }), null);
  assert.equal(analyze({ payment: -5, count: 10, frequency: "weekly" }), null);
  assert.equal(analyze({ payment: 10, count: 5 }), null);
});
