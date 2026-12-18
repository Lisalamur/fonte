import { S, duplicateTemplate, getExercise, getTemplate, newTemplate, removeTemplate, reorderTemplates, restFor, saveTemplate } from './store.js';
import { add, go, render, route, top } from './router.js';
import { $, ask, esc, icon, on, plural, restLabel, sortable, toast } from './ui.js';
import { grouped } from './view-home.js';
import { pickExercises } from './view-exercises.js';

add('programs', {
  tab: 'programs',
  html: () => `${top('Programmes', { right: `<button class="icon-btn accent" data-act="newTemplate" aria-label="Créer une séance">${icon('plus')}</button>` })}
    ${S.templates.length ? grouped(S.templates).map(([g, list]) => `<section>${g ? `<h2>${esc(g)}</h2>` : ''}<ul class="list sort">${list.map((t) => `<li data-id="${esc(t.id)}"><button class="handle" data-drag aria-label="Déplacer ${esc(t.name)}">${icon('drag')}</button><button class="row" data-act="go" data-to="template" data-id="${esc(t.id)}"><span class="row-main"><b>${esc(t.name || 'Séance sans nom')}</b><small>${t.items.length ? esc(t.items.map((i) => getExercise(i.exerciseId)?.name).filter(Boolean).join(', ')) : 'Aucun exercice'}</small></span></button><button class="icon-btn" data-act="dupTemplate" data-id="${esc(t.id)}" aria-label="Dupliquer ${esc(t.name)}">${icon('copy')}</button></li>`).join('')}</ul></section>`).join('')
    : `<div class="empty"><h2>Aucune séance pour l'instant</h2><p>Une séance regroupe tes exercices dans l'ordre : jambes, fessiers, dos et biceps…</p><button class="btn primary" data-act="newTemplate">Créer une séance</button></div>`}`,
  ready: () => document.querySelectorAll('.sort').forEach((ul) => sortable(ul, () => reorderTemplates([...document.querySelectorAll('.sort > li')].map((li) => li.dataset.id)))),
});

let draft = null; // séance en création, enregistrée dès la première saisie
const current = () => getTemplate(route.params.id) ?? draft;
const groups = () => [...new Set(S.templates.map((t) => t.group?.trim()).filter(Boolean))];

add('template', {
  html: () => {
    const t = current();
    return `${top('Modifier la séance', { back: 'programs' })}
    <label class="input"><span>Nom de la séance</span><input data-input="tplName" value="${esc(t.name)}" placeholder="Jambes" autocapitalize="sentences" autocomplete="off" enterkeyhint="done" maxlength="60"></label>
    <label class="input"><span>Programme (facultatif)</span><input data-input="tplGroup" value="${esc(t.group)}" placeholder="Pour regrouper plusieurs séances" list="groups" autocomplete="off" enterkeyhint="done" maxlength="60"></label>
    <datalist id="groups">${groups().map((g) => `<option value="${esc(g)}">`).join('')}</datalist>
    <h2>Exercices</h2>
    <ul class="list sort" id="items">${t.items.map((it, i) => {
      const ex = getExercise(it.exerciseId);
      return `<li data-id="${i}"><button class="handle" data-drag aria-label="Déplacer ${esc(ex?.name)}">${icon('drag')}</button><span class="row-main"><b>${esc(ex?.name)}</b><small>Repos ${restLabel(restFor(it.exerciseId))}</small></span>
      <div class="stepper"><button data-act="tplSets" data-i="${i}" data-d="-1" aria-label="Une série de moins">${icon('minus')}</button><b>${plural(it.sets, 'série')}</b><button data-act="tplSets" data-i="${i}" data-d="1" aria-label="Une série de plus">${icon('plus')}</button></div>
      <button class="icon-btn" data-act="tplRemove" data-i="${i}" aria-label="Retirer ${esc(ex?.name)}">${icon('close')}</button></li>`;
    }).join('')}</ul>
    <button class="btn" data-act="tplAdd">${icon('plus')}Ajouter des exercices</button>
    <div class="foot"><button class="btn primary" data-act="tplDone">C'est prêt</button>
    <div class="pair"><button class="btn ghost" data-act="dupTemplate" data-id="${esc(t.id)}">Dupliquer</button><button class="btn ghost danger" data-act="tplDelete">Supprimer</button></div></div>`;
  },
  ready: () => sortable($('#items'), (order) => {
    const t = current();
    t.items = order.map((i) => t.items[i]);
    saveTemplate(t);
    render();
  }),
  leave: () => {
    const t = current();
    if (t && getTemplate(t.id) && !t.name.trim()) {
      if (!t.items.length) removeTemplate(t.id);
      else { t.name = 'Séance sans nom'; saveTemplate(t); }
    }
    draft = null;
  },
});

const edit = (fn) => { const t = current(); fn(t); saveTemplate(t); };
on({
  newTemplate: () => { draft = newTemplate(); go('template', { id: draft.id }); $('[data-input=tplName]').focus(); },
  tplName: (el) => edit((t) => { t.name = el.value; }),
  tplGroup: (el) => edit((t) => { t.group = el.value; }),
  tplSets: (el) => { edit((t) => { const it = t.items[el.dataset.i]; it.sets = Math.min(12, Math.max(1, it.sets + +el.dataset.d)); }); render(); },
  tplRemove: (el) => {
    const t = current();
    const i = +el.dataset.i;
    const [gone] = t.items.splice(i, 1);
    saveTemplate(t);
    render();
    toast('Exercice retiré de la séance', () => { t.items.splice(i, 0, gone); saveTemplate(t); render(); });
  },
  tplAdd: () => pickExercises((ids) => {
    edit((t) => t.items.push(...ids.map((id) => ({ exerciseId: id, sets: getExercise(id).sets }))));
    render();
  }),
  tplDone: () => go('programs'),
  dupTemplate: (el) => {
    if (!getTemplate(el.dataset.id)) return;
    duplicateTemplate(el.dataset.id);
    if (route.name === 'programs') render(); else go('programs');
    toast('Séance dupliquée');
  },
  tplDelete: async () => {
    const t = current();
    if (getTemplate(t.id) && !await ask(`Supprimer « ${esc(t.name || 'cette séance')} » ?`, 'Les entraînements déjà enregistrés restent dans ton historique.', [{ value: 'y', label: 'Supprimer la séance', kind: 'danger' }])) return;
    await removeTemplate(t.id);
    go('programs');
  },
});
