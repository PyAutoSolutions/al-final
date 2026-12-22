// Draws the banknote-style rosette behind the title. The number of petals and
// the depth of the waves come from the offer, so each offer has its own.
export function drawEngraving(canvas, { count = 104, times = 2.3 } = {}) {
  const box = canvas.getBoundingClientRect();
  if (!box.width) return;
  const ratio = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = box.width * ratio;
  canvas.height = box.height * ratio;
  const ctx = canvas.getContext("2d");
  ctx.scale(ratio, ratio);
  const small = box.width < 760;
  const cx = small ? box.width * 0.94 : box.width * 0.82;
  const cy = small ? 190 : box.height * 0.45;
  const size = small ? 270 : Math.min(430, box.width * 0.36);
  const petals = 7 + (count % 9);
  const depth = 0.07 + Math.min(0.06, Math.max(0, times - 1) * 0.03);

  // Each ring is a family of waves, shifted a little from one to the next.
  const ring = (inner, outer, waves, lines, color, alpha) => {
    ctx.strokeStyle = color;
    ctx.globalAlpha = alpha;
    ctx.lineWidth = 0.75;
    for (let j = 0; j < lines; j++) {
      const f = j / (lines - 1);
      ctx.beginPath();
      for (let a = 0; a <= 720; a++) {
        const angle = (a / 720) * Math.PI * 2;
        const wave = Math.sin(waves * angle + f * Math.PI * 2) * depth + Math.sin(waves * 2 * angle - f * Math.PI * 2) * depth * 0.35;
        const r = size * (inner + (outer - inner) * f + wave);
        const x = cx + r * Math.cos(angle);
        const y = cy + r * Math.sin(angle);
        if (a) ctx.lineTo(x, y);
        else ctx.moveTo(x, y);
      }
      ctx.stroke();
    }
  };
  const dim = small ? 0.4 : 1;
  ring(0.62, 0.95, petals * 2, 22, "#b98acb", 0.5 * dim);
  ring(0.3, 0.6, petals, 20, "#e8a58a", 0.55 * dim);
  ring(0.06, 0.26, petals, 14, "#d9bfe4", 0.6 * dim);
}
