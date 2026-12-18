// Calculs purs, à partir des séances enregistrées uniquement.
export const doneSets = (ex) => ex.sets.filter((s) => s.done);
export const setVolume = (s) => (s.reps || 0) * (s.weight || 0);
export const exVolume = (ex) => doneSets(ex).reduce((t, s) => t + setVolume(s), 0);
export const sessionVolume = (s) => s.exercises.reduce((t, e) => t + exVolume(e), 0);
export const sessionSets = (s) => s.exercises.reduce((t, e) => t + doneSets(e).length, 0);

export function weekStart(ts) {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d.getTime();
}
export function monthStart(ts) {
  const d = new Date(ts);
  return new Date(d.getFullYear(), d.getMonth(), 1).getTime();
}

export function general(sessions, now = Date.now()) {
  const durations = sessions.map((s) => s.duration).filter((d) => d > 0);
  const first = sessions.length ? Math.min(...sessions.map((s) => s.startedAt)) : now;
  const weeks = Math.round((weekStart(now) - weekStart(first)) / 6048e5) + 1;
  return {
    total: sessions.length,
    week: sessions.filter((s) => weekStart(s.startedAt) === weekStart(now)).length,
    month: sessions.filter((s) => monthStart(s.startedAt) === monthStart(now)).length,
    perWeek: sessions.length / Math.max(1, weeks),
    sets: sessions.reduce((t, s) => t + sessionSets(s), 0),
    volume: sessions.reduce((t, s) => t + sessionVolume(s), 0),
    avgDuration: durations.length ? durations.reduce((a, b) => a + b, 0) / durations.length : null,
  };
}

// Regroupe par semaine ou par mois, périodes vides comprises.
export function buckets(sessions, unit, count, now = Date.now()) {
  const out = [];
  for (let i = count - 1; i >= 0; i--) {
    const d = new Date(unit === 'week' ? weekStart(now) : monthStart(now));
    if (unit === 'week') d.setDate(d.getDate() - 7 * i); else d.setMonth(d.getMonth() - i);
    out.push({ start: d.getTime(), count: 0, volume: 0 });
  }
  const byStart = new Map(out.map((b) => [b.start, b]));
  for (const s of sessions) {
    const b = byStart.get(unit === 'week' ? weekStart(s.startedAt) : monthStart(s.startedAt));
    if (b) { b.count++; b.volume += sessionVolume(s); }
  }
  return out;
}

// Une entrée par séance où l'exercice a été fait, de la plus ancienne à la plus récente.
export function exerciseHistory(sessions, exerciseId) {
  const out = [];
  for (const s of sessions) {
    const sets = s.exercises.filter((e) => e.exerciseId === exerciseId).flatMap(doneSets);
    if (!sets.length) continue;
    out.push({
      sessionId: s.id, date: s.startedAt, name: s.name, sets,
      weight: Math.max(...sets.map((x) => x.weight || 0)),
      reps: sets.reduce((t, x) => t + (x.reps || 0), 0),
      volume: sets.reduce((t, x) => t + setVolume(x), 0),
    });
  }
  return out.sort((a, b) => a.date - b.date);
}

// Formule d'Epley : estimation du poids maximal sur une répétition.
export const oneRM = (s) => (!s.weight || !s.reps ? 0 : s.reps === 1 ? s.weight : s.weight * (1 + s.reps / 30));

export function records(history) {
  const r = { weight: null, reps: null, setVolume: null, sessionVolume: null, oneRM: null };
  const beat = (key, value, date, set) => {
    if (value > 0 && (!r[key] || value > r[key].value)) r[key] = { value, date, set };
  };
  for (const h of history) {
    for (const s of h.sets) {
      // À poids égal, la série avec le plus de répétitions l'emporte (et inversement).
      if (r.weight && s.weight === r.weight.value && s.reps > r.weight.set.reps) r.weight = { value: s.weight, date: h.date, set: s };
      if (r.reps && s.reps === r.reps.value && s.weight > r.reps.set.weight) r.reps = { value: s.reps, date: h.date, set: s };
      beat('weight', s.weight || 0, h.date, s);
      beat('reps', s.reps || 0, h.date, s);
      beat('setVolume', setVolume(s), h.date, s);
      beat('oneRM', oneRM(s), h.date, s);
    }
    beat('sessionVolume', h.volume, h.date, null);
  }
  return r;
}

// Records de poids battus par une séance, par rapport à tout ce qui la précède.
export function newRecords(session, earlier) {
  const ids = [...new Set(session.exercises.map((e) => e.exerciseId))];
  return ids.flatMap((id) => {
    const before = exerciseHistory(earlier, id);
    const now = exerciseHistory([session], id)[0];
    if (!before.length || !now) return [];
    const old = Math.max(...before.map((h) => h.weight));
    return now.weight > old
      ? [{ name: session.exercises.find((e) => e.exerciseId === id).name, weight: now.weight, old }]
      : [];
  });
}
