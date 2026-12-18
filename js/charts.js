// Graphiques SVG sans bibliothèque externe. Un appui sur le graphique affiche la valeur.
import { esc } from './ui.js';

const W = 340;
const H = 190;
const M = { l: 40, r: 12, t: 12, b: 24 };
const axis = new Intl.NumberFormat('fr-FR', { notation: 'compact', maximumFractionDigits: 1 });

function scale(min, max, zero, whole) {
  let lo = zero ? 0 : min;
  let hi = max;
  if (hi === lo) { hi += Math.max(1, hi * 0.1); if (!zero) lo = Math.max(0, lo - Math.max(1, lo * 0.1)); }
  const raw = (hi - lo) / 3;
  const pow = 10 ** Math.floor(Math.log10(raw));
  let step = [1, 2, 2.5, 5, 10].map((k) => k * pow).find((s) => s >= raw);
  if (whole) step = Math.max(1, Math.ceil(step));
  lo = Math.floor(lo / step) * step;
  hi = Math.ceil(hi / step - 1e-9) * step;
  const ticks = [];
  for (let v = lo; v <= hi + step / 1e6; v += step) ticks.push(+v.toFixed(6));
  return { ticks, y: (v) => H - M.b - ((v - lo) / (hi - lo)) * (H - M.t - M.b) };
}
const grid = (s) => s.ticks.map((t) => `<line x1="${M.l}" x2="${W - M.r}" y1="${s.y(t)}" y2="${s.y(t)}"/><text x="${M.l - 7}" y="${s.y(t) + 4}" text-anchor="end">${axis.format(t)}</text>`).join('');

// points : [{ label, value, text }] — text est la phrase affichée à l'appui.
const frame = (svg, points, title) => `<figure class="chart" data-points="${esc(JSON.stringify(points.map((p) => p.text)))}">
<figcaption aria-live="polite">${esc(points.at(-1).text)}</figcaption>
<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(title)}">${svg}</svg></figure>`;

const hits = (xs) => xs.map((x, i) => {
  const a = i ? (xs[i - 1] + x) / 2 : M.l;
  const b = i < xs.length - 1 ? (x + xs[i + 1]) / 2 : W;
  return `<rect class="hit" data-i="${i}" x="${a}" y="0" width="${Math.max(0, b - a)}" height="${H}"/>`;
}).join('');

export function lineChart(points, title) {
  const vals = points.map((p) => p.value);
  const s = scale(Math.min(...vals), Math.max(...vals), false);
  const t0 = points[0].date;
  const span = points.at(-1).date - t0;
  const x = (d) => (span ? M.l + 8 + ((d - t0) / span) * (W - M.l - M.r - 16) : (M.l + W - M.r) / 2);
  const xs = points.map((p) => x(p.date));
  const path = points.map((p, i) => `${i ? 'L' : 'M'}${xs[i].toFixed(1)} ${s.y(p.value).toFixed(1)}`).join('');
  const r = points.length > 25 ? 2.5 : 4;
  const dots = points.map((p, i) => `<circle class="dot${i === points.length - 1 ? ' on' : ''}" data-i="${i}" cx="${xs[i]}" cy="${s.y(p.value)}" r="${r}"/>`).join('');
  const ends = span
    ? `<text x="${xs[0]}" y="${H - 6}" text-anchor="start">${esc(points[0].label)}</text><text x="${xs.at(-1)}" y="${H - 6}" text-anchor="end">${esc(points.at(-1).label)}</text>`
    : `<text x="${xs[0]}" y="${H - 6}" text-anchor="middle">${esc(points[0].label)}</text>`;
  return frame(`<g class="grid">${grid(s)}${ends}</g><path class="line" d="${path}"/>${dots}${hits(xs)}`, points, title);
}

export function barChart(points, title, { whole } = {}) {
  const s = scale(0, Math.max(1, ...points.map((p) => p.value)), true, whole);
  const slot = (W - M.l - M.r) / points.length;
  const bw = Math.min(20, slot - 4);
  const xs = points.map((_, i) => M.l + slot * (i + 0.5));
  const base = s.y(0);
  const every = Math.ceil(points.length / 5);
  const bars = points.map((p, i) => {
    const last = i === points.length - 1;
    const label = (points.length - 1 - i) % every === 0 ? `<text x="${xs[i]}" y="${H - 6}" text-anchor="middle">${esc(p.label)}</text>` : '';
    if (!p.value) return label;
    const y = s.y(p.value);
    const r = Math.min(4, base - y);
    const x = xs[i] - bw / 2;
    return `${label}<path class="dot bar${last ? ' on' : ''}" data-i="${i}" d="M${x} ${base}V${y + r}Q${x} ${y} ${x + r} ${y}H${x + bw - r}Q${x + bw} ${y} ${x + bw} ${y + r}V${base}Z"/>`;
  }).join('');
  return frame(`<g class="grid">${grid(s)}${bars}</g>${hits(xs)}`, points, title);
}

const pick = (e) => {
  const hit = e.target.closest?.('.hit');
  if (!hit) return;
  const fig = hit.closest('.chart');
  fig.querySelector('figcaption').textContent = JSON.parse(fig.dataset.points)[hit.dataset.i];
  fig.querySelectorAll('.dot').forEach((d) => d.classList.toggle('on', d.dataset.i === hit.dataset.i));
};
document.addEventListener('pointerover', pick);
document.addEventListener('click', pick);
