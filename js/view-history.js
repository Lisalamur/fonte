import { S, getSession, removeSession, updateSession } from './store.js';
import { doneSets, exVolume, monthStart, sessionSets } from './stats.js';
import { add, go, render, top } from './router.js';
import { ask, dateFull, dateLong, duration, esc, icon, kg, monthName, on, plural, time, vol } from './ui.js';
import { editSet } from './view-session.js';

add('history', {
  tab: 'history',
  html: () => {
    const months = Map.groupBy ? Map.groupBy(S.sessions, (s) => monthStart(s.startedAt)) : S.sessions.reduce((m, s) => { const k = monthStart(s.startedAt); m.set(k, [...(m.get(k) ?? []), s]); return m; }, new Map());
    return `${top('Historique')}
    ${S.sessions.length ? [...months].map(([m, list]) => `<section><h2>${monthName(m)}</h2><ul class="list">${list.map((s) => `<li><button class="row" data-act="go" data-to="session-detail" data-id="${esc(s.id)}"><span class="day"><b>${new Date(s.startedAt).getDate()}</b></span><span class="row-main"><b>${esc(s.name)}</b><small>${plural(sessionSets(s), 'série')}, ${vol(s.volume)}${s.duration ? `, ${duration(s.duration)}` : ''}</small></span>${icon('next')}</button></li>`).join('')}</ul></section>`).join('')
    : '<div class="empty"><h2>Pas encore de séance terminée</h2><p>Chaque séance que tu termines s\'enregistre ici automatiquement.</p><button class="btn primary" data-act="tab" data-to="home">Aller à l\'accueil</button></div>'}`;
  },
});

add('session-detail', {
  html: ({ id }) => {
    const s = getSession(id);
    return `${top(esc(s.name), { back: 'history', sub: `${dateLong(s.startedAt)} à ${time(s.startedAt)}` })}
    <dl class="tiles three"><div><dt>Durée</dt><dd>${s.duration ? duration(s.duration) : '–'}</dd></div><div><dt>Séries</dt><dd>${sessionSets(s)}</dd></div><div><dt>Volume</dt><dd>${vol(s.volume)}</dd></div></dl>
    ${s.exercises.map((e, ei) => `<section class="ex"><div class="ex-head"><h2>${esc(e.name)}</h2><small>${vol(exVolume(e))}</small></div><div class="sets">${doneSets(e).map((x, si) => `<button class="set past" data-act="fixSet" data-id="${esc(id)}" data-e="${ei}" data-s="${si}" aria-label="Corriger la série ${si + 1}, ${x.reps} répétitions, ${kg(x.weight)}"><span>Série ${si + 1}</span><b>${x.reps}<i>rép</i></b><small>${kg(x.weight)}</small></button>`).join('')}</div></section>`).join('')}
    <p class="hint">Une erreur de saisie ? Touche la série pour la corriger.</p>
    ${S.sessions.length > 1 ? `<button class="btn" data-act="compareThis" data-id="${esc(id)}">Comparer avec une autre séance</button>` : ''}
    <button class="btn ghost danger" data-act="delSession" data-id="${esc(id)}">Supprimer cette séance</button>`;
  },
});

on({
  fixSet: (el) => {
    const s = getSession(el.dataset.id);
    const entry = s.exercises[el.dataset.e];
    const i = +el.dataset.s;
    editSet({ entry, i, past: true, title: `${entry.name}, série ${i + 1}`, sub: `Séance du ${dateFull(s.startedAt)}`, commit: () => { updateSession(s); render(); } });
  },
  compareThis: (el) => {
    const s = getSession(el.dataset.id);
    const rest = S.sessions.filter((x) => x.id !== s.id);
    const other = rest.find((x) => x.templateId && x.templateId === s.templateId && x.startedAt < s.startedAt) ?? rest[0];
    go('stats', { mode: 'compare', a: other.id, b: s.id });
  },
  delSession: async (el) => {
    const s = getSession(el.dataset.id);
    if (!await ask('Supprimer cette séance ?', `« ${esc(s.name)} » du ${dateFull(s.startedAt)} sera effacée de l'historique et des statistiques. C'est définitif.`, [{ value: 'y', label: 'Supprimer définitivement', kind: 'danger' }])) return;
    await removeSession(s.id);
    go('history');
  },
});
