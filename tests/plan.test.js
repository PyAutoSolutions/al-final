import test from "node:test";
import assert from "node:assert/strict";
import { analyze } from "../src/finance.js";
import * as plan from "../src/plan.js";

const near = (a, b, tol = 0.01) => assert.ok(Math.abs(a - b) <= tol, `${a} is not near ${b}`);
const TV = { cash: 8999, payment: 199, count: 104, frequency: "weekly" };
const MOTO = { cash: 24999, down: 2500, fees: 300, payment: 489, count: 78, frequency: "weekly" };
const sum = (rows, key) => rows.reduce((a, r) => a + r[key], 0);

test("the schedule ends at zero and adds up", () => {
  for (const offer of [TV, MOTO]) {
    const rows = plan.schedule(offer);
    const t = plan.terms(offer);
    assert.equal(rows.length, offer.count);
    near(rows.at(-1).balance, 0);
    near(sum(rows, "principal"), t.lent);
    near(sum(rows, "cost"), analyze(offer).extra); // cost of every payment = the extra
    near(rows.at(-1).paid, analyze(offer).total);
  }
});

test("without interest every payment only reduces the debt", () => {
  const rows = plan.schedule({ cash: 1200, payment: 100, count: 12, frequency: "monthly" });
  assert.equal(rows.length, 12);
  assert.ok(rows.every((r) => r.cost === 0 && r.principal === 100));
});

test("paying more each time ends sooner and costs less", () => {
  const same = plan.withExtra(TV, 0);
  const more = plan.withExtra(TV, 50);
  near(same.saved, 0);
  assert.equal(same.fewer, 0);
  assert.ok(more.count < TV.count && more.saved > 0);
  near(more.total + more.saved, 20696);
});

test("early payoff saves the interest not yet charged", () => {
  near(plan.payoffAt(TV, 104).saved, 0);
  const rows = plan.schedule(TV);
  near(plan.payoffAt(TV, 52).saved, sum(rows.slice(52), "cost"));
  assert.ok(plan.payoffAt(TV, 10).saved > plan.payoffAt(TV, 50).saved);
});

test("at its own yearly rate the payment is the same", () => {
  near(plan.atYearlyRate(TV, analyze(TV).effective).payment, 199);
  near(plan.atYearlyRate(TV, 0).total, 8999);
});

test("a longer term lowers the payment and raises the cost", () => {
  const list = plan.otherTerms(TV);
  assert.equal(list.find((x) => x.current).payment, 199);
  for (let i = 1; i < list.length; i++) {
    assert.ok(list[i].payment < list[i - 1].payment);
    assert.ok(list[i].extra > list[i - 1].extra);
  }
});

test("today's money: no inflation changes nothing, inflation lowers it", () => {
  near(plan.inTodaysMoney(TV, 0).total, 20696);
  assert.ok(plan.inTodaysMoney(TV, 0.05).total < 20696);
});

test("savings plan", () => {
  assert.equal(plan.savingsPlan(8999, 199, "weekly").count, 46);
  assert.ok(plan.savingsPlan(8999, 199, "weekly", 0.1).count < 46);
  assert.equal(plan.savingsPlan(8999, 0, "weekly"), null);
});

test("budget", () => {
  const b = plan.budget(analyze(TV), { income: 10000, hours: 200, otherDebts: 1000 });
  near(b.monthly, 862.33);
  near(b.share, 0.0862, 0.001);
  near(b.left, 8137.67);
  near(b.hoursExtra, 11697 / 50);
  assert.equal(plan.budget(analyze(TV), { income: 0 }), null);
});

test("payment dates", () => {
  const list = (start, f, n) => plan.paymentDates(plan.parseDate(start), f, n).map(plan.formatDate);
  assert.deepEqual(list("2026-12-28", "weekly", 3), ["2026-12-28", "2027-01-04", "2027-01-11"]);
  assert.deepEqual(list("2027-01-31", "monthly", 3), ["2027-01-31", "2027-02-28", "2027-03-31"]);
  assert.deepEqual(list("2027-02-10", "quincenal", 4), ["2027-02-15", "2027-02-28", "2027-03-15", "2027-03-31"]);
  assert.equal(plan.parseDate("2027-02-30"), null);
});

test("calendar file has one event per payment", () => {
  const dates = plan.paymentDates(new Date(2027, 0, 4), "weekly", 5);
  const file = plan.calendarFile(dates, (i) => `Pago ${i + 1}, $199`);
  assert.equal(file.match(/BEGIN:VEVENT/g).length, 5);
  assert.ok(file.includes("DTSTART;VALUE=DATE:20270104\r\n"));
  assert.ok(file.includes("SUMMARY:Pago 1\\, $199"));
});

test("an offer survives the trip through a link, and bad links are ignored", () => {
  const offer = { cash: 899.5, payment: 24.99, count: 78, frequency: "weekly", down: 50, fees: null, extraPerPayment: null };
  assert.deepEqual(plan.hashToOffer("#" + plan.offerToHash(offer)), offer);
  for (const bad of ["", "#x", "#oferta-hourly-1-1-1-1-1-1", "#oferta-weekly-1-2", "#oferta-weekly-<b>"]) assert.equal(plan.hashToOffer(bad), null);
});

test("CSV quotes what needs it", () => {
  assert.equal(plan.toCsv([["a", "b,c"], [1, 'd"e']]), '\ufeffa,"b,c"\r\n1,"d""e"\r\n');
});
