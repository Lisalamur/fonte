// Écran de séance : les exercices les uns sous les autres, un carré par série.
import { S, addSet, abandonSession, buildEntry, finishSession, getExercise, lastPerformance, restFor, saveActive, saveExercise } from './store.js';
import { newRecords, sessionSets } from './stats.js';
import { add, go, render, route } from './router.js';
import { $, ago, ask, clock, closeSheet, duration, esc, icon, kg, num, on, openSheet, plural, restLabel, setText, sheetHead, toast, vol } from './ui.js';
import { T, start as startTimer, stop as stopTimer } from './timer.js';
import { pickExercises } from './view-exercises.js';

const elapsed = () => {
  const s = Math.floor((Date.now() - S.active.startedAt) / 1000);
  return s < 3600 ? clock(s) : `${Math.floor(s / 3600)} h ${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}`;
};
const firstOpen = () => S.active.exercises.findIndex((e) => e.sets.some((s) => !s.done));

// L'exercice concerné par le repos : le dernier touché, sinon le premier à faire.
export function currentEntry() {
  const a = S.active;
  return a?.exercises[a.current] ?? a?.exercises[Math.max(0, firstOpen())] ?? null;
}

function square(s, ei, si, next) {
  const label = `Série ${si + 1}, ${s.reps ?? 'aucune'} répétitions, ${kg(s.weight)}, ${s.done ? 'terminée' : 'à faire'}`;
  const val = s.reps == null && s.weight == null ? '<b class="none">–</b><small>à saisir</small>'
    : `<b>${s.reps ?? '–'}<i>rép</i></b><small>${s.weight == null ? '– kg' : kg(s.weight)}</small>`;
  return `<button class="set${s.done ? ' done' : ''}${next ? ' next' : ''}" data-act="openSet" data-e="${ei}" data-s="${si}" aria-label="${label}"><span>Série ${si + 1}</span>${val}</button>`;
}

add('session', {
  html: () => {
    const a = S.active;
    if (!a) return '';
    const cur = a.exercises.indexOf(currentEntry());
    return `<header class="top session-top"><button class="icon-btn" data-act="go" data-to="home" aria-label="Réduire la séance">${icon('back')}</button>
      <div class="top-title"><h1>${esc(a.name)}</h1><p id="elapsed">${elapsed()}</p></div>
      <button class="btn small" data-act="finish">Terminer</button></header>
      ${a.exercises.map((e, ei) => {
        const nextSet = ei === cur ? e.sets.findIndex((s) => !s.done) : -1;
        return `<section class="ex"><button class="ex-name" data-act="exMenu" data-e="${ei}"><h2>${esc(e.name)}</h2></button>
        <div class="sets">${e.sets.map((s, si) => square(s, ei, si, si === nextSet)).join('')}<button class="set-add" data-act="addSet" data-e="${ei}" aria-label="Ajouter une série à ${esc(e.name)}">${icon('plus')}</button></div></section>`;
      }).join('') || '<p class="empty">Ajoute un premier exercice pour commencer.</p>'}
      <button class="btn ghost" data-act="addToSession">${icon('plus')}Ajouter un exercice</button>`;
  },
});
setInterval(() => { const el = $('#elapsed'); if (el && S.active) el.textContent = elapsed(); }, 1000);

/* ---------- Saisie d'une série ---------- */
let ed = null; // { entry, i, reps, weight, field, fresh, save, past }
const parse = (t) => (t === '' ? null : parseFloat(t.replace(',', '.')));
const show = (v) => (v == null ? '' : num(v).replace(/\s/g, ''));

export function editSet({ entry, i, title, sub, past, commit }) {
  const s = entry.sets[i];
  const prev = entry.sets[i - 1];
  // Série vierge : on reprend la série précédente comme point de départ.
  const seed = s.reps == null && s.weight == null && prev ? prev : s;
  ed = { entry, i, set: s, past, commit, field: 'reps', fresh: true, reps: show(seed.reps ?? prev?.reps), weight: show(seed.weight ?? prev?.weight) };
  const field = (k, label) => `<div class="field" data-k="${k}"><span id="l-${k}">${label}</span><div><button data-act="step" data-k="${k}" data-d="-1" aria-label="Moins">${icon('minus')}</button><button class="val" data-act="focusField" data-k="${k}" aria-labelledby="l-${k} v-${k}"><output id="v-${k}"></output></button><button data-act="step" data-k="${k}" data-d="1" aria-label="Plus">${icon('plus')}</button></div></div>`;
  const rest = restFor(entry.exerciseId);
  openSheet(`${sheetHead(esc(title), sub, entry.sets.length > 1 ? `<button class="icon-btn" data-act="removeSet" aria-label="Supprimer la série">${icon('trash')}</button>` : '')}
    <div class="fields">${field('reps', 'Répétitions')}${field('weight', 'Poids (kg)')}</div>
    <div class="keys">${[7, 8, 9, 4, 5, 6, 1, 2, 3, ',', 0].map((k) => `<button data-act="key" data-k="${k}">${k}</button>`).join('')}<button data-act="key" data-k="del" aria-label="Effacer">${icon('erase')}</button></div>
    ${past ? '<button class="btn primary" data-act="savePast">Enregistrer la correction</button>'
    : `<button class="btn primary tick" role="checkbox" aria-checked="${s.done}" data-act="tick"><span class="box">${s.done ? icon('check') : ''}</span>Série terminée</button>
    ${s.done ? '' : `<button class="btn" data-act="tickRest">${icon('timer')}Terminée + repos ${restLabel(rest)}</button>`}`}`, { onClose: () => { ed = null; } });
  paint();
}
function paint() {
  for (const k of ['reps', 'weight']) {
    $(`#v-${k}`).textContent = ed[k] || '–';
    $(`.field[data-k=${k}]`).classList.toggle('on', ed.field === k);
  }
}
function changed() {
  paint();
  if (!ed.past) store();
}
// Enregistrement automatique à chaque touche.
function store() {
  ed.set.reps = parse(ed.reps);
  ed.set.weight = parse(ed.weight);
  ed.commit();
}
function tick(rest) {
  if (ed.set.done) { ed.set.done = false; store(); closeSheet(); return; }
  if (!parse(ed.reps)) {
    ed.field = 'reps';
    ed.fresh = true;
    paint();
    toast('Indique le nombre de répétitions.');
    return;
  }
  const { entry } = ed;
  ed.set.done = true;
  store();
  closeSheet();
  if (rest) startTimer(restFor(entry.exerciseId), entry.name);
  else if (T.status === 'done') stopTimer();
}
on({
  openSet: (el) => {
    const ei = +el.dataset.e;
    const i = +el.dataset.s;
    const entry = S.active.exercises[ei];
    S.active.current = ei;
    const last = lastPerformance(entry.exerciseId, S.active.templateId);
    const ref = last?.sets[i];
    editSet({
      entry, i, title: `${entry.name}, série ${i + 1}`,
      sub: ref ? `Dernière fois : ${setText(ref)}, ${ago(last.date)}` : last ? 'Pas de série équivalente la dernière fois' : 'Première fois pour cet exercice',
      commit: () => { saveActive(); render(); },
    });
    saveActive();
    render();
  },
  focusField: (el) => { ed.field = el.dataset.k; ed.fresh = true; paint(); },
  key: (el) => {
    const { k } = el.dataset;
    let v = ed[ed.field];
    if (k === 'del') v = ed.fresh ? '' : v.slice(0, -1);
    else {
      if (ed.fresh) v = '';
      if (k === ',') {
        if (ed.field === 'reps' || v.includes(',')) return;
        v = `${v || '0'},`;
      } else {
        const [int, dec] = (v === '0' ? '' : v).split(',');
        if (dec === undefined ? int.length >= 3 : dec.length >= 2) return;
        v = (v === '0' ? '' : v) + k;
      }
    }
    ed[ed.field] = v;
    ed.fresh = false;
    changed();
  },
  step: (el) => {
    const { k, d } = el.dataset;
    const by = k === 'reps' ? 1 : S.settings.weightStep;
    ed[k] = show(Math.min(999, Math.max(0, +((parse(ed[k]) ?? 0) + d * by).toFixed(2))));
    ed.field = k;
    ed.fresh = true;
    changed();
  },
  tick: () => tick(false),
  tickRest: () => tick(true),
  savePast: () => {
    if (!parse(ed.reps)) { toast('Indique le nombre de répétitions.'); return; }
    store();
    closeSheet();
    toast('Correction enregistrée');
  },
  removeSet: () => {
    const { entry, i, commit } = ed;
    const [gone] = entry.sets.splice(i, 1);
    closeSheet();
    commit();
    toast('Série supprimée', () => { entry.sets.splice(i, 0, gone); commit(); });
  },
  addSet: (el) => {
    S.active.current = +el.dataset.e;
    addSet(S.active.exercises[el.dataset.e]);
    render();
  },

  /* ---------- Exercices de la séance ---------- */
  addToSession: () => pickExercises((ids) => {
    for (const id of ids) S.active.exercises.push(buildEntry(id, S.active.templateId));
    saveActive();
    render();
  }),
  exMenu: (el) => exMenu(+el.dataset.e),
  exMove: (el) => {
    const list = S.active.exercises;
    const i = +el.dataset.e;
    const j = i + +el.dataset.d;
    const current = currentEntry();
    [list[i], list[j]] = [list[j], list[i]];
    S.active.current = list.indexOf(current);
    saveActive();
    render();
    exMenu(j);
  },
  exRest: (el) => {
    const entry = S.active.exercises[el.dataset.e];
    saveExercise({ id: entry.exerciseId, rest: Math.min(900, Math.max(15, restFor(entry.exerciseId) + +el.dataset.d)) });
    render();
    exMenu(+el.dataset.e);
  },
  exRemove: (el) => {
    const i = +el.dataset.e;
    const a = S.active;
    const [gone] = a.exercises.splice(i, 1);
    closeSheet();
    saveActive();
    render();
    toast(`${gone.name} retiré de la séance`, () => {
      if (S.active !== a) return;
      a.exercises.splice(i, 0, gone);
      saveActive();
      render();
    });
  },

  /* ---------- Fin de séance ---------- */
  finish: async () => {
    const a = S.active;
    const done = sessionSets(a);
    const open = a.exercises.flatMap((e) => e.sets).filter((s) => !s.done);
    if (!done && !open.some((s) => s.reps)) {
      if (await ask('Aucune série saisie', 'Il n\'y a rien à enregistrer dans l\'historique pour cette séance.', [{ value: 'drop', label: 'Abandonner la séance', kind: 'danger' }])) drop();
      return;
    }
    if (open.length) {
      const fill = open.filter((s) => s.reps).length;
      const v = await ask(`${plural(open.length, 'série')} non ${open.length > 1 ? 'cochées' : 'cochée'}`, 'Seules les séries cochées sont enregistrées dans l\'historique.', [
        ...(done ? [{ value: 'ok', label: `Terminer avec ${plural(done, 'série')}`, kind: 'primary' }] : []),
        ...(fill ? [{ value: 'all', label: 'Tout cocher et terminer' }] : []),
        { value: 'drop', label: 'Abandonner la séance', kind: 'danger' },
      ]);
      if (!v) return;
      if (v === 'drop') {
        if (!done || await ask('Abandonner la séance ?', `${plural(done, 'série cochée', 'séries cochées')} ${done > 1 ? 'seront perdues' : 'sera perdue'}. Ton historique ne change pas.`, [{ value: 'y', label: 'Abandonner', kind: 'danger' }])) drop();
        return;
      }
      if (v === 'all') open.forEach((s) => { if (s.reps) s.done = true; });
    }
    const before = [...S.sessions];
    const s = await finishSession();
    if (!s) return;
    stopTimer();
    go('session-detail', { id: s.id, fresh: true });
    const rec = newRecords(s, before);
    openSheet(`${sheetHead('Séance enregistrée', esc(s.name))}
      <dl class="tiles three"><div><dt>Durée</dt><dd>${duration(s.duration)}</dd></div><div><dt>Séries</dt><dd>${sessionSets(s)}</dd></div><div><dt>Volume</dt><dd>${vol(s.volume)}</dd></div></dl>
      ${rec.length ? `<h3>${rec.length > 1 ? 'Nouveaux records' : 'Nouveau record'}</h3><ul class="plain">${rec.map((r) => `<li><span>${esc(r.name)}</span><b>${kg(r.weight)}</b><small>avant ${kg(r.old)}</small></li>`).join('')}</ul>` : ''}
      <button class="btn primary" data-act="close">Voir le détail</button>`);
  },
});
function drop() {
  abandonSession();
  stopTimer();
  go('home');
}
function exMenu(i) {
  const entry = S.active.exercises[i];
  const ex = getExercise(entry.exerciseId);
  const last = lastPerformance(entry.exerciseId, S.active.templateId);
  openSheet(`${sheetHead(esc(entry.name), esc(ex?.note))}
    <h3>Dernière séance</h3>${last ? `<p class="lead">${ago(last.date)} : ${last.sets.map(setText).join(', ')}</p>` : '<p class="lead">Pas encore de performance enregistrée.</p>'}
    <div class="line"><span>Repos habituel</span><div class="stepper"><button data-act="exRest" data-e="${i}" data-d="-15" aria-label="15 secondes de moins">${icon('minus')}</button><b>${restLabel(restFor(entry.exerciseId))}</b><button data-act="exRest" data-e="${i}" data-d="15" aria-label="15 secondes de plus">${icon('plus')}</button></div></div>
    <div class="pair"><button class="btn" data-act="exMove" data-e="${i}" data-d="-1"${i ? '' : ' disabled'}>Monter</button><button class="btn" data-act="exMove" data-e="${i}" data-d="1"${i < S.active.exercises.length - 1 ? '' : ' disabled'}>Descendre</button></div>
    <button class="btn danger" data-act="exRemove" data-e="${i}">Retirer de cette séance</button>`);
}
export const inSession = () => route.name === 'session';
