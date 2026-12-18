// Chronomètre de repos. Seule l'heure de fin compte : le temps restant est toujours
// recalculé à partir de l'horloge, même après un verrouillage du téléphone.
import { S } from './store.js';

const KEY = 'fonte.timer';
const IDLE = { status: 'idle', duration: 0, endAt: 0, left: 0, label: '' };
export let T = { ...IDLE };
const listeners = new Set();
let ticking = null;

export const onTimer = (fn) => listeners.add(fn);
const emit = (event) => listeners.forEach((fn) => fn(event));
const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(T)); } catch { /* quota */ } };

export const remaining = () => {
  if (T.status === 'running') return Math.max(0, T.endAt - Date.now());
  return T.status === 'paused' ? T.left : 0;
};

function set(next) {
  T = { ...T, ...next };
  persist();
  clearInterval(ticking);
  ticking = T.status === 'running' ? setInterval(check, 200) : null;
  emit('change');
}

function check() {
  if (T.status !== 'running') return;
  if (Date.now() < T.endAt) { emit('tick'); return; }
  set({ status: 'done' });
  emit('done');
  if (S.settings.sound) beep();
  navigator.vibrate?.([300, 120, 300, 120, 500]);
}

export function start(seconds, label) {
  unlockSound();
  set({ status: 'running', duration: seconds * 1000, endAt: Date.now() + seconds * 1000, left: 0, label });
}
export function pause() { if (T.status === 'running') set({ status: 'paused', left: remaining() }); }
export function resume() {
  if (T.status !== 'paused') return;
  unlockSound();
  set({ status: 'running', endAt: Date.now() + T.left });
}
export function stop() { set(IDLE); }
export function adjust(seconds) {
  const delta = seconds * 1000;
  const left = Math.max(1000, remaining() + delta);
  const duration = Math.max(left, T.duration + delta);
  if (T.status === 'running') set({ endAt: Date.now() + left, duration });
  else if (T.status === 'paused') set({ left, duration });
}

export function restore() {
  try { T = { ...IDLE, ...JSON.parse(localStorage.getItem(KEY)) }; } catch { /* rien à reprendre */ }
  // Un repos fini depuis plus de cinq minutes n'a plus d'intérêt.
  if (T.status !== 'idle' && T.status !== 'paused' && Date.now() - T.endAt > 300000) T = { ...IDLE };
  set({});
  check();
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });

/* ---------- Son ---------- */
// iOS n'autorise le son qu'après un appui, et coupe parfois l'audio après un passage
// en arrière-plan : on prépare donc un contexte audio neuf si besoin à chaque lancement.
let ctx = null;
let stale = false; // l'app est passée en arrière-plan depuis la création du contexte
document.addEventListener('visibilitychange', () => { if (document.hidden) stale = true; });
document.addEventListener('click', () => { if (stale && T.status === 'running') unlockSound(); });
export function unlockSound() {
  if (!S.settings.sound) return;
  try {
    if (navigator.audioSession) navigator.audioSession.type = 'ambient'; // n'interrompt pas la musique
    if (ctx && (stale || ctx.state !== 'running')) { ctx.close().catch(() => {}); ctx = null; }
    ctx ??= new (window.AudioContext || window.webkitAudioContext)();
    ctx.resume();
    stale = false;
  } catch { ctx = null; }
}
export function beep() {
  if (!ctx) return;
  try {
    ctx.resume();
    const t0 = ctx.currentTime + 0.03;
    [[0, 880], [0.22, 880], [0.44, 1320]].forEach(([at, freq]) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, t0 + at);
      gain.gain.exponentialRampToValueAtTime(0.9, t0 + at + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + at + (freq > 1000 ? 0.6 : 0.18));
      osc.connect(gain).connect(ctx.destination);
      osc.start(t0 + at);
      osc.stop(t0 + at + 0.7);
    });
  } catch { /* le signal visuel suffit */ }
}
