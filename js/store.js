// État de l'application. Chaque modification est écrite immédiatement dans la base.
import { getAll, write } from './db.js';
import { doneSets, sessionVolume } from './stats.js';

const DEFAULTS = { defaultRest: 90, weightStep: 2.5, sound: true, wakeLock: true, lastBackup: null };
const ACTIVE_KEY = 'fonte.active';

export const S = { exercises: [], templates: [], sessions: [], settings: { ...DEFAULTS }, active: null };

let onError = () => {};
export const onSaveError = (fn) => { onError = fn; };
const save = (ops) => write(ops).then(() => true, (err) => { console.error(err); onError(err); return false; });

export const uid = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);
export const norm = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

export async function load() {
  const [ex, tpl, ses, meta] = await Promise.all(['exercises', 'templates', 'sessions', 'meta'].map(getAll));
  S.exercises = ex;
  S.templates = tpl.sort((a, b) => a.order - b.order);
  S.sessions = ses.sort((a, b) => b.startedAt - a.startedAt);
  const m = Object.fromEntries(meta.map((x) => [x.key, x.value]));
  S.settings = { ...DEFAULTS, ...m.settings };
  // La séance en cours existe en deux copies ; on garde la plus récente.
  let mirror = null;
  try { mirror = JSON.parse(localStorage.getItem(ACTIVE_KEY)); } catch { /* copie illisible */ }
  const copies = [m.active, mirror].filter((a) => a && !S.sessions.some((s) => s.id === a.id));
  S.active = copies.sort((a, b) => b.updatedAt - a.updatedAt)[0] ?? null;
}

/* ---------- Réglages ---------- */
export function setSettings(patch) {
  Object.assign(S.settings, patch);
  return save([{ store: 'meta', put: { key: 'settings', value: S.settings } }]);
}

/* ---------- Exercices ---------- */
export const library = () => S.exercises.filter((e) => !e.archived).sort((a, b) => a.name.localeCompare(b.name, 'fr'));
export const getExercise = (id) => S.exercises.find((e) => e.id === id);
export const restFor = (id) => getExercise(id)?.rest ?? S.settings.defaultRest;
export const findByName = (name) => S.exercises.find((e) => norm(e.name) === norm(name));

export function saveExercise(data) {
  let ex = data.id && getExercise(data.id);
  if (!ex) {
    // Recréer un exercice supprimé le réactive, avec tout son historique.
    ex = findByName(data.name);
    if (!ex) {
      ex = { id: uid(), name: '', sets: 3, weight: null, rest: null, note: '', createdAt: Date.now() };
      S.exercises.push(ex);
    }
  }
  const { id, ...fields } = data;
  Object.assign(ex, fields, { archived: false, updatedAt: Date.now() });
  save([{ store: 'exercises', put: ex }]);
  return ex;
}

// L'exercice quitte la bibliothèque et les programmes ; l'historique reste intact.
export function removeExercise(id) {
  const ex = getExercise(id);
  ex.archived = true;
  ex.updatedAt = Date.now();
  const ops = [{ store: 'exercises', put: ex }];
  for (const t of S.templates) {
    if (t.items.some((i) => i.exerciseId === id)) {
      t.items = t.items.filter((i) => i.exerciseId !== id);
      t.updatedAt = Date.now();
      ops.push({ store: 'templates', put: t });
    }
  }
  return save(ops);
}

/* ---------- Programmes (modèles de séance) ---------- */
export const getTemplate = (id) => S.templates.find((t) => t.id === id);
export function saveTemplate(t) {
  if (!getTemplate(t.id)) S.templates.push(t);
  t.updatedAt = Date.now();
  return save([{ store: 'templates', put: t }]);
}
export const nextOrder = () => Math.max(0, ...S.templates.map((t) => t.order)) + 1;
export const newTemplate = () => ({ id: uid(), name: '', group: '', items: [], order: nextOrder(), updatedAt: Date.now() });
export function duplicateTemplate(id) {
  const src = getTemplate(id);
  const copy = { ...structuredClone(src), id: uid(), name: `${src.name || 'Séance'} (copie)`, order: nextOrder() };
  saveTemplate(copy);
  return copy;
}
export function removeTemplate(id) {
  S.templates = S.templates.filter((t) => t.id !== id);
  return save([{ store: 'templates', del: id }]);
}
export function reorderTemplates(ids) {
  const rank = new Map(ids.map((id, i) => [id, i + 1]));
  for (const t of S.templates) t.order = rank.get(t.id) ?? t.order;
  S.templates.sort((a, b) => a.order - b.order);
  return save(S.templates.map((t) => ({ store: 'templates', put: t })));
}

/* ---------- Dernières performances ---------- */
// La dernière fois dans la même séance ; sinon, la dernière fois tout court.
export function lastPerformance(exerciseId, templateId) {
  const pick = (list) => {
    for (const s of list) {
      const sets = s.exercises.filter((e) => e.exerciseId === exerciseId).flatMap(doneSets);
      if (sets.length) return { date: s.startedAt, sets };
    }
    return null;
  };
  return (templateId && pick(S.sessions.filter((s) => s.templateId === templateId))) || pick(S.sessions);
}

/* ---------- Séance en cours ---------- */
function proposedSet(last, i, exercise) {
  const ref = last?.sets[i] ?? last?.sets.at(-1);
  return { reps: ref?.reps ?? null, weight: ref?.weight ?? exercise?.weight ?? null, done: false };
}
export function buildEntry(exerciseId, templateId, count) {
  const ex = getExercise(exerciseId);
  const last = lastPerformance(exerciseId, templateId);
  const n = Math.max(1, count ?? ex.sets ?? 3);
  return { exerciseId, name: ex.name, sets: Array.from({ length: n }, (_, i) => proposedSet(last, i, ex)) };
}
export function startSession(template) {
  S.active = {
    id: uid(),
    templateId: template?.id ?? null,
    name: template?.name || 'Séance libre',
    startedAt: Date.now(),
    current: 0,
    exercises: (template?.items ?? []).filter((i) => getExercise(i.exerciseId))
      .map((i) => buildEntry(i.exerciseId, template.id, i.sets)),
  };
  return saveActive();
}
export function saveActive() {
  S.active.updatedAt = Date.now();
  // Copie synchrone : survit même si iOS ferme l'app dans la même seconde.
  try { localStorage.setItem(ACTIVE_KEY, JSON.stringify(S.active)); } catch { /* quota */ }
  return save([{ store: 'meta', put: { key: 'active', value: S.active } }]);
}
export function addSet(entry) {
  const last = lastPerformance(entry.exerciseId, S.active.templateId);
  const i = entry.sets.length;
  const prev = entry.sets.at(-1);
  const ref = last?.sets[i] ?? prev;
  entry.sets.push({ reps: ref?.reps ?? null, weight: ref?.weight ?? null, done: false });
  return saveActive();
}
const clearMirror = () => { try { localStorage.removeItem(ACTIVE_KEY); } catch { /* rien */ } };

// Seules les séries cochées entrent dans l'historique.
export async function finishSession() {
  const a = S.active;
  const endedAt = Date.now();
  const session = {
    id: a.id, templateId: a.templateId, name: a.name, startedAt: a.startedAt, endedAt,
    duration: Math.round((endedAt - a.startedAt) / 1000),
    exercises: a.exercises.map((e) => ({ exerciseId: e.exerciseId, name: e.name, sets: doneSets(e).map((s) => ({ ...s, weight: s.weight ?? 0 })) }))
      .filter((e) => e.sets.length),
  };
  session.volume = sessionVolume(session);
  if (!await save([{ store: 'sessions', put: session }, { store: 'meta', del: 'active' }])) return null;
  S.sessions.unshift(session);
  S.active = null;
  clearMirror();
  return session;
}
export function abandonSession() {
  S.active = null;
  clearMirror();
  return save([{ store: 'meta', del: 'active' }]);
}

/* ---------- Historique ---------- */
export const getSession = (id) => S.sessions.find((s) => s.id === id);
export function updateSession(s) {
  s.volume = sessionVolume(s);
  return save([{ store: 'sessions', put: s }]);
}
export function removeSession(id) {
  S.sessions = S.sessions.filter((s) => s.id !== id);
  return save([{ store: 'sessions', del: id }]);
}

/* ---------- Sauvegarde ---------- */
export const exportData = () => JSON.stringify({
  app: 'fonte', version: 1, exportedAt: new Date().toISOString(),
  exercises: S.exercises, templates: S.templates, sessions: S.sessions, settings: S.settings, active: S.active,
}, null, 1);

const num = (v) => (Number.isFinite(v) && v >= 0 ? v : null);
const str = (v) => (typeof v === 'string' ? v : '');
const cleanSets = (sets) => (Array.isArray(sets) ? sets : []).map((s) => ({ reps: num(s?.reps), weight: num(s?.weight), done: !!s?.done }));
const cleanEntries = (list) => (Array.isArray(list) ? list : []).filter((e) => str(e?.exerciseId))
  .map((e) => ({ exerciseId: e.exerciseId, name: str(e.name), sets: cleanSets(e.sets) }));

export function parseBackup(text) {
  let d;
  try { d = JSON.parse(text); } catch { throw new Error("Ce fichier n'est pas une sauvegarde Fonte lisible."); }
  if (d?.app !== 'fonte' || ![d.exercises, d.templates, d.sessions].every(Array.isArray)) {
    throw new Error("Ce fichier n'est pas une sauvegarde Fonte.");
  }
  const valid = (x) => x && str(x.id);
  return {
    exercises: d.exercises.filter((x) => valid(x) && str(x.name)).map((x) => ({
      id: x.id, name: x.name, sets: num(x.sets) || 3, weight: num(x.weight), rest: num(x.rest),
      note: str(x.note), archived: !!x.archived, createdAt: num(x.createdAt) ?? 0, updatedAt: num(x.updatedAt) ?? 0,
    })),
    templates: d.templates.filter(valid).map((x) => ({
      id: x.id, name: str(x.name), group: str(x.group), order: num(x.order) ?? 0, updatedAt: num(x.updatedAt) ?? 0,
      items: (Array.isArray(x.items) ? x.items : []).filter((i) => str(i?.exerciseId)).map((i) => ({ exerciseId: i.exerciseId, sets: num(i.sets) || 3 })),
    })),
    sessions: d.sessions.filter((x) => valid(x) && num(x.startedAt)).map((x) => {
      const s = {
        id: x.id, templateId: str(x.templateId) || null, name: str(x.name), startedAt: x.startedAt,
        endedAt: num(x.endedAt), duration: num(x.duration), exercises: cleanEntries(x.exercises),
      };
      s.volume = sessionVolume(s);
      return s;
    }),
    settings: d.settings && typeof d.settings === 'object' ? {
      defaultRest: num(d.settings.defaultRest) || 90,
      weightStep: num(d.settings.weightStep) || 2.5,
      sound: d.settings.sound !== false,
      wakeLock: d.settings.wakeLock !== false,
    } : null,
    active: valid(d.active) && num(d.active.startedAt) ? {
      id: d.active.id, templateId: str(d.active.templateId) || null, name: str(d.active.name),
      startedAt: d.active.startedAt, updatedAt: num(d.active.updatedAt) ?? 0, current: 0, exercises: cleanEntries(d.active.exercises),
    } : null,
  };
}

// Fusion : ajoute ce qui manque et n'écrase jamais une séance déjà présente.
export async function mergeBackup(b) {
  const wasEmpty = !S.exercises.length && !S.templates.length && !S.sessions.length;
  const ops = [];
  const remap = new Map();
  const added = { exercises: 0, templates: 0, sessions: 0 };
  for (const x of b.exercises) {
    if (getExercise(x.id)) continue;
    const same = findByName(x.name) ?? ops.find((o) => o.store === 'exercises' && norm(o.put.name) === norm(x.name))?.put;
    if (same) { remap.set(x.id, same.id); continue; }
    ops.push({ store: 'exercises', put: x });
    added.exercises++;
  }
  const fix = (list) => list.forEach((i) => { i.exerciseId = remap.get(i.exerciseId) ?? i.exerciseId; });
  for (const t of b.templates) {
    if (getTemplate(t.id)) continue;
    fix(t.items);
    ops.push({ store: 'templates', put: t });
    added.templates++;
  }
  for (const s of b.sessions) {
    if (getSession(s.id)) continue;
    fix(s.exercises);
    ops.push({ store: 'sessions', put: s });
    added.sessions++;
  }
  if (wasEmpty && b.settings) ops.push({ store: 'meta', put: { key: 'settings', value: { ...S.settings, ...b.settings } } });
  if (b.active && !S.active && !getSession(b.active.id) && !b.sessions.some((s) => s.id === b.active.id)) {
    fix(b.active.exercises);
    ops.push({ store: 'meta', put: { key: 'active', value: b.active } });
  }
  if (ops.length) {
    if (!await save(ops)) throw new Error("La restauration n'a pas pu être enregistrée. Rien n'a été modifié.");
    await load();
  }
  return added;
}
