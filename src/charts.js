// Two charts drawn as SVG at the real width of their container.
const H = 290;
const M = { top: 12, right: 6, bottom: 28, left: 62 };

function niceTicks(max) {
  const rough = max / 4;
  const power = Math.pow(10, Math.floor(Math.log10(rough)));
  const step = [1, 2, 2.5, 5, 10].map((x) => x * power).find((x) => x >= rough);
  const ticks = [];
  for (let v = 0; v <= max * 1.0001; v += step) ticks.push(v);
  return ticks;
}

// `offset` lets the balance chart start at payment 0.
function frame(svg, max, count, money, offset = 0) {
  const w = svg.clientWidth;
  const x = (k) => M.left + ((k - 1) / Math.max(1, count - 1)) * (w - M.left - M.right);
  const y = (v) => H - M.bottom - (v / max) * (H - M.top - M.bottom);
  const grid = niceTicks(max).map((v) =>
    `<line class="grid" x1="${M.left}" x2="${w - M.right}" y1="${y(v)}" y2="${y(v)}"/><text x="${M.left - 8}" y="${y(v) + 5}" text-anchor="end">${money(v)}</text>`).join("");
  const marks = [...new Set([1, Math.round(count / 2), count])];
  const labels = marks.map((k, i) =>
    `<text x="${x(k)}" y="${H - 6}" text-anchor="${i === 0 ? "start" : i === marks.length - 1 ? "end" : "middle"}">${k - offset}</text>`).join("");
  return { w, x, y, base: grid + labels };
}

// Moves the cursor with the mouse or a finger and reports the payment number.
function track(svg, count, onPick) {
  svg.onpointermove = svg.onpointerdown = (e) => {
    const box = svg.getBoundingClientRect();
    const f = (e.clientX - box.left - M.left) / (box.width - M.left - M.right);
    onPick(Math.min(count, Math.max(1, Math.round(f * (count - 1)) + 1)));
  };
}

// Stacked areas: how much of each payment is debt and how much is cost.
export function paymentChart(svg, rows, money, onPick) {
  const max = Math.max(...rows.map((r) => r.payment));
  const { x, y, base } = frame(svg, max, rows.length, money);
  const line = (value) => rows.map((r) => `${x(r.k).toFixed(1)},${y(value(r)).toFixed(1)}`);
  const area = (top, bottom) => `M${line(top).join("L")}L${line(bottom).reverse().join("L")}Z`;
  svg.innerHTML =
    base +
    `<path d="${area((r) => r.principal, () => 0)}" fill="var(--item)"/>` +
    `<path d="${area((r) => r.payment, (r) => r.principal)}" fill="var(--cost)"/>` +
    `<path d="M${line((r) => r.principal).join("L")}" fill="none" stroke="var(--bg)" stroke-width="2"/>` +
    `<line class="cursor" y1="${M.top}" y2="${H - M.bottom}" stroke-width="2"/>`;
  track(svg, rows.length, onPick);
  return (k) => {
    const cursor = svg.querySelector(".cursor");
    cursor.setAttribute("x1", x(k));
    cursor.setAttribute("x2", x(k));
  };
}

// Balance over time with the ad's payments and paying more.
export function balanceChart(svg, start, rows, faster, money) {
  const count = rows.length + 1;
  const { x, y, base } = frame(svg, start, count, money, 1);
  const path = (list) => "M" + [start, ...list.map((r) => r.balance)].map((v, i) => `${x(i + 1).toFixed(1)},${y(v).toFixed(1)}`).join("L");
  svg.innerHTML =
    base +
    `<path d="${path(rows)}" fill="none" stroke="var(--cost)" stroke-width="2.5"/>` +
    (faster ? `<path d="${path(faster)}" fill="none" stroke="var(--ink)" stroke-width="2.5" stroke-dasharray="7 5"/>` : "");
}
