// Petits outils d'interface partagés par tous les écrans.
export const $ = (sel, root = document) => root.querySelector(sel);
export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* ---------- Formats ---------- */
const nf = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 });
const nf0 = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 });
export const num = (v) => nf.format(v);
export const kg = (v) => `${nf.format(v ?? 0)} kg`;
export const vol = (v) => `${nf0.format(v)} kg`;
export const clock = (sec) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
export const restLabel = (sec) => {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return !m ? `${s} s` : s ? `${m} min ${String(s).padStart(2, '0')}` : `${m} min`;
};
export const duration = (sec) => {
  const min = Math.round(sec / 60);
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')}`;
};
export const plural = (n, one, many = `${one}s`) => `${nf0.format(n)} ${n >= 2 ? many : one}`;
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const fmt = (o) => new Intl.DateTimeFormat('fr-FR', o);
export const dateLong = (ts) => cap(fmt({ weekday: 'long', day: 'numeric', month: 'long' }).format(ts));
export const dateFull = (ts) => fmt({ day: 'numeric', month: 'long', year: 'numeric' }).format(ts);
export const dateShort = (ts) => fmt({ day: 'numeric', month: 'short' }).format(ts);
export const monthName = (ts) => cap(fmt({ month: 'long', year: 'numeric' }).format(ts));
export const monthShort = (ts) => fmt({ month: 'short' }).format(ts);
export const time = (ts) => fmt({ hour: '2-digit', minute: '2-digit' }).format(ts);
export function ago(ts) {
  const day = (t) => { const d = new Date(t); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5; };
  const n = day(Date.now()) - day(ts);
  return n <= 0 ? "aujourd'hui" : n === 1 ? 'hier' : n < 31 ? `il y a ${n} jours` : `le ${dateFull(ts)}`;
}
export const setText = (s) => `${s.reps ?? 0} × ${kg(s.weight)}`;

/* ---------- Icônes ---------- */
const ICONS = {
  home: '<path d="M4 11.5 12 5l8 6.5V19a1 1 0 0 1-1 1h-4v-5H9v5H5a1 1 0 0 1-1-1z"/>',
  list: '<path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01"/>',
  bell: '<path d="M3 12h2M19 12h2M9 12h6M7 7v10M17 7v10"/>',
  past: '<path d="M4 12a8 8 0 1 0 2.5-5.8M4 4v4h4M12 8v4l3 2"/>',
  stats: '<path d="M5 20v-7M12 20V5M19 20v-10"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  back: '<path d="m15 5-7 7 7 7"/>',
  next: '<path d="m9 5 7 7-7 7"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  gear: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  trash: '<path d="M5 7h14M10 7V4.5h4V7M7 7l.8 12.5h8.4L17 7"/>',
  copy: '<path d="M9 9h10v11H9zM15 9V4H5v11h4"/>',
  drag: '<path d="M5 9h14M5 15h14"/>',
  play: '<path d="M8 5.5v13l10.5-6.5z" fill="currentColor"/>',
  pause: '<path d="M8.5 6v12M15.5 6v12"/>',
  timer: '<circle cx="12" cy="13.5" r="7"/><path d="M12 13.5V10M9.5 3.5h5"/>',
  erase: '<path d="M9 6h11v12H9l-5-6zM12.5 10l4 4M16.5 10l-4 4"/>',
  search: '<circle cx="11" cy="11" r="6"/><path d="m16 16 4 4"/>',
};
export const icon = (n) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n]}</svg>`;

/* ---------- Actions : data-act="nom" sur un élément appelle la fonction enregistrée ---------- */
const actions = {};
export const on = (map) => Object.assign(actions, map);
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (el && !el.disabled) actions[el.dataset.act]?.(el, e);
});
document.addEventListener('input', (e) => {
  const name = e.target.dataset?.input;
  if (name) actions[name]?.(e.target, e);
});

/* ---------- Panneaux ---------- */
export function openSheet(html, { id = 'sheet', onClose } = {}) {
  const d = document.getElementById(id);
  d.innerHTML = `<div class="sheet-in" tabindex="-1" autofocus>${html}</div>`;
  // « close » arrive en différé : on l'ignore si un autre panneau s'est ouvert entre-temps.
  d.onclose = () => { if (d.open) return; d.innerHTML = ''; onClose?.(); };
  if (!d.open) d.showModal();
  return d;
}
export const closeSheet = (id = 'sheet') => document.getElementById(id).close();
for (const d of document.querySelectorAll('dialog')) {
  // Un appui à côté du panneau le ferme.
  d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
}
on({ close: (el) => el.closest('dialog').close() });

export const sheetHead = (title, sub = '', extra = '') => `<header class="sheet-head"><div><h2>${title}</h2>${sub ? `<p>${sub}</p>` : ''}</div>${extra}<button class="icon-btn" data-act="close" aria-label="Fermer">${icon('close')}</button></header>`;

// Retourne la valeur du bouton choisi, ou null si la personne ferme le panneau.
export function ask(title, text, buttons) {
  return new Promise((resolve) => {
    let answer = null;
    openSheet(`<h2>${title}</h2><p class="lead">${text}</p><div class="stack">${
      buttons.map((b) => `<button class="btn ${b.kind ?? ''}" data-act="answer" data-v="${b.value}">${b.label}</button>`).join('')
    }<button class="btn ghost" data-act="close">Annuler</button></div>`, { id: 'confirm', onClose: () => resolve(answer) });
    on({ answer: (el) => { answer = el.dataset.v; closeSheet('confirm'); } });
  });
}

let toastTimer;
export function toast(text, undo) {
  const t = $('#toast');
  t.innerHTML = `<span>${esc(text)}</span>${undo ? '<button data-act="undo">Annuler</button>' : ''}`;
  // En « popover », le message passe aussi au-dessus des panneaux ouverts.
  if (t.showPopover) { t.popover = 'manual'; if (t.matches(':popover-open')) t.hidePopover(); t.showPopover(); }
  t.classList.add('on');
  on({ undo: () => { t.classList.remove('on'); undo?.(); } });
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('on'), undo ? 6000 : 2800);
}

/* ---------- Clavier iOS : le panneau reste au-dessus ---------- */
const vv = window.visualViewport;
if (vv) {
  const fit = () => {
    const kb = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
    document.documentElement.style.setProperty('--kb', `${kb > 80 ? kb : 0}px`);
    document.documentElement.style.setProperty('--vvh', `${vv.height}px`);
  };
  vv.addEventListener('resize', fit);
  vv.addEventListener('scroll', fit);
  fit();
}

/* ---------- Réorganisation au doigt, ou avec les flèches du clavier ---------- */
export function sortable(list, onDone) {
  const ids = () => [...list.children].map((c) => c.dataset.id);
  list.addEventListener('pointerdown', (e) => {
    const handle = e.target.closest('[data-drag]');
    if (!handle) return;
    e.preventDefault();
    const item = handle.closest('[data-id]');
    const before = ids().join();
    let y0 = e.clientY;
    handle.setPointerCapture(e.pointerId);
    item.classList.add('dragging');
    const move = (ev) => {
      item.style.transform = `translateY(${ev.clientY - y0}px)`;
      const r = item.getBoundingClientRect();
      const mid = r.top + r.height / 2;
      const swap = (sib, where) => {
        const top = item.offsetTop;
        sib[where](item);
        y0 += item.offsetTop - top;
        item.style.transform = `translateY(${ev.clientY - y0}px)`;
        handle.setPointerCapture(ev.pointerId);
      };
      const prev = item.previousElementSibling;
      const next = item.nextElementSibling;
      if (prev) { const p = prev.getBoundingClientRect(); if (mid < p.top + p.height / 2) swap(prev, 'before'); }
      if (next) { const n = next.getBoundingClientRect(); if (mid > n.top + n.height / 2) swap(next, 'after'); }
    };
    const end = () => {
      handle.removeEventListener('pointermove', move);
      handle.removeEventListener('pointerup', end);
      handle.removeEventListener('pointercancel', end);
      item.classList.remove('dragging');
      item.style.transform = '';
      if (ids().join() !== before) onDone(ids());
    };
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', end);
    handle.addEventListener('pointercancel', end);
  });
  list.addEventListener('keydown', (e) => {
    const handle = e.target.closest('[data-drag]');
    if (!handle || !['ArrowUp', 'ArrowDown'].includes(e.key)) return;
    e.preventDefault();
    const item = handle.closest('[data-id]');
    if (e.key === 'ArrowUp') item.previousElementSibling?.before(item); else item.nextElementSibling?.after(item);
    handle.focus();
    onDone(ids());
  });
}
