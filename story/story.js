// The scrolling story. GSAP moves only transform and opacity, tied to the
// scroll; gsap.matchMedia undoes everything when the screen turns or changes.
import { analyze } from "../src/finance.js";
import { onDealChange, startPlay } from "./play.js";
import { play as beep, setSound, soundOn } from "./sound.js";

const $ = (s, root = document) => root.querySelector(s);
const $$ = (s, root = document) => [...root.querySelectorAll(s)];
const root = document.documentElement;

// ---- The sample ad, computed with the same code as the tool ----
const AD = { cash: 8999, payment: 199, count: 104, frequency: "weekly" };
const R = analyze(AD);
let lang = "es";
try { lang = JSON.parse(localStorage.getItem("alfinal:lang")) || ((navigator.language || "es").startsWith("es") ? "es" : "en"); } catch { /* keep Spanish */ }
if (lang !== "en") lang = "es";
const locale = () => (lang === "es" ? "es-MX" : "en-US");
const pesos = (v) => "$" + Math.round(v).toLocaleString(locale());
const FIGURES = {
  extra: [R.extra, pesos], cash: [R.cash, pesos], total: [R.total, pesos], item: [R.paymentsForItem, Math.round], credit: [R.paymentsForCredit, Math.round],
  rate: [R.effective * 100, (v) => v.toLocaleString(locale(), { maximumFractionDigits: 1 }) + "%"],
};

const SOUND = { es: ["Quitar sonido", "Poner sonido"], en: ["Turn sound off", "Turn sound on"] };

// The coin's place on the shelf, and the week it stands for.
const STOPS = [[0.13, 1], [0.455, 46], [0.685, 78], [0.905, 104]];

// ---- Less motion: from the device's setting or from the page's own button ----
const quiet = matchMedia("(prefers-reduced-motion: reduce)");
let calm = false;
try { calm = localStorage.getItem("alfinal:motion") === "off"; } catch { /* moving */ }
const still = { get matches() { return calm || quiet.matches; } };
const MOTION = { es: ["Quitar movimiento", "Activar movimiento"], en: ["Turn motion off", "Turn motion on"] };

// ---- Language ----
for (const el of $$("[data-en]")) el.dataset.es = el.textContent;
for (const el of $$("[data-en-alt]")) el.dataset.esAlt = el.alt;
for (const el of $$("[data-en-src]")) el.dataset.esSrc = el.getAttribute("src");
for (const el of $$("[data-en-label]")) el.dataset.esLabel = el.ariaLabel;

function setTexts() {
  root.lang = lang;
  for (const el of $$("[data-en]")) el.textContent = el.dataset[lang];
  for (const el of $$("[data-en-alt]")) el.alt = lang === "en" ? el.dataset.enAlt : el.dataset.esAlt;
  for (const el of $$("[data-en-src]")) el.src = lang === "en" ? el.dataset.enSrc : el.dataset.esSrc;
  for (const el of $$("[data-en-label]")) el.ariaLabel = lang === "en" ? el.dataset.enLabel : el.dataset.esLabel;
  $("#motion").textContent = MOTION[lang][calm ? 1 : 0];
  $("#motion").hidden = quiet.matches;
  $("#sound").textContent = SOUND[lang][soundOn() ? 0 : 1];
  $("#lang").textContent = lang === "es" ? "English" : "Español";
  $("#lang").lang = lang === "es" ? "en" : "es";
  $("[data-v=total]").textContent = pesos(R.total);
  for (const el of $$("[data-count]")) el.textContent = FIGURES[el.dataset.count][1](FIGURES[el.dataset.count][0]);
  // Titles become words that can appear one by one; screen readers get the whole.
  for (const h of $$(".words")) {
    const text = h.textContent;
    h.textContent = "";
    const spoken = document.createElement("span");
    spoken.textContent = text;
    spoken.style.cssText = "position:absolute;clip-path:inset(50%);width:1px;height:1px;overflow:hidden";
    const shown = document.createElement("span");
    shown.ariaHidden = "true";
    text.split(" ").forEach((w, i) => {
      if (i) shown.append(" ");
      const word = document.createElement("span");
      word.className = "word";
      word.textContent = w;
      shown.append(word);
    });
    h.append(spoken, shown);
  }
  // The tape is repeated so it never runs out.
  const tape = $(".tape-in");
  const phrases = tape.textContent.split("|");
  tape.textContent = "";
  for (let i = 0; i < 6; i++) for (const p of phrases) {
    const s = document.createElement("span");
    s.textContent = p;
    tape.append(s);
  }
}

// One square per payment: plum covers the item, vermilion is the credit.
for (let i = 0; i < AD.count; i++) {
  const cell = document.createElement("i");
  cell.style.setProperty("--c", i < R.paymentsForItem ? "#a56fc0" : "#e0612f");
  $("#cells").append(cell);
}

// The shelf is marked week by week, like a ruler.
function placeOf(week) {
  for (let i = 1; i < STOPS.length; i++) {
    const [p0, w0] = STOPS[i - 1];
    const [p1, w1] = STOPS[i];
    if (week <= w1) return p0 + ((week - w0) / (w1 - w0)) * (p1 - p0);
  }
  return STOPS.at(-1)[0];
}
for (let w = 1; w <= AD.count; w++) {
  const tick = document.createElement("i");
  tick.style.left = placeOf(w) * 100 + "%";
  if (w % 13 === 0) tick.className = "tall";
  if (w > R.paymentsForItem) tick.classList.add("credit");
  $("#ticks").append(tick);
}

// Bars drawn to scale: the credit bar is the full width.
$("[data-w=cash]").style.width = (R.cash / R.total) * 100 + "%";
const [itemBar, costBar] = $$("[data-w=total] .b");
itemBar.style.flex = R.cash;
costBar.style.flex = R.extra;

// ---- Animations ----
const { gsap, ScrollTrigger } = window;
let mm = null;

function animate() {
  if (mm) mm.revert();
  root.classList.toggle("still", !gsap || !ScrollTrigger || still.matches);
  if (root.classList.contains("still")) return;
  gsap.registerPlugin(ScrollTrigger);
  mm = gsap.matchMedia();
  mm.add("(prefers-reduced-motion: reduce)", () => {
    root.classList.add("still");
    return () => root.classList.remove("still");
  });
  mm.add({ portrait: "(orientation: portrait) and (prefers-reduced-motion: no-preference)", landscape: "(orientation: landscape) and (prefers-reduced-motion: no-preference)" }, () => {
    cover();
    dust();
    steps();
    road();
    tape();
    grow();
    numbers();
    words();
    ending();
    sceneTurns();
    chapters();
    return () => gsap.set(".track, .roller, .roller img", { clearProps: "transform" });
  });
}

function cover() {
  const st = { trigger: ".cover", start: "top top", end: "bottom top", scrub: 0.6 };
  // The afternoon goes by: the same table, lit by a lower sun.
  const dusk = $(".dusk img");
  if (!dusk.src) {
    $(".dusk source").srcset = $(".dusk source").dataset.srcset;
    dusk.src = dusk.dataset.src;
  }
  gsap.fromTo(".dusk", { opacity: 0 }, { opacity: 1, ease: "none", scrollTrigger: { trigger: ".cover", start: "8% top", end: "75% top", scrub: 0.6 } });
  for (const el of $$(".cover [data-depth]")) gsap.to(el, { y: () => el.dataset.depth * innerHeight, ease: "none", scrollTrigger: { ...st } });
  gsap.to(".cover-text", { y: () => innerHeight * 0.3, opacity: 0, ease: "none", scrollTrigger: { ...st, end: "75% top" } });
  gsap.to(".tag", { yPercent: -28, ease: "none", scrollTrigger: { ...st } });
  // The tag hangs from its string.
  gsap.fromTo(".tag", { rotation: 7 }, { rotation: -5, duration: 2.6, ease: "sine.inOut", repeat: -1, yoyo: true });
  $$(".cover .fly").forEach((el, i) => gsap.to(el, { rotation: i % 2 ? -16 : 14, x: i % 2 ? -10 : 12, duration: 3.4 + i, ease: "sine.inOut", repeat: -1, yoyo: true }));
}

const pinned = (trigger, length, extra) => ({ trigger, start: "top top", end: () => "+=" + length(), pin: true, scrub: 0.6, anticipatePin: 1, invalidateOnRefresh: true, ...extra });

// Specks of dust in the window light.
function dust() {
  const box = $(".dust");
  box.textContent = "";
  for (let i = 0; i < 22; i++) {
    const speck = document.createElement("i");
    speck.style.cssText = `left:${gsap.utils.random(0, 100)}%;top:${gsap.utils.random(25, 92)}%;scale:${gsap.utils.random(0.5, 1.5)}`;
    box.append(speck);
    gsap.fromTo(speck, { opacity: 0 }, { opacity: gsap.utils.random(0.35, 0.9), duration: gsap.utils.random(2, 5), repeat: -1, yoyo: true, ease: "sine.inOut", delay: -i });
    gsap.to(speck, { x: gsap.utils.random(-50, 50), y: gsap.utils.random(-80, -20), duration: gsap.utils.random(9, 18), repeat: -1, yoyo: true, ease: "sine.inOut" });
  }
}

function steps() {
  const items = $$(".steps li");
  const tl = gsap.timeline({ defaults: { ease: "power1.inOut" }, scrollTrigger: pinned("#anuncio .stage", () => innerHeight * 2.6) });
  gsap.set(items.slice(1), { opacity: 0, y: 34 });
  gsap.set(".sign mark", { "--on": 0 });
  tl.to("[data-k='1']", { "--on": 1, duration: 0.5 }, 0.1);
  items.forEach((li, i) => {
    if (!i) return;
    tl.to(items[i - 1], { opacity: 0, y: -34, duration: 0.35 }, i).to(li, { opacity: 1, y: 0, duration: 0.45 }, i + 0.25);
    if (i < 3) tl.to(`[data-k='${i + 1}']`, { "--on": 1, duration: 0.5 }, i + 0.25);
  });
  const cells = $$("#cells i");
  const state = { n: 1 };
  const fill = () => cells.forEach((c, i) => c.classList.toggle("on", i < Math.round(state.n)));
  fill();
  tl.to(state, { n: AD.count, duration: 1.1, ease: "none", onUpdate: fill }, 1.1);
  tl.to(".sign", { rotation: 0.8, duration: 4, ease: "none" }, 0).to({}, { duration: 0.8 });
}

function weekAt(place) {
  for (let i = 1; i < STOPS.length; i++) {
    const [p0, w0] = STOPS[i - 1];
    const [p1, w1] = STOPS[i];
    if (place <= p1) return Math.max(1, Math.round(w0 + ((place - p0) / (p1 - p0)) * (w1 - w0)));
  }
  return 104;
}
function road() {
  const track = $(".track");
  const roller = $(".roller");
  const coin = $(".roller img");
  const captions = $$(".stop");
  const ticks = $$("#ticks i");
  let shown = 0;
  const travel = () => track.offsetWidth - innerWidth;
  const state = { p: 0 };
  const draw = () => {
    const place = 0.13 + state.p * 0.8;
    const x = place * track.offsetWidth;
    // The shelf slides so the coin and its caption stay near the middle.
    gsap.set(track, { x: -gsap.utils.clamp(0, travel(), x - innerWidth * 0.45) });
    gsap.set(roller, { x });
    // A real coin turns once every circumference it travels.
    gsap.set(coin, { rotation: ((state.p * 0.8 * track.offsetWidth) / (Math.PI * roller.offsetWidth)) * 360 });
    const week = weekAt(place);
    $("#week").textContent = week;
    $("#paid").classList.toggle("credit", week > R.paymentsForItem);
    $("#paid").textContent = pesos(week * AD.payment);
    if (week !== shown) ticks.forEach((x, i) => x.classList.toggle("on", i < week));
    shown = week;
    captions.forEach((c, i) => c.classList.toggle("here", week >= STOPS[i][1]));
  };
  gsap.to(state, { p: 1, ease: "none", onUpdate: draw, scrollTrigger: pinned("#camino .stage", travel, { onRefresh: draw }) });
  draw();
}

function tape() {
  const el = $(".tape-in");
  const loop = gsap.to(el, { xPercent: -50, duration: 38, ease: "none", repeat: -1 });
  ScrollTrigger.create({
    trigger: ".tape", start: "top bottom", end: "bottom top",
    onUpdate: (self) => {
      const speed = gsap.utils.clamp(-7, 7, self.getVelocity() / 260);
      gsap.to(loop, { timeScale: 1 + Math.abs(speed), duration: 0.2, overwrite: true });
      gsap.to(loop, { timeScale: 1, duration: 1.2, delay: 0.25 });
    },
    onToggle: (self) => (self.isActive ? loop.play() : loop.pause()),
  });
}

function grow() {
  const tl = gsap.timeline({ defaults: { ease: "none" }, scrollTrigger: pinned("#comparacion .stage", () => innerHeight * 1.7) });
  tl.fromTo("#comparacion figure", { scale: 0.52, y: () => innerHeight * 0.1 }, { scale: 1, y: 0, duration: 1, ease: "power1.inOut" }, 0)
    .fromTo("#comparacion figure img", { scale: 1.25 }, { scale: 1, duration: 1.3 }, 0)
    .to("#comparacion .before", { opacity: 0, y: -40, duration: 0.3 }, 0.35)
    .fromTo("#comparacion .over", { opacity: 0 }, { opacity: 1, duration: 0.3 }, 0.9)
    .fromTo("#comparacion .over > *", { y: 40 }, { y: 0, duration: 0.3, stagger: 0.15 }, 0.9)
    .to({}, { duration: 0.35 });
}

function numbers() {
  for (const el of $$("[data-count]")) {
    const [end, format] = FIGURES[el.dataset.count];
    const state = { v: 0 };
    gsap.to(state, { v: end, ease: "none", onUpdate: () => { el.textContent = format(state.v); }, scrollTrigger: { trigger: el, start: "top 95%", end: "top 55%", scrub: 0.6 } });
  }
  for (const el of ["[data-w=cash]", "[data-w=total]"]) gsap.from(el, { scaleX: 0, ease: "none", scrollTrigger: { trigger: el, start: "top 95%", end: "top 55%", scrub: 0.6 } });
  $$(".drift").forEach((el, i) => {
    gsap.to(el, { y: (i + 1) * -90, ease: "none", scrollTrigger: { trigger: ".numbers", start: "top bottom", end: "bottom top", scrub: 1 } });
    gsap.to(el, { rotation: i % 2 ? 22 : -18, duration: 4 + i, ease: "sine.inOut", repeat: -1, yoyo: true });
  });
}

function words() {
  for (const h of $$(".words")) {
    gsap.from($$(".word", h), {
      opacity: 0, y: 42, rotation: 3, stagger: 0.12, ease: "power2.out",
      scrollTrigger: { trigger: h.closest(".stage, .end") || h, start: h.closest(".stage, .end") ? "top 72%" : "top 92%", end: h.closest(".stage, .end") ? "top 12%" : "top 55%", scrub: 0.6 },
    });
  }
  $$(".does li, .ask3 li").forEach((li) => gsap.from(li, { opacity: 0, y: 24, ease: "none", scrollTrigger: { trigger: li, start: "top 96%", end: "top 76%", scrub: 0.6 } }));
  gsap.from(".screen", { y: 90, rotation: 3, ease: "none", scrollTrigger: { trigger: ".screen", start: "top bottom", end: "top 35%", scrub: 0.6 } });
}

// The 3D scenes turn a little as they cross the screen.
function sceneTurns() {
  for (const [name, box] of [["tower", ".deal-box"], ["desk", ".desk-box"]]) {
    ScrollTrigger.create({ trigger: box, start: "top bottom", end: "bottom top", onUpdate: (self) => { progress[name] = self.progress; scenes[name]?.setScroll(self.progress); } });
  }
}

function ending() {
  // The pencil line under the last words.
  gsap.fromTo(".end .stroke", { scaleX: 0 }, { scaleX: 1, ease: "none", scrollTrigger: { trigger: ".end", start: "top 25%", end: "top top", scrub: 0.6 } });
  gsap.fromTo(".end .back", { scale: 1.22 }, { scale: 1, ease: "none", scrollTrigger: { trigger: ".end", start: "top bottom", end: "bottom bottom", scrub: 0.6 } });
}

// Where the person is: a bar at the top and, on wide screens, chapter links.
function chapters() {
  gsap.fromTo("#progress", { scaleX: 0 }, { scaleX: 1, ease: "none", scrollTrigger: { start: 0, end: "max", scrub: 0.3 } });
  for (const a of $$(".chapters a")) {
    ScrollTrigger.create({ trigger: a.hash, start: "top 55%", endTrigger: nextChapter(a), end: "top 55%", onToggle: (self) => (self.isActive ? a.setAttribute("aria-current", "true") : a.removeAttribute("aria-current")) });
  }
}
const nextChapter = (a) => a.nextElementSibling?.hash || "#cierre";

// ---- The table to touch: loaded only when it is near ----
const REPLIES = {
  tag: { es: ["Etiqueta", "El pago va en grande. Si el total no aparece, pídalo."], en: ["Price tag", "The payment is in large type. If the total isn't there, ask for it."] },
  coin: { es: ["Moneda", `Cada moneda es un pago: ${R.paymentsForItem} cubren la pantalla y ${R.paymentsForCredit} son el costo del crédito.`], en: ["Coin", `Each coin is one payment: ${R.paymentsForItem} cover the screen and ${R.paymentsForCredit} are the cost of the credit.`] },
  jar: { es: ["Jarrito", "Tómese un café antes de firmar. Revisar los números toma menos que eso."], en: ["Mug", "Have a coffee before you sign. Checking the numbers takes less than that."] },
  calc: { es: ["Calculadora", "104 × $199 = $20,696. La suma que falta en el anuncio."], en: ["Calculator", "104 × $199 = $20,696. The sum missing from the ad."] },
  receipt: { es: ["Recibo", "Pida por escrito el CAT y el total a pagar."], en: ["Receipt", "Ask for the APR and the total to pay in writing."] },
  notebook: { es: ["Libreta", `Si guarda $199 cada semana, en ${R.paymentsToSave} semanas la compra de contado.`], en: ["Notebook", `Save $199 every week and you can pay cash after ${R.paymentsToSave} weeks.`] },
};
let desk = null;
let near = null; // the object seen up close
function reply(name) {
  near = name;
  $("#reply").textContent = name ? REPLIES[name][lang][1] : $("#reply").dataset[lang];
  for (const b of $$("#chips button")) b.setAttribute("aria-pressed", b.dataset.name === name);
}
function buildChips() {
  const box = $("#chips");
  box.textContent = "";
  for (const name of Object.keys(REPLIES)) {
    const b = document.createElement("button");
    b.type = "button";
    b.dataset.name = name;
    b.textContent = REPLIES[name][lang][0];
    b.onclick = () => {
      if (desk) reply(desk.choose(name));
      else { reply(near === name ? null : name); beep(name); }
    };
    box.append(b);
  }
  reply(near);
}
$("#sound").onclick = () => {
  setSound(!soundOn());
  $("#sound").textContent = SOUND[lang][soundOn() ? 0 : 1];
  beep("coin");
};

$("#motion").onclick = () => {
  calm = !calm;
  try { localStorage.setItem("alfinal:motion", calm ? "off" : "on"); } catch { /* not remembered */ }
  if (mm) mm.revert();
  setTexts();
  animate();
  window.ScrollTrigger?.refresh();
};
// The price tag swings when touched.
$("#tag").onclick = () => {
  beep("tag");
  if (gsap && !still.matches) gsap.fromTo("#tag", { skewX: 0 }, { keyframes: { skewX: [0, 9, -7, 4, -2, 0] }, duration: 1.6, ease: "sine.inOut" });
};
addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  if ($("#app-close")) $("#app-close").click();
  else if (near) reply(desk ? desk.choose(near) : null);
});

$("#copy3").onclick = async (e) => {
  const button = e.currentTarget;
  try {
    await navigator.clipboard.writeText($$(".ask3 li").map((li, i) => `${i + 1}. ${li.textContent}`).join("\n"));
    button.textContent = lang === "es" ? "Copiadas" : "Copied";
  } catch {
    button.textContent = lang === "es" ? "No se pudo copiar" : "Couldn't copy";
  }
  setTimeout(() => { button.textContent = button.dataset[lang]; }, 1800);
};
// Buttons turn the scenes for those who don't drag.
const scenes = {};
const progress = {}; // how far each scene has crossed the screen
for (const b of $$("[data-turn]")) b.onclick = () => scenes[b.dataset.scene]?.turnBy(Number(b.dataset.turn));

// 3D scenes load only when the person is about to reach them.
// With data saver on, the pictures stay until the person asks for 3D.
const saving = navigator.connection?.saveData;
function whenNear(section, load) {
  if (saving) {
    const box = $(section + " .desk-photo").parentElement;
    const ask = Object.assign(document.createElement("button"), { type: "button", className: "btn load3d", textContent: lang === "es" ? "Cargar la escena 3D" : "Load the 3D scene" });
    ask.onclick = () => { ask.remove(); load().then(() => $(section).classList.add("on3d")).catch(() => {}); };
    box.append(ask);
    return;
  }
  new IntersectionObserver((entries, observer) => {
    if (!entries[0].isIntersecting) return;
    observer.disconnect();
    load().then(() => $(section).classList.add("on3d"))
      .catch((error) => console.info("This scene stays as a picture:", error.message));
  }, { rootMargin: "120% 0px" }).observe($(section));
}
whenNear("#trato", async () => {
  const { start } = await import("./tower.js");
  const tower = await start($("#tower"), { still });
  scenes.tower = tower;
  if (progress.tower) tower.setScroll(progress.tower);
  onDealChange(tower.set);
});
whenNear("#mesa", async () => {
  const { start } = await import("./desk.js");
  desk = await start($("#desk"), { onTouch: reply, still });
  scenes.desk = desk;
  if (progress.desk) desk.setScroll(progress.desk);
  if (near) desk.choose(near);
});

// ---- Opening the tool ----
// Inside a preview, moving to another page may be blocked: open it on top.
function openTool(e, link) {
  if (window.top === window) return;
  e.preventDefault();
  const frame = Object.assign(document.createElement("iframe"), { id: "app-frame", src: link.getAttribute("href"), title: "Al Final" });
  const close = Object.assign(document.createElement("button"), { id: "app-close", type: "button", className: "btn", textContent: lang === "es" ? "Volver a la historia" : "Back to the story" });
  close.onclick = () => { frame.remove(); close.remove(); root.style.overflow = ""; link.focus(); };
  root.style.overflow = "hidden";
  document.body.append(frame, close);
  close.focus();
}
for (const a of $$("[data-app]")) a.addEventListener("click", (e) => openTool(e, a));

$("#lang").addEventListener("click", () => {
  lang = lang === "es" ? "en" : "es";
  try { localStorage.setItem("alfinal:lang", JSON.stringify(lang)); } catch { /* not remembered */ }
  const y = scrollY;
  if (mm) mm.revert();
  setTexts();
  buildChips();
  startPlay(lang, openTool);
  animate();
  scrollTo(0, y);
});

setTexts();
buildChips();
startPlay(lang, openTool);
animate();
document.fonts?.ready.then(() => window.ScrollTrigger?.refresh());
addEventListener("load", () => window.ScrollTrigger?.refresh());
addEventListener("pageshow", (e) => { if (e.persisted) animate(); });
addEventListener("pagehide", () => mm?.revert());
if ("serviceWorker" in navigator && window.top === window) {
  // On the first visit the pictures load before the offline copy is ready, so
  // they are asked for again (from the browser's cache) to be saved with it.
  if (!navigator.serviceWorker.controller) navigator.serviceWorker.addEventListener("controllerchange", () => {
    for (const { name } of performance.getEntriesByType("resource"))
      if (/\/(story|vendor)\//.test(name)) fetch(name, { cache: "force-cache" }).catch(() => {});
  }, { once: true });
  navigator.serviceWorker.register("sw.js").catch(() => { /* online only */ });
}
quiet.addEventListener("change", () => { setTexts(); animate(); });
