import { S, findByName, getExercise, library, norm, removeExercise, restFor, saveExercise } from './store.js';
import { add, render, route, top } from './router.js';
import { $, ask, closeSheet, esc, icon, kg, on, openSheet, plural, restLabel, sheetHead, toast } from './ui.js';

// Exercices courants proposés dans une bibliothèque vide : [nom, repos en secondes ou null].
const COMMON = [
  ['Squat', 150], ['Presse à cuisses', 120], ['Extensions quadriceps', null], ['Leg curl', null], ['Fentes', null],
  ['Soulevé de terre', 180], ['Soulevé de terre roumain', 120], ['Hip thrust', 120], ['Abducteurs', 60], ['Adducteurs', 60],
  ['Kickback à la poulie', 60], ['Mollets debout', 60], ['Tirage vertical', null], ['Tirage horizontal', null], ['Rowing barre', 120],
  ['Rowing haltère', null], ['Tractions', 120], ['Développé couché', 150], ['Développé incliné haltères', 120], ['Écarté à la poulie', 60],
  ['Pompes', null], ['Développé militaire', 120], ['Élévations latérales', 60], ['Oiseau', 60], ['Face pull', 60],
  ['Curl haltères', 60], ['Curl barre', 60], ['Curl marteau', 60], ['Extensions triceps à la poulie', 60], ['Dips', null],
  ['Crunch', 60], ['Gainage', 60],
];

let query = '';
const filter = (list, q) => list.filter((e) => norm(e.name).includes(norm(q)));
const meta = (e) => [plural(e.sets, 'série'), `repos ${restLabel(restFor(e.id))}`, e.weight ? kg(e.weight) : ''].filter(Boolean).join(', ');
const search = (act, value = '') => `<label class="search">${icon('search')}<input type="search" data-input="${act}" value="${esc(value)}" placeholder="Rechercher" aria-label="Rechercher un exercice" autocomplete="off" enterkeyhint="search"></label>`;
const rows = () => {
  const list = filter(library(), query);
  return list.map((e) => `<li><button class="row" data-act="editEx" data-id="${esc(e.id)}"><span class="row-main"><b>${esc(e.name)}</b><small>${meta(e)}</small></span>${icon('next')}</button></li>`).join('')
    || `<li class="empty"><p>Aucun exercice ne correspond à « ${esc(query)} ».</p><button class="btn" data-act="newEx">Le créer</button></li>`;
};

add('exercises', {
  tab: 'exercises',
  html: () => `${top('Exercices', { right: `<button class="icon-btn accent" data-act="newEx" aria-label="Créer un exercice">${icon('plus')}</button>` })}
    ${library().length ? `${search('libSearch', query)}<ul class="list" id="lib">${rows()}</ul><button class="btn ghost" data-act="common">Ajouter des exercices courants</button>`
    : `<div class="empty"><h2>Ta bibliothèque est vide</h2><p>Un exercice créé une fois est réutilisable dans toutes tes séances.</p><button class="btn primary" data-act="newEx">Créer un exercice</button><button class="btn" data-act="common">Choisir parmi les courants</button></div>`}`,
  leave: () => { query = ''; },
});

/* ---------- Fiche exercice ---------- */
let form = null;
let afterSave = null;
function openForm(ex, name = '', done = null) {
  form = { id: ex?.id, sets: ex?.sets ?? 3, rest: ex?.rest ?? null };
  afterSave = done;
  openSheet(`${sheetHead(ex ? "Modifier l'exercice" : 'Nouvel exercice')}
    <label class="input"><span>Nom</span><input id="f-name" value="${esc(ex?.name ?? name)}" placeholder="Squat" autocapitalize="sentences" autocomplete="off" enterkeyhint="done" maxlength="60"></label>
    <div class="line"><span>Séries par défaut</span><div class="stepper"><button data-act="fSets" data-d="-1" aria-label="Une série de moins">${icon('minus')}</button><b id="f-sets"></b><button data-act="fSets" data-d="1" aria-label="Une série de plus">${icon('plus')}</button></div></div>
    <div class="line"><span>Temps de repos</span><div class="stepper"><button data-act="fRest" data-d="-15" aria-label="15 secondes de moins">${icon('minus')}</button><b id="f-rest"></b><button data-act="fRest" data-d="15" aria-label="15 secondes de plus">${icon('plus')}</button></div></div>
    <label class="input"><span>Poids habituel en kg (facultatif)</span><input id="f-weight" inputmode="decimal" value="${ex?.weight == null ? '' : String(ex.weight).replace('.', ',')}" autocomplete="off" enterkeyhint="done" maxlength="6"></label>
    <label class="input"><span>Description (facultative)</span><textarea id="f-note" rows="2" maxlength="400" placeholder="Réglage du siège, prise, conseils…">${esc(ex?.note)}</textarea></label>
    <button class="btn primary" data-act="saveEx">Enregistrer</button>
    ${ex ? '<button class="btn ghost danger" data-act="delEx">Supprimer</button>' : ''}`, { id: done ? 'confirm' : 'sheet' });
  paintForm();
  if (!ex && !name) $('#f-name').focus();
}
function paintForm() {
  $('#f-sets').textContent = form.sets;
  $('#f-rest').textContent = form.rest == null ? `${restLabel(S.settings.defaultRest)} (défaut)` : restLabel(form.rest);
}

/* ---------- Choix d'exercices pour une séance ---------- */
let pick = null; // { chosen, q, done, list }
export function pickExercises(done) {
  pick = { chosen: [], q: '', done };
  openSheet(`${sheetHead('Ajouter des exercices')}${search('pickSearch')}<ul class="list pick" id="pick"></ul><button class="btn primary" data-act="pickDone" id="pick-done"></button>`, { onClose: () => $('#sheet').classList.remove('tall') });
  $('#sheet').classList.add('tall');
  paintPick();
}
function paintPick() {
  const { q, chosen } = pick;
  const mine = filter(library(), q);
  const others = filter(COMMON.map(([name]) => ({ name })), q).filter((c) => { const e = findByName(c.name); return !e || e.archived; });
  const exact = library().some((e) => norm(e.name) === norm(q));
  const mark = (id) => { const n = chosen.indexOf(id); return `<span class="box">${n < 0 ? '' : n + 1}</span>`; };
  $('#pick').innerHTML = `${q.trim() && !exact ? `<li><button class="row" data-act="pickNew"><span class="box">${icon('plus')}</span><span class="row-main"><b>Créer « ${esc(q.trim())} »</b></span></button></li>` : ''}
    ${mine.map((e) => `<li><button class="row" data-act="pickOne" data-id="${esc(e.id)}" aria-pressed="${chosen.includes(e.id)}">${mark(e.id)}<span class="row-main"><b>${esc(e.name)}</b><small>${meta(e)}</small></span></button></li>`).join('')}
    ${others.length ? `<li class="sep">Exercices courants</li>${others.map((c) => `<li><button class="row" data-act="pickCommon" data-name="${esc(c.name)}"><span class="box"></span><span class="row-main"><b>${esc(c.name)}</b></span></button></li>`).join('')}` : ''}`;
  const b = $('#pick-done');
  b.disabled = !chosen.length;
  b.textContent = chosen.length ? `Ajouter ${plural(chosen.length, 'exercice')}` : 'Choisis un exercice';
}
const addCommon = (name) => saveExercise({ name, sets: 3, rest: COMMON.find((c) => c[0] === name)[1] });

/* ---------- Ajout groupé d'exercices courants ---------- */
let bulk = null;
function paintBulk() {
  $('#pick').innerHTML = COMMON.filter(([n]) => { const e = findByName(n); return !e || e.archived; })
    .map(([n, r]) => `<li><button class="row" data-act="bulkOne" data-name="${esc(n)}" aria-pressed="${bulk.has(n)}"><span class="box">${bulk.has(n) ? icon('check') : ''}</span><span class="row-main"><b>${esc(n)}</b><small>repos ${restLabel(r ?? S.settings.defaultRest)}</small></span></button></li>`).join('') || '<li class="empty"><p>Tu as déjà tous les exercices courants.</p></li>';
  const b = $('#pick-done');
  b.disabled = !bulk.size;
  b.textContent = bulk.size ? `Ajouter ${plural(bulk.size, 'exercice')}` : 'Choisis tes exercices';
}

on({
  libSearch: (el) => { query = el.value; $('#lib').innerHTML = rows(); },
  newEx: () => openForm(null, query),
  editEx: (el) => openForm(getExercise(el.dataset.id)),
  fSets: (el) => { form.sets = Math.min(12, Math.max(1, form.sets + +el.dataset.d)); paintForm(); },
  fRest: (el) => { form.rest = Math.min(900, Math.max(15, (form.rest ?? S.settings.defaultRest) + +el.dataset.d)); paintForm(); },
  saveEx: (el) => {
    const name = $('#f-name').value.trim();
    if (!name) { toast("Donne un nom à l'exercice."); $('#f-name').focus(); return; }
    const twin = findByName(name);
    if (twin && twin.id !== form.id && !twin.archived) { toast(`« ${twin.name} » existe déjà dans ta bibliothèque.`); return; }
    const raw = $('#f-weight').value.trim().replace(',', '.');
    if (raw && !(+raw >= 0 && +raw < 1000)) { toast('Le poids doit être un nombre, par exemple 37,5.'); return; }
    const fields = { name, sets: form.sets, rest: form.rest, weight: raw ? +raw : null, note: $('#f-note').value.trim() };
    const ex = saveExercise(form.id ? { id: form.id, ...fields } : fields);
    el.closest('dialog').close();
    if (afterSave) afterSave(ex);
    else { toast('Exercice enregistré'); if (route.name === 'exercises') { query = ''; render(); } }
  },
  delEx: async () => {
    const ex = getExercise(form.id);
    const used = S.templates.filter((t) => t.items.some((i) => i.exerciseId === ex.id)).length;
    if (!await ask(`Supprimer « ${esc(ex.name)} » ?`, `${used ? `Il sera retiré de ${plural(used, 'séance')}. ` : ''}Tes performances passées restent dans l'historique et les statistiques.`, [{ value: 'y', label: "Supprimer l'exercice", kind: 'danger' }])) return;
    closeSheet();
    await removeExercise(ex.id);
    render();
  },
  pickSearch: (el) => { pick.q = el.value; paintPick(); },
  pickOne: (el) => {
    const i = pick.chosen.indexOf(el.dataset.id);
    if (i < 0) pick.chosen.push(el.dataset.id); else pick.chosen.splice(i, 1);
    paintPick();
  },
  pickCommon: (el) => { pick.chosen.push(addCommon(el.dataset.name).id); paintPick(); },
  pickNew: () => openForm(null, pick.q.trim(), (ex) => { pick.chosen.push(ex.id); pick.q = ''; $('#sheet input[type=search]').value = ''; paintPick(); }),
  pickDone: () => {
    if (bulk) {
      const names = [...bulk];
      names.forEach(addCommon);
      closeSheet();
      render();
      toast(`${plural(names.length, 'exercice ajouté', 'exercices ajoutés')}`);
      return;
    }
    const { chosen, done } = pick;
    closeSheet();
    done(chosen);
  },
  common: () => {
    bulk = new Set();
    openSheet(`${sheetHead('Exercices courants')}<ul class="list pick" id="pick"></ul><button class="btn primary" data-act="pickDone" id="pick-done"></button>`, { onClose: () => { bulk = null; $('#sheet').classList.remove('tall'); } });
    $('#sheet').classList.add('tall');
    paintBulk();
  },
  bulkOne: (el) => { const n = el.dataset.name; if (!bulk.delete(n)) bulk.add(n); paintBulk(); },
});
