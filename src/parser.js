// Reads an installment ad in Spanish or English and finds the numbers in it.
//
// How it works:
//   1. Find every amount of money in the text.
//   2. Look at the words right before and right after each amount.
//   3. The closest known word decides what the amount is ("contado" -> cash
//      price, "semanales" -> payment, "enganche" -> down payment...).
//   4. Find the term ("104 semanas") and convert it to a number of payments.
//
// Anything it cannot find is left as null, so the page can ask for it.

import { PER_YEAR } from "./finance.js";

// Lowercase and without accents, keeping every character in its place so the
// positions still match the original text.
export function simplify(text) {
  return Array.from(text, (ch) => {
    const plain = ch.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    return plain.length === ch.length ? plain : ch;
  }).join("");
}

export function parseNumber(raw) {
  let s = raw.replace(/\s/g, "").replace(/[.,]+$/, "");
  const decimals = s.match(/[.,](\d{1,2})$/);
  if (decimals) {
    return Number(s.slice(0, decimals.index).replace(/[.,]/g, "") + "." + decimals[1]);
  }
  return Number(s.replace(/[.,]/g, ""));
}

const UNIT = {
  daily: "diari[oa]s?|dias?|daily|days?",
  weekly: "semanal(?:es|mente)?|semanas?|sem|weekly|weeks?|wks?|wk",
  biweekly: "bi-?weekly|(?:every )?(?:two|2|other) weeks?|fortnight(?:ly|s)?|catorcenal(?:es)?|catorcenas?",
  quincenal: "quincenal(?:es|mente)?|quincenas?|qnas?|twice a month|semi-?monthly",
  monthly: "mensual(?:es|mente)?|mensualidad(?:es)?|mes(?:es)?|msi|monthly|months?|mos?",
  yearly: "anual(?:es)?|anos?|years?|yrs?",
};
// Two-week units go first: "bi-weekly" also contains "weekly".
const UNIT_ORDER = ["biweekly", "quincenal", "daily", "weekly", "monthly", "yearly"];
const ANY_UNIT = UNIT_ORDER.map((u) => UNIT[u]).join("|");
const FREQ_UNITS = UNIT_ORDER.filter((u) => u !== "yearly").map((u) => UNIT[u]).join("|");

export function unitOf(text) {
  for (const unit of UNIT_ORDER) {
    if (new RegExp(`\\b(?:${UNIT[unit]})\\b`).test(text)) return unit;
  }
  return null;
}

const NUM = "\\d{1,3}(?:[,. ]\\d{3})+(?:[.,]\\d{1,2})?(?!\\d)|\\d+(?:[.,]\\d{1,2})?(?!\\d)";
const PAY_WORDS = "pagos?|abonos?|mensualidades|letras|payments?|installments?|instalments?|pay";

// Words that explain the amount that comes AFTER them.
const BEFORE = {
  old: "antes|de lista|precio regular|was|were|regularly|list price|msrp",
  cash: "contado|efectivo|precio(?: especial| normal| final)?|ahora|cuesta|vale|cash(?: price)?|price|retail(?: price)?|now|costs?|buy it for",
  down: "enganche|pago inicial|anticipo|down(?: payment)?|deposit|upfront|due today",
  fee: "comision(?: por apertura)?|apertura|gastos? de \\w+|seguro|fees?|insurance|protection plan",
  total: "total(?: a pagar)?|total of payments|total cost",
  payment: `${PAY_WORDS}|${FREQ_UNITS}|meses sin intereses|desde|solo|only|just|from`,
};

// Words that explain the amount that comes BEFORE them.
const AFTER = {
  cash: "(?:de |al |en |in )?(?:contado|efectivo|cash|retail)",
  down: "(?:de |as )?(?:enganche|anticipo|pago inicial|down|deposit|upfront|due today)",
  fee: "(?:de |por |in )?(?:comision|apertura|seguro|\\w+ fee|fee|insurance)",
  total: "(?:en |in )?total",
  payment:
    `(?:/|por |x |a la |al |cada |a |an |per |each |every |for )?\\s*(?:\\d{1,3}\\s*)?(?:${FREQ_UNITS}|${PAY_WORDS})`,
};

// "$19,999 a 18 meses" is a price spread over a term, not a payment.
const SPREAD = new RegExp(`^\\s*(?:(?:de contado|cash)\\s*)?(?:a|en|over)\\s+\\d{1,3}\\s*(?:${ANY_UNIT}|pagos?|payments?)(?![a-z])`);

// Finds the last match of a word list in `text` and how far it is from the end.
function distanceToEnd(words, text) {
  const re = new RegExp(`\\b(?:${words})(?![a-z])`, "g");
  let best = Infinity;
  for (const m of text.matchAll(re)) best = text.length - (m.index + m[0].length);
  return best;
}

function findAmounts(s) {
  const found = [];
  const add = (start, end, raw) => {
    if (found.some((f) => start < f.end && end > f.start)) return;
    const value = parseNumber(raw);
    if (value > 0) found.push({ start, end, value });
  };
  // $1,299   1,299 pesos   1299 usd
  for (const m of s.matchAll(new RegExp(`(?:mx|us)?[$€£]\\s?(${NUM})`, "g"))) {
    add(m.index, m.index + m[0].length, m[1]);
  }
  for (const m of s.matchAll(new RegExp(`(?<![\\d.,])(${NUM})\\s?(?:pesos|mxn|usd|dollars|dolares)\\b`, "g"))) {
    add(m.index, m.index + m[0].length, m[1]);
  }
  // Without a sign, only when the words leave no doubt: "de contado 8999",
  // "pagos semanales de 199".
  const sure = new RegExp(
    `\\b(?:contado|enganche|cash price|down payment|precio|(?:${PAY_WORDS})(?: (?:${FREQ_UNITS}))? (?:de|of))\\s*:?\\s*(?:de )?(${NUM})(?!\\s*(?:%|${ANY_UNIT}|${PAY_WORDS}))`,
    "g",
  );
  for (const m of s.matchAll(sure)) {
    const end = m.index + m[0].length;
    add(end - m[1].length, end, m[1]);
  }
  return found.sort((a, b) => a.start - b.start);
}

function classify(s, amounts) {
  amounts.forEach((a, i) => {
    const from = Math.max(i ? amounts[i - 1].end : 0, a.start - 45);
    const to = Math.min(i + 1 < amounts.length ? amounts[i + 1].start : s.length, a.end + 45);
    let before = s.slice(from, a.start).split(/[.;!](?=\s)/).pop();
    // "sin enganche" / "no down payment" is not a down payment.
    before = before.replace(
      /\b(?:sin|cero|no|zero|0)\s+(?:enganche|anticipo|down(?: payment)?|deposit|comision(?:es)?|fees?)/g,
      (x) => "_".repeat(x.length),
    );
    const after = s.slice(a.end, to).split(/[.;,!]/)[0].replace(/^\s*(?:pesos|mxn|usd|dollars)\b/, "");

    let best = { kind: null, distance: 30 };
    for (const [kind, words] of Object.entries(BEFORE)) {
      const distance = distanceToEnd(words, before);
      if (distance < best.distance) best = { kind, distance };
    }
    for (const [kind, words] of Object.entries(AFTER)) {
      const m = after.match(new RegExp(`^(\\s*)(?:${words})(?![a-z])`));
      if (!m) continue;
      // Directly after the amount is the strongest clue, unless a line break
      // separates them (then it may belong to the next line).
      const distance = m[1].includes("\n") ? 4 : -1;
      if (distance < best.distance) best = { kind, distance };
    }
    // "seguro de $15 semanales": the word right before wins over "semanales".
    if (distanceToEnd(BEFORE.fee, before) <= 5) best.kind = "fee";
    if (SPREAD.test(after) && best.kind !== "down" && best.kind !== "fee") best.kind = "spread";
    a.kind = best.kind;
    a.after = after;
    a.unit =
      unitOf((after.match(new RegExp(`^${AFTER.payment}`.replace("^", "^\\s*"))) || [""])[0]) ||
      unitOf(before.slice(-28));
    // "seguro de $15 semanales" is charged with every payment.
    a.repeats = a.kind === "fee" && new RegExp(`^\\s*(?:/|por |a la |al |cada |per |a |every )?\\s*(?:${FREQ_UNITS})\\b`).test(after);
  });
}

function findTerms(s, amounts) {
  const re = new RegExp(
    `(?<![\\d.,$])(\\d{1,3})\\s*(?:-\\s*)?((?:${ANY_UNIT}|${PAY_WORDS})(?:\\s+(?:${ANY_UNIT}|${PAY_WORDS}))?)(?![a-z])`,
    "g",
  );
  const terms = [];
  for (const m of s.matchAll(re)) {
    const start = m.index;
    const end = start + m[0].length;
    if (amounts.some((a) => start < a.end && end > a.start)) continue;
    const around = s.slice(Math.max(0, start - 22), start) + "|" + s.slice(end, end + 22);
    if (/garant|warrant|primer pago|first payment|devoluc|return|entrega|deliver|edad|years old/.test(around)) continue;
    // "every 2 weeks" is a frequency, not a term.
    if (/(?:every|cada)\s*$/.test(s.slice(0, start))) continue;
    const unit = unitOf(m[2]);
    const isCount = new RegExp(`\\b(?:${PAY_WORDS}|msi)\\b`).test(m[2]);
    terms.push({ start, end, value: Number(m[1]), unit, isCount });
  }
  // "12 x $450" and "4 interest-free payments"
  const loose = new RegExp(`(?<![\\d.,$])(\\d{1,3})\\s*(?:x\\s*(?=[$€£])|(?:interest-free|easy|equal|iguales|fijos)\\s+(?:${PAY_WORDS})\\b)`, "g");
  for (const m of s.matchAll(loose)) {
    terms.push({ start: m.index, end: m.index + m[0].trimEnd().length, value: Number(m[1]), unit: null, isCount: true });
  }
  return terms;
}

function toPayments(term, frequency) {
  if (term.isCount || !term.unit || term.unit === frequency) return term.value;
  const years = term.unit === "yearly" ? term.value : term.value / PER_YEAR[term.unit];
  return Math.round(years * PER_YEAR[frequency]);
}

const NO_INTEREST = /sin intereses|\bmsi\b|interest[- ]free|no interest|(?<![\d.])0\s?%\s?(?:de )?(?:interes|interest|apr)/;
export const MAX_YEARS = 10;

// Terms written with words become digits of the same length, so positions
// still match: "un año y medio" -> "18 meses     ".
const IN_WORDS = [
  [/\b(?:1|un) ano y medio\b/g, "18 meses"], [/\b(?:2|dos) anos y medio\b/g, "30 meses"], [/\bmedio ano\b/g, "6 meses"],
  [/\b(?:a|1|one) year and a half\b/g, "18 months"], [/\bun ano\b/g, "1 ano"], [/\bdos anos\b/g, "2 anos"], [/\btres anos\b/g, "3 anos"],
  [/\bone year\b/g, "1 year"], [/\btwo years\b/g, "2 years"], [/\bthree years\b/g, "3 years"],
  [/\bdoce (?=meses|pagos|mensualidades)/g, "12   "], [/\bseis (?=meses|pagos|mensualidades)/g, "6    "],
];

export function parseAd(text) {
  let s = simplify(text);
  for (const [words, digits] of IN_WORDS) s = s.replace(words, (m) => digits.padEnd(m.length));
  const amounts = findAmounts(s);
  classify(s, amounts);
  const terms = findTerms(s, amounts);

  const offer = {
    cash: null, payment: null, count: null, frequency: null,
    down: null, fees: null, extraPerPayment: null,
  };
  const guessed = [];
  const spans = [];
  const mark = (item, field) => spans.push({ start: item.start, end: item.end, field });
  const first = (kind) => amounts.find((a) => a.kind === kind);

  // Prefer a payment that names its period ("$199 semanales").
  let payment = amounts.find((a) => a.kind === "payment" && a.unit) || first("payment");
  const spread = first("spread");
  let cash = first("cash");
  // "$149 a 40 semanas. Contado $4,200": next to a bigger price it is the payment.
  if (spread && !payment && cash && cash.value > spread.value * 2) payment = spread;
  else if (spread && !cash) cash = spread;
  const loose = amounts.filter((a) => a !== payment && (a.kind === null || a.kind === "payment"));

  if (!payment && terms.length && loose.length) {
    payment = loose.reduce((a, b) => (b.value < a.value ? b : a));
    guessed.push("payment");
  }
  if (payment) {
    offer.payment = payment.value;
    mark(payment, "payment");
  }
  if (cash) {
    offer.cash = cash.value;
    mark(cash, "cash");
  } else if (payment) {
    const candidate = loose.filter((a) => a !== payment && a.value > payment.value * 2).pop();
    if (candidate) {
      offer.cash = candidate.value;
      guessed.push("cash");
      mark(candidate, "cash");
    }
  }
  const down = first("down");
  if (down) {
    offer.down = down.value;
    mark(down, "down");
  } else if (offer.cash) {
    // "enganche del 10%" / "10% down"
    const pct =
      s.match(/\b(?:enganche|anticipo|down payment)\s*(?:de |del |of |:)?\s*(\d{1,2})\s?%/) ||
      s.match(/(\d{1,2})\s?%\s*(?:de )?(?:enganche|anticipo|down)\b/);
    if (pct && Number(pct[1]) > 0) {
      offer.down = Math.round(offer.cash * Number(pct[1])) / 100;
      mark({ start: pct.index, end: pct.index + pct[0].length }, "down");
    }
  }
  for (const fee of amounts.filter((a) => a.kind === "fee")) {
    const field = fee.repeats ? "extraPerPayment" : "fees";
    offer[field] = (offer[field] || 0) + fee.value;
    mark(fee, field);
  }

  // How often you pay.
  const termUnit = terms.map((t) => t.unit).find((u) => u && u !== "yearly");
  offer.frequency = (payment && payment.unit !== "yearly" && payment.unit) || termUnit || null;
  if (!offer.frequency) {
    const anywhere = unitOf(s);
    if (anywhere && anywhere !== "yearly") offer.frequency = anywhere;
  }

  // For how long.
  const counted = terms.find((t) => t.isCount);
  if (counted || (terms.length && offer.frequency)) {
    const term = counted || terms.find((t) => t.unit === offer.frequency) || terms[0];
    offer.count = toPayments(term, offer.frequency);
    mark(term, "count");
  }

  // "$10,499 a 6 meses sin intereses" only gives the price: each payment is a
  // sixth of it. It is marked as a guess so the person confirms it.
  const free = NO_INTEREST.test(s);
  if (cash && cash === spread && !offer.payment && free && offer.count) {
    offer.payment = Math.round((offer.cash / offer.count) * 100) / 100;
    guessed.push("payment");
  }
  // Nobody signs for more than ten years of payments on a purchase.
  if (offer.count && offer.frequency) offer.count = Math.min(offer.count, MAX_YEARS * PER_YEAR[offer.frequency]);

  const totalStated = first("total");
  const rate = s.match(/\b(cat|apr)\b[^%\d]{0,25}(\d+(?:[.,]\d+)?)\s*%/) ||
    s.match(/(\d+(?:[.,]\d+)?)\s*%\s*(cat|apr)\b/);
  let statedRate = null;
  if (rate) {
    const isLabelFirst = /[a-z]/.test(rate[1]);
    statedRate = {
      type: isLabelFirst ? rate[1] : rate[2],
      value: Number((isLabelFirst ? rate[2] : rate[1]).replace(",", ".")) / 100,
    };
    statedRate.value = Math.round(statedRate.value * 1e6) / 1e6;
  }

  return {
    offer,
    guessed,
    spans: spans.sort((a, b) => a.start - b.start),
    currency: (text.match(/[$€£]/) || ["$"])[0],
    claims: {
      noInterest: free,
      statedTotal: totalStated ? totalStated.value : null,
      statedRate,
      mentionsPrepay: /liquid(?:ar|acion|e)\s+(?:anticipad|antes)|pagos? anticipad|prepay|pay (?:it )?off early|early payoff/.test(s),
    },
  };
}
