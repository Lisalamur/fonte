import { S, load, onSaveError, restFor } from './store.js';
import { T, adjust, onTimer, pause, remaining, restore, resume, start, stop } from './timer.js';
import { go, onRender, render, route } from './router.js';
import { $, clock, closeSheet, esc, icon, on, openSheet, restLabel, toast } from './ui.js';
import './view-home.js';
import './view-programs.js';
import './view-exercises.js';
import './view-history.js';
import './view-stats.js';
import './view-settings.js';
import { currentEntry } from './view-session.js';

/* ---------- Barre du bas : chronomètre et séance en cours ---------- */
const secs = () => Math.ceil(remaining() / 1000);
const pct = () => (T.duration ? Math.min(100, (remaining() / T.duration) * 100) : 0);
const target = () => {
  const e = currentEntry();
  return { label: e?.name ?? '', rest: e ? restFor(e.exerciseId) : S.settings.defaultRest };
};
const since = () => { const s = Math.floor((Date.now() - T.endAt) / 1000); return s < 5 ? "C'est reparti" : `Fini depuis ${clock(s)}`; };

function bar() {
  const el = $('#bar');
  const inSession = route.name === 'session';
  el.hidden = !S.active && T.status === 'idle';
  if (el.hidden) { el.innerHTML = ''; return; }
  const { label, rest } = target();
  const body = {
    idle: `${icon('timer')}<b>CHRONO</b><span class="sub">${label ? `${esc(label)}, ` : ''}${restLabel(rest)}</span>`,
    running: `<i class="fill"></i>${icon('timer')}<b class="count"></b><span class="sub">${esc(T.label)}</span>`,
    paused: `<i class="fill"></i>${icon('pause')}<b class="count"></b><span class="sub">En pause</span>`,
    done: `${icon('timer')}<b>Repos terminé</b><span class="sub" id="since">${since()}</span>`,
  }[T.status];
  el.innerHTML = `${S.active && !inSession ? `<button class="resume" data-act="go" data-to="session"><small>Séance en cours</small><b>${esc(S.active.name)}</b></button>` : ''}<button class="chrono ${T.status}" data-act="chrono" aria-label="Chronomètre de repos">${body}</button>`;
  tick();
}
function tick() {
  const text = clock(secs());
  document.querySelectorAll('.count').forEach((e) => { if (e.textContent !== text) e.textContent = text; });
  document.querySelectorAll('.fill').forEach((e) => { e.style.transform = `scaleX(${pct() / 100})`; });
  const ring = $('#ring');
  if (ring) ring.style.strokeDashoffset = 100 - pct();
}
setInterval(() => { const e = $('#since'); if (e && T.status === 'done') e.textContent = since(); }, 1000);

/* ---------- Grand chronomètre ---------- */
let proposed = null; // { label, rest } : durée modifiable sans toucher au réglage habituel
function panel() {
  const idle = T.status === 'idle' || T.status === 'done';
  proposed ??= target();
  const main = {
    running: ['chPause', 'pause', 'Pause'],
    paused: ['chResume', 'play', 'Reprendre'],
    idle: ['chStart', 'play', 'Démarrer'],
    done: ['chStart', 'play', `Relancer ${clock(proposed.rest)}`],
  }[T.status];
  openSheet(`<header class="sheet-head"><div><h2>${T.status === 'done' ? 'Repos terminé' : 'Repos'}</h2><p>${esc(idle ? proposed.label : T.label)}</p></div><button class="icon-btn" data-act="close" aria-label="Réduire">${icon('close')}</button></header>
    <div class="dial ${T.status}"><svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="55"/><circle id="ring" cx="60" cy="60" r="55" pathLength="100"/></svg>
    <b class="${idle ? '' : 'count'}" role="timer">${T.status === 'done' ? '0:00' : idle ? clock(proposed.rest) : ''}</b></div>
    <div class="adjust"><button class="btn" data-act="chAdjust" data-d="-15">−15 s</button><button class="btn" data-act="chAdjust" data-d="15">+15 s</button></div>
    <div class="presets">${[60, 90, 120, 150, 180].map((s) => `<button data-act="chPreset" data-s="${s}">${clock(s)}</button>`).join('')}</div>
    <div class="pair"><button class="btn" data-act="chStop"${idle ? ' disabled' : ''}>Arrêter</button><button class="btn primary" data-act="${main[0]}">${icon(main[1])}${main[2]}</button></div>`,
  { id: 'chrono', onClose: () => { proposed = null; } });
  tick();
}
const reopen = () => { if ($('#chrono').open) panel(); };
const launch = ({ rest, label }) => start(rest, label);

on({
  // Un seul appui : le repos démarre avec le temps de l'exercice concerné.
  chrono: () => {
    proposed = target();
    if (T.status === 'idle' || T.status === 'done') launch(proposed);
    panel();
  },
  chStart: () => launch(proposed ?? target()),
  chPause: pause,
  chResume: resume,
  chStop: () => { proposed = target(); stop(); },
  chAdjust: (el) => {
    if (T.status === 'idle' || T.status === 'done') { proposed.rest = Math.min(3600, Math.max(15, proposed.rest + +el.dataset.d)); stop(); } else adjust(+el.dataset.d);
  },
  chPreset: (el) => launch({ rest: +el.dataset.s, label: T.label || proposed?.label || '' }),
});
onTimer((event) => {
  if (event === 'tick') { tick(); return; }
  bar();
  reopen();
  if (event === 'done') {
    document.body.classList.remove('flash');
    void document.body.offsetWidth;
    document.body.classList.add('flash');
  }
});

/* ---------- Écran allumé pendant la séance ---------- */
let lock = null;
async function keepAwake() {
  const want = S.active && S.settings.wakeLock && !document.hidden;
  if (want && (!lock || lock.released)) {
    try { lock = await navigator.wakeLock?.request('screen'); } catch { lock = null; }
  } else if (!want && lock) { lock.release().catch(() => {}); lock = null; }
}
document.addEventListener('visibilitychange', keepAwake);
document.addEventListener('click', keepAwake);

/* ---------- Démarrage ---------- */
onRender(bar);
onSaveError(() => toast("L'enregistrement a échoué. Garde l'app ouverte et libère de l'espace sur le téléphone."));

try {
  await load();
  restore();
  Object.assign(route, { name: S.active ? 'session' : 'home' });
  render();
  keepAwake();
  navigator.storage?.persist?.().catch(() => {});
} catch (err) {
  console.error(err);
  $('#view').innerHTML = '<div class="empty"><h2>Impossible d\'ouvrir tes données</h2><p>Ferme complètement l\'application puis rouvre-la. Si tu es en navigation privée, quitte ce mode : il bloque l\'enregistrement.</p></div>';
}

if ('serviceWorker' in navigator && window.isSecureContext) {
  const had = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js').catch((e) => console.error(e));
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) toast('Mise à jour installée. Elle s\'affichera à la prochaine ouverture.'); });
}
