// Short sounds made on the spot. Nothing plays until the person touches something.
let audio = null;
let on = true;
try { on = localStorage.getItem("alfinal:sound") !== "off"; } catch { /* on */ }
export const soundOn = () => on;
export function setSound(value) {
  on = value;
  try { localStorage.setItem("alfinal:sound", value ? "on" : "off"); } catch { /* not remembered */ }
}
const TONES = {
  coin: [2350, 0.7, "sine", [1, 1.51, 2.33]], jar: [760, 0.6, "sine", [1, 1.51, 2.33]], calc: [1200, 0.1, "triangle", [1]],
  tag: [260, 0.1, "triangle", [1]], receipt: [340, 0.1, "triangle", [1]], notebook: [190, 0.13, "triangle", [1]],
  key: [1500, 0.05, "square", [1]], clink: [2900, 0.18, "sine", [1, 1.4]],
  right: [660, 0.35, "sine", [1, 1.5]], wrong: [196, 0.3, "triangle", [1, 1.06]],
};
let touched = false;
for (const e of ["pointerdown", "keydown"]) addEventListener(e, () => { touched = true; }, { capture: true, passive: true });
export function play(name) {
  if (!on || !touched || !TONES[name]) return;
  try {
    audio ??= new (window.AudioContext || window.webkitAudioContext)();
    const [base, length, type, parts] = TONES[name];
    parts.forEach((k, i) => {
      const osc = audio.createOscillator();
      const vol = audio.createGain();
      osc.type = type;
      osc.frequency.value = base * k;
      vol.gain.setValueAtTime([0.09, 0.05, 0.03][i], audio.currentTime);
      vol.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + length);
      osc.connect(vol).connect(audio.destination);
      osc.start();
      osc.stop(audio.currentTime + length);
    });
  } catch { /* silent is fine */ }
}
