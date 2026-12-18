import { S, getExercise, getSession } from './store.js';
import { buckets, doneSets, exVolume, exerciseHistory, general, records, sessionVolume } from './stats.js';
import { add, render, route, top } from './router.js';
import { dateFull, dateShort, duration, esc, kg, monthName, monthShort, num, on, plural, setText, vol } from './ui.js';
import { barChart, lineChart } from './charts.js';

const ui = { mode: 'general', unit: 'week', what: 'count', ex: null, metric: 'weight', span: 'all', a: null, b: null };
const seg = (key, options, label) => `<div class="seg" role="group" aria-label="${label}">${options.map(([v, l]) => `<button data-act="seg" data-key="${key}" data-v="${v}" aria-pressed="${ui[key] === v}">${l}</button>`).join('')}</div>`;
const tile = (label, value, sub = '') => `<div><dt>${label}</dt><dd>${value}</dd>${sub ? `<small>${sub}</small>` : ''}</div>`;

// Exercices réellement pratiqués, avec leur nom actuel.
function practiced() {
  const names = new Map();
  for (const s of S.sessions) for (const e of s.exercises) if (doneSets(e).length && !names.has(e.exerciseId)) names.set(e.exerciseId, getExercise(e.exerciseId)?.name ?? e.name);
  return [...names].sort((a, b) => a[1].localeCompare(b[1], 'fr'));
}

function generalView() {
  const g = general(S.sessions);
  const data = buckets(S.sessions, ui.unit, ui.unit === 'week' ? 12 : 12);
  const count = ui.what === 'count';
  const points = data.map((b) => {
    const when = ui.unit === 'week' ? `Semaine du ${dateShort(b.start)}` : monthName(b.start);
    const text = count ? plural(b.count, 'séance') : vol(b.volume);
    return { value: count ? b.count : b.volume, label: ui.unit === 'week' ? dateShort(b.start) : monthShort(b.start), text: `${when} : ${text}`, when, v: text };
  });
  const best = practiced().map(([id, name]) => ({ id, name, r: records(exerciseHistory(S.sessions, id)) }));
  return `<dl class="tiles">${tile('Séances', g.total)}${tile('Cette semaine', g.week, `${num(+g.perWeek.toFixed(1))} en moyenne`)}${tile('Ce mois-ci', g.month)}${tile('Séries', num(g.sets))}${tile('Volume total', vol(g.volume))}${tile('Durée moyenne', g.avgDuration ? duration(g.avgDuration) : '–')}</dl>
  <section><h2>${count ? 'Séances' : 'Volume'} par ${ui.unit === 'week' ? 'semaine' : 'mois'}</h2>
  <div class="filters">${seg('what', [['count', 'Séances'], ['volume', 'Volume']], 'Mesure')}${seg('unit', [['week', 'Semaines'], ['month', 'Mois']], 'Période')}</div>
  ${barChart(points, `${count ? 'Séances' : 'Volume'} par ${ui.unit === 'week' ? 'semaine' : 'mois'}`, { whole: count })}
  <details><summary>Voir en tableau</summary><table><tbody>${[...points].reverse().map((p) => `<tr><th scope="row">${p.when}</th><td>${p.v}</td></tr>`).join('')}</tbody></table></details></section>
  <section><h2>Records personnels</h2><ul class="list">${best.map(({ id, name, r }) => `<li><button class="row" data-act="statEx" data-id="${esc(id)}"><span class="row-main"><b>${esc(name)}</b><small>${r.weight ? dateFull(r.weight.date) : dateFull(r.reps.date)}</small></span><span class="end">${r.weight ? setText(r.weight.set) : `${r.reps.value} rép`}</span></button></li>`).join('')}</ul></section>`;
}

const METRICS = { weight: ['Poids', 'Poids le plus lourd', kg], reps: ['Répétitions', 'Répétitions au total', (v) => `${num(v)} rép`], volume: ['Volume', 'Volume soulevé', vol] };
function exerciseView() {
  const list = practiced();
  if (!list.some(([id]) => id === ui.ex)) ui.ex = S.sessions[0].exercises[0]?.exerciseId ?? list[0][0];
  const all = exerciseHistory(S.sessions, ui.ex);
  const limit = new Date();
  if (ui.span === '3') limit.setMonth(limit.getMonth() - 3); else limit.setFullYear(limit.getFullYear() - 1);
  const h = ui.span === 'all' ? all : all.filter((x) => x.date >= limit.getTime());
  const r = records(all);
  const [, title, f] = METRICS[ui.metric];
  const rec = (label, x, text) => (x ? `<li><span>${label}</span><b>${text}</b><small>${dateFull(x.date)}</small></li>` : '');
  return `<label class="select"><span class="vh">Exercice</span><select data-input="statPick">${list.map(([id, n]) => `<option value="${esc(id)}"${id === ui.ex ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select></label>
  <section><h2>${title}</h2>${seg('metric', Object.entries(METRICS).map(([k, m]) => [k, m[0]]), 'Mesure')}${seg('span', [['3', '3 mois'], ['12', '1 an'], ['all', 'Tout']], 'Période')}
  ${h.length ? lineChart(h.map((x) => ({ date: x.date, value: x[ui.metric], label: dateShort(x.date), text: `${dateFull(x.date)} : ${f(x[ui.metric])}` })), `${title}, évolution`) : '<p class="empty">Aucune séance sur cette période.</p>'}
  ${h.length === 1 ? '<p class="hint">La courbe se dessinera à partir de la deuxième séance.</p>' : ''}</section>
  <section><h2>Records personnels</h2><ul class="plain">
  ${rec('Poids le plus lourd', r.weight, r.weight && setText(r.weight.set))}
  ${rec('Plus de répétitions', r.reps, r.reps && setText(r.reps.set))}
  ${rec('Meilleure série en volume', r.setVolume, r.setVolume && setText(r.setVolume.set))}
  ${rec('Meilleure séance en volume', r.sessionVolume, r.sessionVolume && vol(r.sessionVolume.value))}
  ${rec('Maximum estimé sur 1 rép', r.oneRM, r.oneRM && kg(Math.round(r.oneRM.value * 2) / 2))}</ul></section>
  <section><h2>Historique de progression</h2><ul class="plain">${[...all].reverse().map((x) => `<li class="hist"><span>${dateFull(x.date)}</span><b>${x.sets.map(setText).join(', ')}</b></li>`).join('')}</ul></section>`;
}

function compareView() {
  if (S.sessions.length < 2) return '<div class="empty"><h2>Il faut deux séances</h2><p>Termine une deuxième séance pour pouvoir les comparer.</p></div>';
  if (!getSession(ui.b)) ui.b = S.sessions[0].id;
  if (!getSession(ui.a) || ui.a === ui.b) {
    const b = getSession(ui.b);
    const rest = S.sessions.filter((s) => s.id !== b.id);
    ui.a = (rest.find((s) => s.templateId && s.templateId === b.templateId) ?? rest[0]).id;
  }
  const [a, b] = [getSession(ui.a), getSession(ui.b)];
  const sel = (key, label) => `<label class="select"><span>${label}</span><select data-input="statCompare" data-key="${key}">${S.sessions.map((s) => `<option value="${esc(s.id)}"${s.id === ui[key] ? ' selected' : ''}>${dateShort(s.startedAt)}, ${esc(s.name)}</option>`).join('')}</select></label>`;
  const ids = [...new Set([...b.exercises, ...a.exercises].map((e) => e.exerciseId))];
  const diff = (x, y) => { const d = y - x; return d ? `${d > 0 ? '+' : '−'}${vol(Math.abs(d))}` : 'identique'; };
  const col = (e) => (e ? doneSets(e).map((s) => `<li>${setText(s)}</li>`).join('') : '<li class="none">Pas fait</li>');
  return `<div class="pair">${sel('a', 'Séance A')}${sel('b', 'Séance B')}</div>
  <div class="cmp"><div class="cmp-head"><h2>Volume total</h2><b>${diff(sessionVolume(a), sessionVolume(b))}</b></div><div class="cmp-cols"><ul><li>${vol(sessionVolume(a))}</li></ul><ul><li>${vol(sessionVolume(b))}</li></ul></div></div>
  ${ids.map((id) => {
    const [ea, eb] = [a, b].map((s) => { const all = s.exercises.filter((e) => e.exerciseId === id); return all.length ? { name: all[0].name, sets: all.flatMap((e) => e.sets) } : null; });
    return `<div class="cmp"><div class="cmp-head"><h2>${esc((eb ?? ea).name)}</h2>${ea && eb ? `<b>${diff(exVolume(ea), exVolume(eb))}</b>` : ''}</div><div class="cmp-cols"><ul>${col(ea)}</ul><ul>${col(eb)}</ul></div></div>`;
  }).join('')}`;
}

add('stats', {
  tab: 'stats',
  html: (p) => {
    if (p.mode) { Object.assign(ui, p); route.params = {}; }
    if (!S.sessions.length) return `${top('Statistiques')}<div class="empty"><h2>Rien à afficher pour l'instant</h2><p>Tes statistiques se calculent à partir des séances que tu termines. La première suffit pour commencer.</p></div>`;
    return `${top('Statistiques')}${seg('mode', [['general', 'Général'], ['exercise', 'Exercice'], ['compare', 'Comparer']], 'Vue')}${{ general: generalView, exercise: exerciseView, compare: compareView }[ui.mode]()}`;
  },
});
on({
  seg: (el) => { ui[el.dataset.key] = el.dataset.v; render(); },
  statEx: (el) => { ui.mode = 'exercise'; ui.ex = el.dataset.id; render(); document.getElementById('view').scrollTop = 0; },
  statPick: (el) => { ui.ex = el.value; render(); },
  statCompare: (el) => {
    const other = el.dataset.key === 'a' ? 'b' : 'a';
    if (el.value === ui[other]) ui[other] = ui[el.dataset.key]; // même séance des deux côtés : on échange
    ui[el.dataset.key] = el.value;
    render();
  },
});
