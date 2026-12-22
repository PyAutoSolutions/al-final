// Connects the page: input at the top, one view per tab, printed report.
import { analyze, PER_YEAR } from "./finance.js";
import { MAX_YEARS, parseAd } from "./parser.js";
import { findWarnings } from "./warnings.js";
import * as plan from "./plan.js";
import { EXAMPLES, TEXT } from "./i18n.js";
import { drawEngraving } from "./engraving.js";
import { balanceChart, paymentChart } from "./charts.js";

const $ = (id) => document.getElementById(id);
const FIELDS = ["payment", "frequency", "count", "cash", "down", "fees", "extraPerPayment"];
const REQUIRED = ["payment", "frequency", "count", "cash"];
const VIEWS = ["result", "schedule", "scenarios", "calendar", "budget", "compare", "method"];
// Inside another page (a preview) downloads and printing are blocked: copy instead.
const alone = window.top === window;

const store = {
  get(key, fallback) {
    try { return JSON.parse(localStorage.getItem("alfinal:" + key)) ?? fallback; } catch { return fallback; }
  },
  set(key, value) {
    try { localStorage.setItem("alfinal:" + key, JSON.stringify(value)); } catch { /* not saved */ }
  },
};

// The result can be read aloud by the device's own voice.
const canSpeak = "speechSynthesis" in window;

// ---- State ----
let lang = store.get("lang", (navigator.language || "es").startsWith("es") ? "es" : "en");
if (!TEXT[lang]) lang = "es";
let t = TEXT[lang];
let view = "result";
let parsed = parseAd("");
let edits = {}; // corrected by hand
let offer = {};
let result = null;
let rows = null; // amortization
let picked = 1; // payment inspected in the schedule
let saved = store.get("saved", []);
if (!Array.isArray(saved)) saved = [];
// What the person typed in the scenario, calendar and budget forms.
const inputs = { extra: "", payoff: null, fair: 30, inflation: 4, saving: "", yield: 0, start: "", income: "", hours: 192, debts: "" };

// ---- Formatting ----
const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const locale = () => (lang === "es" ? "es-MX" : "en-US");
const number = (v, digits = 0) => v.toLocaleString(locale(), { maximumFractionDigits: digits });
const moneyWith = (value, currency, cents) => {
  const digits = cents ? 2 : 0;
  return currency + Math.abs(value).toLocaleString(locale(), { minimumFractionDigits: digits, maximumFractionDigits: digits });
};
const hasCents = (v) => Math.abs(v - Math.round(v)) > 0.004 && Math.abs(v) < 1000;
const money = (value, currency = parsed.currency) => moneyWith(value, currency, hasCents(value));
const exact = (value) => moneyWith(value, parsed.currency, true);
const percent = (v) => v.toLocaleString(locale(), { style: "percent", maximumFractionDigits: 1 });
const longDate = (d) => d.toLocaleDateString(locale(), { day: "numeric", month: "long", year: "numeric" });
const duration = (years) => {
  const months = Math.round(years * 12);
  return t.duration(Math.floor(months / 12), months % 12);
};
const num = (v) => Math.max(0, Number(v) || 0);

// ---- Small builders ----
const fact = (label, value, note = "", hot = false) =>
  `<div${hot ? ' class="hot"' : ""}><dt>${label}${note ? `<small>${note}</small>` : ""}</dt><dd>${value}</dd></div>`;
const readout = (list) => list.map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join("");
const input = (key, label, attrs = 'min="0" step="any"') =>
  `<label>${label}<input id="i-${key}" type="number" inputmode="decimal" ${attrs} value="${inputs[key] ?? ""}"></label>`;
const heading = (section) => `<div><h2>${section.title}</h2>${section.intro ? `<p class="intro">${section.intro}</p>` : ""}</div>`;
const cells = (r) => {
  const { paymentsForItem: a, paymentsForCredit: b } = r;
  const label = `${t.result.itemPart(a)}. ${b ? t.result.creditPart(b) : ""}`;
  return r.count > 320
    ? `<div class="bar" role="img" aria-label="${label}"><i style="flex:${a}"></i>${b ? `<i class="x" style="flex:${b}"></i>` : ""}</div>`
    : `<div class="cells" role="img" aria-label="${label}">${"<i></i>".repeat(a)}${'<i class="x"></i>'.repeat(b)}</div>`;
};
const table = (head, body) =>
  `<table><thead><tr>${head.map((h) => `<th scope="col">${h}</th>`).join("")}</tr></thead><tbody>${body}</tbody></table>`;

// ---- Views: `build` runs once per language, `fill` on every change ----
const build = {
  result: () => `
    <div class="cols wide">
      <div class="block"><div id="answer" class="block" aria-live="polite"></div><div class="actions" id="resultActions">
        <button type="button" class="btn" id="save">${t.actions.save}</button>
        <button type="button" class="btn alt" id="makeReport">${alone ? t.actions.report : t.actions.reportCopy}</button>
        <button type="button" class="btn alt" id="share">${t.actions.share}</button>${canSpeak ? `<button type="button" class="btn alt" id="listen">${t.listen}</button>` : ""}</div></div>
      <div class="block"><h2 class="small">${t.result.data}</h2><p id="reading" class="reading"></p><p id="ask" class="ask" hidden></p>
        <form id="fields" class="form" autocomplete="off">${FIELDS.map((name) => `<label id="l-${name}">${t.fields[name]} <em></em>${
          name === "frequency"
            ? `<select id="f-${name}"><option value="">${t.choose}</option>${Object.keys(PER_YEAR).map((f) => `<option value="${f}">${t.freq[f]}</option>`).join("")}</select>`
            : `<input id="f-${name}" type="number" min="0" step="any" inputmode="decimal">`}</label>`).join("")}</form></div>
    </div>
    <div class="cols">
      <div class="block" id="indicators"></div>
      <div class="block" id="disclosure"></div>
    </div>
    <div class="note block" id="questions"></div>`,
  schedule: () => `${heading(t.schedule)}<p class="empty" data-empty hidden></p>
    <div data-body class="block">
      <h3>${t.schedule.chart}</h3>
      <div class="legend"><span>${t.schedule.item}</span><span class="x">${t.schedule.cost}</span></div>
      <div class="chart"><svg id="paymentChart" role="img" aria-label="${t.schedule.chart}"></svg></div>
      <label for="pick" id="pickLabel"></label><input type="range" id="pick" min="1" step="1">
      <div class="readout" id="pickOut" aria-live="polite"></div>
      <h3>${t.schedule.table}</h3><div class="scroll tall" tabindex="0" id="amortization"></div>
      <div class="actions"><button type="button" class="btn alt" id="csv">${alone ? t.actions.csv : t.actions.csvCopy}</button></div>
    </div>`,
  scenarios: () => `${heading(t.scenarios)}<p class="empty" data-empty hidden></p>
    <div data-body class="block" style="gap:48px">
      <div class="cols">
        <div class="block"><h3>${t.scenarios.extra}</h3><div class="form">${input("extra", t.scenarios.extraLabel)}</div><p class="verdict" id="extraOut" aria-live="polite"></p></div>
        <div class="block"><div class="legend"><span class="x line">${t.scenarios.normal}</span><span class="dash" id="fasterKey">${t.scenarios.faster}</span></div>
          <div class="chart"><svg id="balanceChart" role="img" aria-label="${t.scenarios.normal}"></svg></div></div>
      </div>
      <div class="cols">
        <div class="block"><h3>${t.scenarios.payoff}</h3><label for="i-payoff" id="payoffLabel"></label><input type="range" id="i-payoff" min="1" step="1"><p class="verdict" id="payoffOut" aria-live="polite"></p></div>
        <div class="block"><h3>${t.scenarios.fair}</h3><div class="form">${input("fair", t.scenarios.fairLabel)}</div><p class="verdict" id="fairOut" aria-live="polite"></p></div>
        <div class="block"><h3>${t.scenarios.saving}</h3><div class="form">${input("saving", t.scenarios.savingLabel)}${input("yield", t.scenarios.yieldLabel)}</div><p class="verdict" id="savingOut" aria-live="polite"></p></div>
        <div class="block"><h3>${t.scenarios.money}</h3><div class="form">${input("inflation", t.scenarios.moneyLabel)}</div><p class="verdict" id="moneyOut" aria-live="polite"></p></div>
      </div>
      <div class="block"><h3>${t.scenarios.terms}</h3><div class="scroll" id="termsOut"></div></div>
    </div>`,
  calendar: () => `${heading(t.calendar)}<p class="empty" data-empty hidden></p>
    <div data-body class="block">
      <div class="form"><label>${t.calendar.first}<input type="date" id="i-start" value="${inputs.start}"></label></div>
      <div class="readout" id="calendarOut"></div><div class="scroll tall" tabindex="0" id="dates"></div>
      <div class="actions"><button type="button" class="btn" id="ics">${alone ? t.actions.ics : t.actions.icsCopy}</button></div>
    </div>`,
  budget: () => `${heading(t.budget)}<p class="empty" data-empty hidden></p>
    <div data-body class="cols">
      <div class="form">${input("income", t.budget.income)}${input("hours", t.budget.hours)}${input("debts", t.budget.debts)}</div>
      <div class="block" id="budgetOut" aria-live="polite"></div>
    </div>`,
  compare: () => `${heading(t.compare)}<div id="saved"></div>`,
  method: () => {
    const m = t.method;
    return `<h2>${m.title}</h2><div class="prose"><p class="formula">${m.formulaNote}</p>${m.text.map((x) => `<p>${x}</p>`).join("")}</div>
      <div class="cols"><div class="block"><h3>${m.glossary}</h3><dl class="defs">${m.terms.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join("")}</dl></div>
      <div class="block"><h3>${m.limits}</h3><p>${m.limitsText}</p><h3>${m.sources}</h3>${m.links.map(([a, b]) => `<p class="sources"><a href="${b}" target="_blank" rel="noopener">${a}</a></p>`).join("")}</div></div>`;
  },
};

// Shows the view's body, or explains what is missing.
function ready(name, ok) {
  const root = $("v-" + name);
  root.querySelector("[data-empty]").hidden = ok;
  root.querySelector("[data-empty]").textContent = !(result && result.hasCash) ? t.needData : result.extra < -0.5 ? t.needCredit : t.needLoan;
  root.querySelector("[data-body]").hidden = !ok;
  root.querySelector("[data-body]").style.display = ok ? "" : "none";
  return ok;
}

function warningTexts() {
  // "Its own figures say otherwise" is only fair if nobody changed them.
  const untouched = !Object.keys(edits).length;
  return findWarnings(offer, result, parsed.claims)
    .filter((w) => untouched || w.id === "noInterest" || w.id === "cheaper")
    .map((w) => t.warn[w.id](
      w.id === "rate" ? { type: w.type.toUpperCase(), theirs: percent(w.theirs), ours: percent(w.ours) }
        : w.id === "total" ? { theirs: money(w.theirs), ours: money(w.ours) }
          : { extra: money(result.extra) }));
}

function verdict() {
  const r = t.result;
  if (!result.hasCash) return r.noCash;
  if (Math.abs(result.extra) < 1) return r.same;
  if (result.extra < 0) return r.under(money(result.extra));
  return result.times < 1.2 ? r.overSmall(money(result.extra)) : r.over(money(result.extra), number(result.times, 1));
}

function indicatorRows() {
  const r = t.result;
  const list = [];
  if (result.hasCash && result.extra > -0.5) {
    if (result.effective !== null) {
      list.push([r.effective, percent(result.effective), r.effectiveNote, true]);
      list.push([r.nominal, percent(result.nominal)]);
    }
    list.push([r.costPer, money((Math.max(0, result.extra) / result.cash) * 100)]);
  }
  list.push([r.monthly, money((result.payment * result.perYear) / 12)]);
  list.push([r.until, duration(result.years)]);
  const first = num(offer.down) + num(offer.fees);
  if (first) list.push([r.first, money(first)]);
  return list;
}

// The total counts up when it changes. Screen readers get only the final value.
const quiet = matchMedia("(prefers-reduced-motion: reduce)");
let lastTotal = null;
function countUp(from, to) {
  const el = $("answer").querySelector(".figure [aria-hidden]");
  const begin = performance.now();
  const step = (now) => {
    if (!el.isConnected) return;
    const p = Math.min(1, (now - begin) / 520);
    el.textContent = p < 1 ? money(Math.round(from + (to - from) * (1 - (1 - p) ** 3))) : money(to);
    if (p < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

const fill = {
  result() {
    const r = t.result;
    const text = $("ad").value;
    // Ad text with what was understood highlighted.
    let html = "";
    let at = 0;
    for (const span of parsed.spans) {
      if (span.start < at) continue;
      html += `${escapeHtml(text.slice(at, span.start))}<mark title="${t.fields[span.field]}">${escapeHtml(text.slice(span.start, span.end))}</mark>`;
      at = span.end;
    }
    $("reading").innerHTML = parsed.spans.length ? html + escapeHtml(text.slice(at)) : result ? "" : r.nothing;
    const missing = REQUIRED.filter((f) => !offer[f]).map((f) => r.names[f]);
    $("ask").hidden = !missing.length || !(offer.payment || offer.cash);
    if (missing.length) {
      const last = missing.pop();
      $("ask").textContent = r.ask(missing.length ? missing.join(", ") + r.and + last : last);
    }
    for (const name of FIELDS) {
      const need = REQUIRED.includes(name) && !offer[name];
      const guess = parsed.guessed.includes(name) && !(name in edits);
      $("l-" + name).className = need ? "need" : "";
      $("l-" + name).querySelector("em").textContent = need ? t.missing : guess ? t.guess : "";
      const field = $("f-" + name);
      if (document.activeElement !== field) field.value = offer[name] ?? "";
    }

    $("resultActions").hidden = !result;
    $("resultActions").style.display = result ? "" : "none";
    $("save").disabled = !(result && result.hasCash);
    $("indicators").innerHTML = result ? `<h2 class="small">${r.indicators}</h2><dl class="facts">${indicatorRows().map((x) => fact(...x)).join("")}</dl>` : "";
    if (!result) $("answer").innerHTML = "";
    else {
      const total = money(result.total);
      const warnings = warningTexts();
      $("answer").innerHTML =
        `<div><p>${r.youPay}</p><p class="figure${total.length > 7 ? " long" : ""}"><span aria-hidden="true">${total}</span><span class="sr">${total}</span></p></div><p class="verdict">${verdict()}</p>` +
        (result.hasCash && result.extra > -0.5 ? `${cells(result)}<div class="key"><span>${r.itemPart(result.paymentsForItem)}</span>${
          result.paymentsForCredit ? `<span class="x">${r.creditPart(result.paymentsForCredit)}</span>` : ""}</div>` : "") +
        (warnings.length ? `<div class="alert"><h2 class="small">${t.warnTitle}</h2>${warnings.map((w) => `<p>${w}</p>`).join("")}</div>` : "");
    }

    if (result && result.total !== lastTotal && !quiet.matches) {
      if (lastTotal !== null) countUp(lastTotal, result.total);
      $("answer").classList.remove("fresh");
      void $("answer").offsetWidth; // restart the reveal
      $("answer").classList.add("fresh");
    }
    lastTotal = result ? result.total : null;

    // What the ad itself states (corrections by hand don't count).
    const ad = parsed.offer;
    const states = { ...Object.fromEntries(["cash", "payment", "count", "frequency"].map((f) => [f, Boolean(ad[f])])), total: Boolean(parsed.claims.statedTotal), rate: Boolean(parsed.claims.statedRate), prepay: parsed.claims.mentionsPrepay };
    const stated = Object.values(states).filter(Boolean).length;
    $("disclosure").innerHTML = text.trim()
      ? `<h2 class="small">${r.disclosure}</h2><p>${r.disclosureScore(stated, Object.keys(states).length)}</p><ul class="check">${Object.entries(states)
          .map(([k, ok]) => `<li class="${ok ? "yes" : "no"}"><span>${r.items[k]}</span><b>${ok ? r.yes : r.no}</b></li>`).join("")}</ul><p class="intro" style="margin:0">${r.law}</p>` : "";
    const q = r.q;
    $("questions").innerHTML = `<h2 class="small">${r.questions}</h2><ol class="numbered">${[!offer.cash && q.cash, q.cat, !offer.fees && q.fees, q.early, q.late]
      .filter(Boolean).map((x) => `<li>${x}</li>`).join("")}</ol>`;
  },

  schedule() {
    if (!ready("schedule", rows)) return;
    picked = Math.min(Math.max(1, picked), rows.length);
    $("pick").max = rows.length;
    const move = paymentChart($("paymentChart"), rows, money, (k) => { picked = k; showPicked(); });
    const showPicked = () => {
      const row = rows[picked - 1];
      const s = t.schedule;
      $("pick").value = picked;
      $("pickLabel").textContent = s.pick(picked, rows.length);
      $("pickOut").innerHTML = readout([[s.cost, exact(row.cost)], [s.item, exact(row.principal)], [s.balance, exact(row.balance)], [s.paid, exact(row.paid)]]);
      move(picked);
    };
    $("pick").oninput = (e) => { picked = Number(e.target.value); showPicked(); };
    showPicked();
    $("amortization").innerHTML = table(t.schedule.head, rows.map((r) =>
      `<tr><td>${r.k}</td><td>${exact(r.payment)}</td><td>${exact(r.cost)}</td><td>${exact(r.principal)}</td><td>${exact(r.balance)}</td></tr>`).join(""));
  },

  scenarios() {
    if (!ready("scenarios", rows)) return;
    const s = t.scenarios;
    const period = t.periods[offer.frequency];
    const more = num(inputs.extra) ? plan.withExtra(offer, num(inputs.extra)) : null;
    $("extraOut").innerHTML = more ? s.extraResult(more.fewer, money(more.saved), period) : s.extraNone;
    $("fasterKey").style.display = more ? "" : "none";
    balanceChart($("balanceChart"), plan.terms(offer).lent, rows, more && more.rows, money);

    const k = Math.min(inputs.payoff || Math.ceil(rows.length / 2), rows.length);
    $("i-payoff").max = rows.length;
    $("i-payoff").value = k;
    const off = plan.payoffAt(offer, k);
    $("payoffLabel").textContent = s.payoffLabel(off.k, rows.length);
    $("payoffOut").innerHTML = s.payoffResult(money(off.balance), money(off.saved));

    const fair = plan.atYearlyRate(offer, num(inputs.fair) / 100);
    $("fairOut").innerHTML = (fair.difference >= 0 ? s.fairResult : s.fairWorse)(money(fair.payment), money(fair.difference));

    const today = plan.inTodaysMoney(offer, num(inputs.inflation) / 100);
    $("moneyOut").innerHTML = today.extra > 0.5 ? s.moneyResult(money(today.total), money(today.extra)) : s.moneyResultLess(money(today.total));

    if (document.activeElement !== $("i-saving") && !inputs.saving) $("i-saving").placeholder = result.payment;
    const saving = plan.savingsPlan(result.cash, num(inputs.saving) || result.payment, offer.frequency, num(inputs.yield) / 100);
    $("savingOut").innerHTML = saving ? s.savingResult(saving.count, period, money(result.extra)) : "";

    $("termsOut").innerHTML = table(s.termsHead, plan.otherTerms(offer).map((x) =>
      `<tr${x.current ? ' class="now"' : ""}><td>${x.count}</td><td>${money(x.payment)}</td><td>${money(x.total)}</td><td>${money(x.extra)}</td></tr>`).join(""));
  },

  calendar() {
    if (!ready("calendar", rows)) return;
    const first = plan.parseDate($("i-start").value);
    $("ics").disabled = !first;
    if (!first) {
      $("calendarOut").textContent = t.calendar.invalid;
      $("dates").innerHTML = "";
      return;
    }
    const dates = plan.paymentDates(first, offer.frequency, rows.length);
    $("calendarOut").innerHTML = readout([[t.calendar.next, money(result.payment)], [t.calendar.last, longDate(dates.at(-1))]]);
    $("dates").innerHTML = table(t.calendar.head, dates.map((d, i) => `<tr><td>${i + 1}</td><td>${d.toLocaleDateString(locale(), { day: "numeric", month: "short", year: "numeric" })}</td><td>${money(rows[i].balance)}</td></tr>`).join(""));
  },

  budget() {
    if (!ready("budget", Boolean(result && result.hasCash))) return;
    const b = plan.budget(result, { income: num(inputs.income), hours: num(inputs.hours), otherDebts: num(inputs.debts) });
    const s = t.budget;
    if (!b) {
      $("budgetOut").innerHTML = `<p class="verdict">${s.empty}</p>`;
      return;
    }
    const list = [[s.monthly, money(b.monthly)], [s.share, percent(b.share), "", true]];
    if (num(inputs.debts)) list.push([s.shareOther, percent(b.shareWithOther)]);
    if (b.left >= 0) list.push([s.left, money(b.left)]);
    if (b.hoursTotal) list.push([s.hoursTotal, number(b.hoursTotal)], [s.hoursExtra, number(b.hoursExtra), "", true]);
    $("budgetOut").innerHTML = `<dl class="facts">${list.map((x) => fact(...x)).join("")}</dl>${b.left < 0 ? `<div class="alert">${s.over}</div>` : ""}`;
  },

  compare() {
    const s = t.compare;
    const list = saved.map((x, index) => ({ ...x, index, r: x && x.offer && analyze(x.offer) })).filter((x) => x.r && x.r.hasCash)
      .map((x) => ({ ...x, values: { extra: x.r.extra, effective: x.r.effective ?? Infinity, monthly: (x.r.payment * x.r.perYear) / 12 } }));
    const best = {};
    if (list.length > 1) for (const key of ["extra", "effective", "monthly"]) best[key] = Math.min(...list.map((x) => x.values[key]));
    const top = Math.max(...list.map((x) => x.r.total));
    $("saved").innerHTML = list.length ? `<div class="legend" style="margin-bottom:18px"><span>${s.item}</span><span class="x">${s.cost}</span></div>` + list.map((x) => {
      const cur = "$€£".includes(x.currency) ? x.currency : "$";
      const extra = Math.max(0, x.r.extra);
      const badges = Object.keys(best).filter((key) => x.values[key] === best[key]).map((key) => `<span class="badge">${s.best[key]}</span>`).join("");
      return `<article class="offer"><div>${badges}</div><div class="head"><label style="flex:1">${s.name}<input data-name="${x.index}" value="${escapeHtml(x.name || `${s.offer} ${x.index + 1}`)}"></label></div>
        <p>${x.r.count} × ${money(x.r.payment, cur)} ${t.freqAdj[x.offer.frequency]}</p>
        <div class="bar" style="width:${(x.r.total / top) * 100}%"><i style="flex:${x.r.total - extra}"></i>${extra ? `<i class="x" style="flex:${extra}"></i>` : ""}</div>
        <div class="readout">${readout([[s.total, money(x.r.total, cur)], [s.extra, money(extra, cur)], [s.rate, x.r.effective === null ? "—" : percent(x.r.effective)], [s.monthly, money(x.values.monthly, cur)], [s.time, duration(x.r.years)]])}</div>
        <div><button type="button" class="link" data-open="${x.index}">${s.open}</button> <button type="button" class="link" data-remove="${x.index}">${s.remove}</button></div></article>`;
    }).join("") : `<p class="empty">${s.empty}</p>`;
  },
  method() {},
};

// ---- Updating ----
function update() {
  offer = { ...parsed.offer, ...edits };
  result = analyze(offer);
  rows = plan.schedule(offer);
  fill[view]();
  drawEngraving($("engraving"), { count: result?.count, times: result?.times });
}

const currentFrequency = () => edits.frequency ?? parsed.offer.frequency;

function readAd() {
  parsed = parseAd($("ad").value);
  edits = {};
  inputs.payoff = null;
  picked = 1;
  store.set("ad", $("ad").value);
  update();
}

function loadOffer(newOffer, currency = "$") {
  $("ad").value = "";
  parsed = { ...parseAd(""), currency };
  edits = { ...newOffer };
  inputs.payoff = null;
  picked = 1;
}

function show(name, focus) {
  view = name;
  for (const v of VIEWS) {
    const tab = $("t-" + v);
    tab.setAttribute("aria-selected", v === name);
    tab.tabIndex = v === name ? 0 : -1;
    $("v-" + v).hidden = v !== name;
  }
  const tabs = $("tabs");
  const tab = $("t-" + name);
  tabs.scrollTo({ left: tab.offsetLeft - tabs.clientWidth / 2 + tab.clientWidth / 2 });
  if (focus) tab.focus({ preventScroll: true });
  const root = $("v-" + name);
  root.classList.remove("enter");
  void root.offsetWidth;
  root.classList.add("enter");
  fill[name]();
}

function applyLanguage() {
  t = TEXT[lang];
  document.documentElement.lang = lang;
  document.querySelectorAll("[data-t]").forEach((el) => { el.textContent = t[el.dataset.t]; });
  $("lang").textContent = t.switchTo;
  $("lang").lang = lang === "es" ? "en" : "es";
  $("photoText").textContent = t.photo;
  $("paste").textContent = t.paste;
  $("clear").textContent = t.clear;
  $("examples").innerHTML = `<option value="">${t.pickExample}</option>` + EXAMPLES[lang].map(([name], i) => `<option value="${i}">${name}</option>`).join("");
  $("tabs").innerHTML = VIEWS.map((v) => `<button type="button" role="tab" id="t-${v}" aria-controls="v-${v}">${t.tabs[v]}</button>`).join("");
  $("views").innerHTML = VIEWS.map((v) => `<section class="view" role="tabpanel" id="v-${v}" aria-labelledby="t-${v}" hidden>${build[v]()}</section>`).join("");
}

// ---- Actions ----
function flash(button, message) {
  const before = button.dataset.label || button.textContent;
  button.dataset.label = before;
  button.textContent = message;
  setTimeout(() => { button.textContent = before; }, 1800);
}
async function copy(text, button) {
  try {
    await navigator.clipboard.writeText(text);
    flash(button, t.actions.copied);
  } catch {
    flash(button, t.actions.copyFailed);
  }
}
function deliver(name, type, text, button) {
  if (!alone) return copy(text.replace("\ufeff", ""), button);
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

function summary() {
  const lines = [t.report.line({ count: result.count, freq: t.freqAdj[offer.frequency], payment: money(result.payment), total: money(result.total) })];
  if (result.hasCash) {
    lines.push(t.report.lineCash({ cash: money(result.cash), extra: result.extra < 0 ? "-" + money(result.extra) : money(result.extra), rate: result.effective === null ? "—" : percent(result.effective) }));
  }
  return lines.concat(warningTexts()).join("\n");
}

const actions = {
  listen(button) {
    const voice = window.speechSynthesis;
    if (voice.speaking) { voice.cancel(); return; }
    const speech = new SpeechSynthesisUtterance(`${t.result.youPay}: ${summary()}`);
    speech.lang = locale();
    speech.onend = speech.onerror = () => { button.textContent = t.listen; };
    button.textContent = t.stop;
    voice.speak(speech);
  },
  save(button) {
    const text = $("ad").value.trim().split(/[.:,\n]/)[0].slice(0, 40);
    saved.push({ offer, currency: parsed.currency, name: text || `${t.compare.offer} ${saved.length + 1}` });
    store.set("saved", saved);
    flash(button, t.actions.saved);
  },
  async share(button) {
    const text = summary();
    const url = alone ? `${location.origin}${location.pathname}#${plan.offerToHash(offer)}` : undefined;
    if (alone && navigator.share) {
      try { return await navigator.share({ text, url }); } catch (error) { if (error.name === "AbortError") return; }
    }
    copy(url ? `${text}\n${url}` : text, button);
  },
  csv(button) {
    const plain = (v) => v.toFixed(2);
    deliver("al-final.csv", "text/csv", plan.toCsv([t.schedule.head, ...rows.map((r) => [r.k, plain(r.payment), plain(r.cost), plain(r.principal), plain(r.balance)])]), button);
  },
  ics(button) {
    const dates = plan.paymentDates(plan.parseDate($("i-start").value), offer.frequency, rows.length);
    const title = (i) => t.calendar.event(i + 1, dates.length, money(rows[i].payment));
    if (!alone) return copy(dates.map((d, i) => `${longDate(d)}. ${title(i)}`).join("\n"), button);
    deliver("al-final.ics", "text/calendar", plan.calendarFile(dates, title), button);
  },
  makeReport(button) {
    if (!alone) return copy(`${t.report.title}\n${longDate(new Date())}\n\n${summary()}\n\n${t.disclaimer}`, button);
    const r = t.report;
    const ad = $("ad").value.trim();
    const warnings = warningTexts();
    $("report").innerHTML = `<h1>${r.title}</h1><p>${r.date}: ${longDate(new Date())}</p>
      <h2>${ad ? r.ad : r.manual}</h2>${ad ? `<p style="white-space:pre-wrap">${escapeHtml(ad)}</p>` : ""}
      <dl class="facts">${FIELDS.filter((f) => offer[f]).map((f) => fact(t.fields[f], f === "frequency" ? t.freq[offer[f]] : f === "count" ? offer[f] : money(offer[f]))).join("")}</dl>
      <h2>${r.summary}</h2><p>${t.result.youPay}</p><p class="figure">${money(result.total)}</p><p class="verdict">${verdict()}</p>${result.hasCash && result.extra > -0.5 ? `<br>${cells(result)}` : ""}
      ${warnings.length ? `<h2>${t.warnTitle}</h2>${warnings.map((w) => `<p>${w}</p>`).join("")}` : ""}
      <h2>${t.result.indicators}</h2><dl class="facts">${indicatorRows().map((x) => fact(...x)).join("")}</dl>
      ${rows ? `<h2>${t.schedule.table}</h2>${table(t.schedule.head, rows.map((x) => `<tr><td>${x.k}</td><td>${exact(x.payment)}</td><td>${exact(x.cost)}</td><td>${exact(x.principal)}</td><td>${exact(x.balance)}</td></tr>`).join(""))}` : ""}
      <p><br>${t.disclaimer} ${r.note}</p>`;
    window.print();
  },
};

// ---- Events ----
$("ad").addEventListener("input", readAd);
$("clear").addEventListener("click", () => {
  $("ad").value = "";
  readAd();
  show("result");
  $("ad").focus();
});
$("paste").hidden = !(alone && navigator.clipboard?.readText);
$("paste").addEventListener("click", async () => {
  try {
    const text = await navigator.clipboard.readText();
    if (!text.trim()) return;
    $("ad").value = text.slice(0, 4000);
    readAd();
    show("result");
  } catch { $("ad").focus(); /* permission denied: paste by hand */ }
});
$("examples").addEventListener("change", (e) => {
  if (e.target.value === "") return;
  $("ad").value = EXAMPLES[lang][e.target.value][1];
  e.target.value = "";
  readAd();
  show("result");
});
$("photo").addEventListener("change", async (e) => {
  const file = e.target.files[0];
  e.target.value = "";
  if (!file) return;
  const status = $("photoStatus");
  status.textContent = t.photoReading(percent(0));
  try {
    const { readPhoto } = await import("./ocr.js");
    const text = await readPhoto(file, lang === "es" ? "spa" : "eng", (p) => { status.textContent = t.photoReading(percent(Math.round(p * 100) / 100)); });
    if (!text) { status.textContent = t.photoEmpty; return; }
    $("ad").value = text;
    readAd();
    show("result");
    status.textContent = t.photoDone;
  } catch (error) {
    console.warn(error);
    status.textContent = t.photoFailed;
  }
});
$("tabs").addEventListener("click", (e) => {
  if (!e.target.id.startsWith("t-")) return;
  show(e.target.id.slice(2));
  // Keep the tabs in place and start the new view from its top.
  const top = $("views").offsetTop - $("tabs").offsetHeight;
  if (window.scrollY > top) window.scrollTo({ top });
});
$("tabs").addEventListener("keydown", (e) => {
  const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
  if (!step) return;
  e.preventDefault();
  show(VIEWS[(VIEWS.indexOf(view) + step + VIEWS.length) % VIEWS.length], true);
});
$("views").addEventListener("submit", (e) => e.preventDefault());
$("views").addEventListener("input", (e) => {
  const { id, value, dataset } = e.target;
  if (id.startsWith("f-")) {
    const name = id.slice(2);
    edits[name] = name === "frequency" ? value || null : num(value) || null;
    if (name === "count" && edits.count) {
      edits.count = Math.min(Math.round(edits.count) || 1, MAX_YEARS * (PER_YEAR[currentFrequency()] || 365));
      if (edits.count !== Number(value) && Number.isInteger(Number(value))) e.target.value = edits.count;
    }
    update();
  } else if (id.startsWith("i-")) {
    const key = id.slice(2);
    inputs[key] = key === "payoff" ? Number(value) : value;
    fill[view]();
  } else if (dataset.name !== undefined) {
    saved[dataset.name].name = value.slice(0, 60);
    store.set("saved", saved);
  }
});
$("views").addEventListener("click", (e) => {
  const button = e.target.closest("button");
  if (!button) return;
  if (actions[button.id]) actions[button.id](button);
  if (button.dataset.remove !== undefined) {
    saved.splice(Number(button.dataset.remove), 1);
    store.set("saved", saved);
    fill.compare();
  }
  if (button.dataset.open !== undefined) {
    const s = saved[button.dataset.open];
    loadOffer(s.offer, s.currency);
    update();
    show("result");
  }
});
$("lang").addEventListener("click", () => {
  const i = EXAMPLES[lang].findIndex(([, ad]) => ad === $("ad").value);
  lang = lang === "es" ? "en" : "es";
  store.set("lang", lang);
  applyLanguage();
  if (i >= 0 && !Object.keys(edits).length) {
    $("ad").value = EXAMPLES[lang][i][1];
    readAd();
  } else update();
  show(view);
});
let width = 0;
new ResizeObserver(() => {
  if (width === innerWidth) return;
  width = innerWidth;
  drawEngraving($("engraving"), { count: result?.count, times: result?.times });
  if (view === "schedule" || view === "scenarios") fill[view]();
}).observe(document.body);

// A shared link opened while the app is already open.
window.addEventListener("hashchange", () => {
  const linkedOffer = plan.hashToOffer(location.hash);
  if (!linkedOffer) return;
  history.replaceState(null, "", location.pathname);
  loadOffer(linkedOffer);
  update();
  show("result");
});

// ---- Start: a shared link, text shared from another app, the last ad or an example ----
const nextWeek = new Date();
nextWeek.setDate(nextWeek.getDate() + 7);
inputs.start = plan.formatDate(nextWeek);
applyLanguage();
if (!alone) $("home").removeAttribute("href");
const linked = plan.hashToOffer(location.hash);
const params = new URLSearchParams(location.search);
const shared = [params.get("title"), params.get("text")].filter(Boolean).join("\n");
if (shared || linked) history.replaceState(null, "", location.pathname);
if (linked && !shared) {
  loadOffer(linked);
  update();
} else {
  $("ad").value = shared.slice(0, 4000) || (store.get("ad", null) ?? EXAMPLES[lang][0][1]);
  readAd();
}
show("result");

if ("serviceWorker" in navigator && alone) {
  navigator.serviceWorker.register("sw.js").catch(() => { /* works online only */ });
}
