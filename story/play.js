// Two things to play with: a game of choosing the cheaper ad, and a simulator
// whose deal can be opened in the tool. All totals come from the tool's code.
import { analyze } from "../src/finance.js";
import { offerToHash, withExtra } from "../src/plan.js";
import { play as sound } from "./sound.js";

const $ = (s) => document.querySelector(s);
const el = (tag, props = {}, ...kids) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...kids);
  return node;
};

// ---- Game ----
// Prices are made up for the game, and the page says so.
const W = "weekly";
const Q = "quincenal";
const M = "monthly";
export const ROUNDS = [
  { es: "Celular", en: "Phone", a: { payment: 159, count: 52, frequency: W }, b: { payment: 249, count: 30, frequency: W },
    why: { es: "El pago más chico duró 22 semanas más.", en: "The smaller payment lasted 22 more weeks." } },
  { es: "Lavadora", en: "Washer", a: { payment: 99, count: 104, frequency: W }, b: { down: 1500, payment: 350, count: 24, frequency: Q },
    why: { es: "Pedía enganche, y aun así salió más barata que dos años de pagos chicos.", en: "It asked for a down payment, and still beat two years of small payments." } },
  { es: "Bicicleta", en: "Bicycle", a: { cash: 8900 }, b: { payment: 850, count: 12, frequency: M, free: true },
    why: { es: "Decía «sin intereses», pero sus pagos suman más que el precio de contado.", en: "It said “interest-free”, but its payments add up to more than the cash price." } },
  { es: "Licuadora", en: "Blender", a: { payment: 210, count: 9, frequency: M }, b: { payment: 55, count: 39, frequency: W },
    why: { es: "Son $55 contra $210, pero cada mes trae más de cuatro semanas.", en: "It's $55 against $210, but every month has more than four weeks." } },
  { es: "Refrigerador", en: "Refrigerator", a: { payment: 129, frequency: W }, b: { payment: 720, count: 18, frequency: M }, trap: true,
    why: { es: "Un anuncio no dice cuántos pagos son. Sin ese dato no se puede saber su total.", en: "One ad doesn't say how many payments there are. Without that, its total can't be known." } },
];
export const totalOf = (d) => (d.cash ? d.cash : d.count ? analyze(d).total : null);
export const answerOf = (r) => (r.trap ? "b" : totalOf(r.a) < totalOf(r.b) ? "a" : "b");

const WORDS = {
  es: { freq: { weekly: "a la semana", quincenal: "a la quincena", monthly: "al mes" }, units: { weekly: "semanas", quincenal: "quincenas", monthly: "meses" },
    cash: "de contado", down: "Enganche", free: "sin intereses", round: (i, n) => `Ronda ${i} de ${n}`, ask: "¿Cuál cuesta menos al final?", askTrap: "¿De cuál se puede saber el total?",
    yes: "¡Así es!", no: "Esta vez no.", unknown: "¿?", next: "Siguiente", finish: "Ver resultado", again: "Jugar otra vez", share: "Compartir", copied: "Copiado", shareText: (a, n) => `Acerté ${a} de ${n} en «¿Cuál sale más barato?» de Al Final. ¿Usted cuántas?`, tool: "Probar con un anuncio real",
    score: (a, n) => `${a} de ${n}`, end: ["Los anuncios engañan a cualquiera. Para eso está la herramienta.", "Buen ojo. Con los que confunden, sume antes de firmar.", "Excelente. No lo convence un pago chiquito."], total: "Total", hint: "Toque una etiqueta. Después verá la suma completa de las dos." },
  en: { freq: { weekly: "a week", quincenal: "twice a month", monthly: "a month" }, units: { weekly: "weeks", quincenal: "payments", monthly: "months" },
    cash: "in cash", down: "Down payment", free: "interest-free", round: (i, n) => `Round ${i} of ${n}`, ask: "Which one costs less in the end?", askTrap: "Which total can you actually know?",
    yes: "That's right!", no: "Not this time.", unknown: "?", next: "Next", finish: "See result", again: "Play again", share: "Share", copied: "Copied", shareText: (a, n) => `I got ${a} out of ${n} in “Which one is cheaper?” from Al Final. How about you?`, tool: "Try it with a real ad",
    score: (a, n) => `${a} out of ${n}`, hint: "Tap a tag. Then you'll see the full total of both.", end: ["Ads can fool anyone. That's what the tool is for.", "Good eye. When in doubt, add it up before signing.", "Excellent. A tiny payment won't win you over."], total: "Total" },
};
let lang = "es";
let round = 0;
let score = 0;
let marks = [];
let openTool = () => {};
const pesos = (v) => "$" + Math.round(v).toLocaleString(lang === "es" ? "es-MX" : "en-US");

function adCard(deal, side, onPick) {
  const t = WORDS[lang];
  const big = el("span", { className: "ad-big", textContent: pesos(deal.cash || deal.payment) });
  const lines = [el("span", { textContent: deal.cash ? t.cash : t.freq[deal.frequency] })];
  if (deal.count) lines.push(el("span", { textContent: `${deal.count} ${t.units[deal.frequency]}${deal.free ? " " + t.free : ""}` }));
  if (deal.down) lines.push(el("span", { textContent: `${t.down} ${pesos(deal.down)}` }));
  const card = el("button", { type: "button", className: "ad-card side-" + side }, big, ...lines);
  card.onclick = () => onPick(side);
  return card;
}

export function drawGame(focus) {
  const t = WORDS[lang];
  const box = $("#game");
  box.textContent = "";
  if (round >= ROUNDS.length) return drawScore(focus);
  const r = ROUNDS[round];
  const steps = el("p", { className: "game-round" }, `${t.round(round + 1, ROUNDS.length)} · ${r[lang]}`);
  const ask = el("h3", { textContent: r.trap ? t.askTrap : t.ask, tabIndex: -1 });
  const cards = el("div", { className: "game-cards" });
  const hint = el("p", { className: "game-hint", textContent: t.hint });
  const result = el("div", { className: "game-result", role: "status" }, hint);
  const pick = (side) => {
    const right = answerOf(r);
    const good = side === right;
    marks[round] = good;
    if (good) score++;
    hint.remove();
    sound(good ? "right" : "wrong");
    const totals = { a: totalOf(r.a), b: totalOf(r.b) };
    const top = Math.max(totals.a || 0, totals.b || 0);
    for (const card of cards.children) {
      const s = card.classList.contains("side-a") ? "a" : "b";
      card.disabled = true;
      card.classList.toggle("best", s === right);
      card.classList.toggle("picked", s === side);
      const bar = el("i", { className: "ad-bar" });
      bar.style.setProperty("--w", totals[s] ? totals[s] / top : 0);
      card.append(el("span", { className: "ad-total" }, `${t.total}: `, el("b", { textContent: totals[s] ? pesos(totals[s]) : t.unknown }), bar));
    }
    const next = el("button", { type: "button", className: "btn", textContent: round + 1 < ROUNDS.length ? t.next : t.finish });
    next.onclick = () => { round++; drawGame(true); };
    result.append(el("p", {}, el("b", { textContent: good ? t.yes : t.no }), " " + r.why[lang]), next);
    next.focus({ preventScroll: true });
  };
  cards.append(adCard(r.a, "a", pick), adCard(r.b, "b", pick));
  box.append(steps, ask, cards, result);
  if (focus) ask.focus({ preventScroll: true });
}
function drawScore(focus) {
  const t = WORDS[lang];
  const level = score <= 2 ? 0 : score < ROUNDS.length ? 1 : 2;
  const title = el("h3", { className: "game-score", textContent: t.score(score, ROUNDS.length), tabIndex: -1 });
  // What each round hid, to learn from it.
  const review = el("ul", { className: "game-review" }, ...ROUNDS.map((r, i) => {
    const totals = [totalOf(r.a), totalOf(r.b)].map((x) => (x ? pesos(x) : t.unknown)).join(" / ");
    return el("li", { className: marks[i] ? "ok" : "ko" }, el("b", { textContent: `${r[lang]}: ${totals}` }), " " + r.why[lang]);
  }));
  const share = el("button", { type: "button", className: "btn line", textContent: t.share });
  share.onclick = async () => {
    const text = t.shareText(score, ROUNDS.length);
    try {
      if (navigator.share && window.top === window) await navigator.share({ text, url: location.origin + location.pathname + "#juego" });
      else { await navigator.clipboard.writeText(text); share.textContent = t.copied; }
    } catch { /* closed or not allowed */ }
  };
  const again = el("button", { type: "button", className: "btn line", textContent: t.again });
  again.onclick = () => { round = score = 0; marks = []; drawGame(true); };
  const go = el("a", { className: "btn", href: "app.html", textContent: t.tool });
  go.onclick = (e) => openTool(e, go);
  $("#game").append(title, el("p", { className: "game-end", textContent: t.end[level] }), review, el("div", { className: "game-actions" }, go, share, again));
  if (focus) title.focus({ preventScroll: true });
}

// ---- Simulator ----
const SAY = {
  es: { weeks: (n) => `${n} semanas`, pays: "Al final paga", extra: (e, r) => `${e} más que de contado. Tasa anual estimada: ${r}.`, same: "Lo mismo que de contado.", short: "Esos pagos no alcanzan a cubrir el precio. Suba el pago o el plazo.", huge: "más de 1,000%", more: (add, n, s) => `Con ${add} más por semana terminaría ${n} semanas antes y ahorraría ${s}.` },
  en: { weeks: (n) => `${n} weeks`, pays: "In the end you pay", extra: (e, r) => `${e} more than in cash. Estimated yearly rate: ${r}.`, same: "The same as in cash.", short: "Those payments don't cover the price. Raise the payment or the term.", huge: "over 1,000%", more: (add, n, s) => `With ${add} more a week you would finish ${n} weeks sooner and save ${s}.` },
};
let onDeal = () => {};
export function onDealChange(fn) { onDeal = fn; updateDeal(); }
export function updateDeal() {
  const t = SAY[lang];
  const deal = { cash: Number($("#s-cash").value), payment: Number($("#s-payment").value), count: Number($("#s-count").value), frequency: "weekly" };
  const r = analyze(deal);
  const show = { cash: pesos(deal.cash), payment: pesos(deal.payment), count: t.weeks(deal.count) };
  for (const [k, v] of Object.entries(show)) {
    $("#o-" + k).textContent = v;
    $("#s-" + k).setAttribute("aria-valuetext", v);
  }
  $("#deal-label").textContent = t.pays;
  $("#deal-total").textContent = pesos(r.total);
  const rate = r.effective > 10 ? t.huge : (r.effective || 0).toLocaleString(lang === "es" ? "es-MX" : "en-US", { style: "percent", maximumFractionDigits: 0 });
  $("#deal-text").textContent = r.extra < -0.5 ? t.short : r.extra < 1 ? t.same : t.extra(pesos(r.extra), rate);
  // A useful alternative: about a quarter more each week.
  const add = Math.max(10, Math.round(deal.payment / 40) * 10);
  const better = r.extra > 1 ? withExtra(deal, add) : null;
  $("#deal-more").textContent = better && better.fewer > 0 ? t.more(pesos(add), better.fewer, pesos(better.saved)) : "";
  for (const b of document.querySelectorAll("#presets button")) b.setAttribute("aria-pressed", b.dataset.deal === `${deal.cash},${deal.payment},${deal.count}`);
  $("#deal-open").href = "app.html#" + offerToHash(deal);
  onDeal(deal.count, r.extra < 0 ? deal.count : r.paymentsForItem);
}

export function startPlay(language, open) {
  lang = language;
  openTool = open;
  drawGame();
  updateDeal();
}
$("#presets")?.addEventListener("click", (e) => {
  if (!e.target.dataset.deal) return;
  e.target.dataset.deal.split(",").forEach((v, i) => { $("#s-" + ["cash", "payment", "count"][i]).value = v; });
  sound("coin");
  updateDeal();
});
for (const k of ["cash", "payment", "count"]) $("#s-" + k)?.addEventListener("input", updateDeal);
