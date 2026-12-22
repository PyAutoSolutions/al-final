// Deeper analysis of an offer: payment by payment, scenarios, dates, budget.
// Pure functions. The rate comes from finance.js.
import { PER_YEAR, analyze, presentValue, ratePerPeriod } from "./finance.js";

// The numbers every function below needs, or null if the offer is incomplete.
export function terms(offer) {
  const result = analyze(offer);
  if (!result || !result.hasCash || result.extra < -0.5) return null;
  const upfront = (Number(offer.down) || 0) + (Number(offer.fees) || 0);
  const lent = result.cash - upfront;
  const rate = ratePerPeriod(lent, result.payment, result.count);
  if (rate === null) return null;
  return { lent, rate, upfront, payment: result.payment, count: result.count, perYear: result.perYear, cash: result.cash, total: result.total };
}

// Splits every payment into cost (interest and charges) and debt reduction.
export function schedule(offer, extraEachTime = 0) {
  const t = terms(offer);
  if (!t) return null;
  const rows = [];
  let balance = t.lent;
  let paid = t.upfront;
  for (let k = 1; k <= t.count && balance > 0.005; k++) {
    const cost = balance * t.rate;
    const due = balance + cost;
    // The last payment only covers what is left.
    const payment = k === t.count && !extraEachTime ? due : Math.min(t.payment + extraEachTime, due);
    balance = Math.max(0, due - payment);
    paid += payment;
    rows.push({ k, payment, cost, principal: payment - cost, balance, paid });
  }
  return rows;
}

// Paying more each time: how many payments and how much money it saves.
export function withExtra(offer, extra) {
  const rows = schedule(offer, Math.max(0, extra));
  if (!rows) return null;
  const t = terms(offer);
  const total = rows.at(-1).paid;
  return { rows, count: rows.length, total, saved: Math.max(0, t.total - total), fewer: t.count - rows.length };
}

// Paying everything off right after payment number k.
export function payoffAt(offer, k) {
  const rows = schedule(offer);
  if (!rows) return null;
  const row = rows[Math.min(Math.max(1, Math.round(k)), rows.length) - 1];
  const total = row.paid + row.balance;
  return { k: row.k, balance: row.balance, total, saved: Math.max(0, terms(offer).total - total) };
}

// The payment this same purchase would have at another yearly rate.
export function atYearlyRate(offer, yearly) {
  const t = terms(offer);
  if (!t || !(yearly >= 0)) return null;
  const r = Math.pow(1 + yearly, 1 / t.perYear) - 1;
  const payment = r === 0 ? t.lent / t.count : (t.lent * r) / (1 - Math.pow(1 + r, -t.count));
  return { payment, total: t.upfront + payment * t.count, difference: (t.payment - payment) * t.count };
}

// The same rate with shorter and longer terms.
export function otherTerms(offer) {
  const t = terms(offer);
  if (!t) return null;
  const counts = [0.25, 0.5, 0.75, 1, 1.25, 1.5].map((f) => Math.max(1, Math.round(t.count * f)));
  return [...new Set(counts)].map((count) => {
    const payment = count === t.count ? t.payment
      : t.rate === 0 ? t.lent / count : (t.lent * t.rate) / (1 - Math.pow(1 + t.rate, -count));
    const total = t.upfront + payment * count;
    return { count, payment, total, extra: total - t.cash, current: count === t.count };
  });
}

// What the payments are worth in today's money with a given yearly inflation.
export function inTodaysMoney(offer, inflation) {
  const t = terms(offer);
  if (!t || !(inflation >= 0)) return null;
  const r = Math.pow(1 + inflation, 1 / t.perYear) - 1;
  const total = t.upfront + presentValue(t.payment, t.count, r);
  return { total, extra: total - t.cash };
}

// Saving until reaching a goal, with an optional yearly yield.
export function savingsPlan(goal, amount, frequency, yearlyYield = 0) {
  if (!(goal > 0) || !(amount > 0) || !PER_YEAR[frequency]) return null;
  const r = Math.pow(1 + yearlyYield, 1 / PER_YEAR[frequency]) - 1;
  let saved = 0;
  let n = 0;
  while (saved < goal - 0.005) {
    saved = saved * (1 + r) + amount;
    if (++n > 20000) return null;
  }
  return { count: n, deposited: n * amount, earned: saved - n * amount };
}

export function budget(result, { income, hours, otherDebts }) {
  if (!result || !(income > 0)) return null;
  const monthly = (result.payment * result.perYear) / 12;
  const other = Number(otherDebts) || 0;
  const hourly = hours > 0 ? income / hours : null;
  return {
    monthly,
    share: monthly / income,
    shareWithOther: (monthly + other) / income,
    left: income - monthly - other,
    hoursTotal: hourly ? result.total / hourly : null,
    hoursExtra: hourly && result.hasCash ? Math.max(0, result.extra) / hourly : null,
  };
}

// ---- Dates. Always local dates, never UTC. ----

export function parseDate(text) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text || "");
  if (!m) return null;
  const date = new Date(+m[1], +m[2] - 1, +m[3]);
  return date.getMonth() === +m[2] - 1 ? date : null;
}
export function formatDate(d) {
  const two = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
}

export function paymentDates(first, frequency, count) {
  const y = first.getFullYear();
  const m = first.getMonth();
  const d = first.getDate();
  const lastDay = (year, month) => new Date(year, month + 1, 0).getDate();
  if (frequency === "quincenal") {
    // Mexican custom: the 15th and the last day of each month.
    const dates = [];
    for (let i = 0; dates.length < count; i++) {
      for (const date of [new Date(y, m + i, 15), new Date(y, m + i + 1, 0)]) {
        if (date >= first && dates.length < count) dates.push(date);
      }
    }
    return dates;
  }
  return Array.from({ length: count }, (_, i) => {
    if (frequency === "monthly") {
      const month = new Date(y, m + i, 1);
      return new Date(month.getFullYear(), month.getMonth(), Math.min(d, lastDay(month.getFullYear(), month.getMonth())));
    }
    return new Date(y, m, d + i * { daily: 1, weekly: 7, biweekly: 14 }[frequency]);
  });
}

// A calendar file with one reminder per payment (iCalendar, RFC 5545).
export function calendarFile(dates, titleOf, stamp = new Date()) {
  const compact = (d) => formatDate(d).replace(/-/g, "");
  const escape = (s) => s.replace(/([\\;,])/g, "\\$1").replace(/\n/g, "\\n");
  const now = stamp.toISOString().replace(/[-:]|\.\d+/g, "");
  const events = dates.flatMap((date, i) => [
    "BEGIN:VEVENT", `UID:${compact(date)}-${i + 1}-${now}@al-final`, `DTSTAMP:${now}`,
    `DTSTART;VALUE=DATE:${compact(date)}`, `SUMMARY:${escape(titleOf(i))}`,
    "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${escape(titleOf(i))}`, "TRIGGER:-PT12H", "END:VALARM", "END:VEVENT",
  ]);
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Al Final//ES", "CALSCALE:GREGORIAN", ...events, "END:VCALENDAR", ""].join("\r\n");
}

// ---- Offer in a link: #oferta-<cents>-<frequency>-... ----

const LINK_FIELDS = ["cash", "payment", "count", "down", "fees", "extraPerPayment"];
export function offerToHash(offer) {
  const n = (f) => Math.round((Number(offer[f]) || 0) * (f === "count" ? 1 : 100));
  return `oferta-${offer.frequency}-${LINK_FIELDS.map(n).join("-")}`;
}
export function hashToOffer(hash) {
  const m = /^#?oferta-([a-z]+)((?:-\d{1,12}){6})$/.exec(hash || "");
  if (!m || !PER_YEAR[m[1]]) return null;
  const values = m[2].slice(1).split("-").map(Number);
  const offer = { frequency: m[1] };
  LINK_FIELDS.forEach((f, i) => { offer[f] = values[i] ? values[i] / (f === "count" ? 1 : 100) : null; });
  return offer;
}

export const toCsv = (rows) =>
  "\ufeff" + rows.map((r) => r.map((c) => (/[",\n]/.test(String(c)) ? `"${String(c).replace(/"/g, '""')}"` : c)).join(",")).join("\r\n") + "\r\n";
