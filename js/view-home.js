import { S, startSession, getTemplate } from './store.js';
import { weekStart } from './stats.js';
import { add, go, top } from './router.js';
import { ago, ask, dateLong, esc, icon, on, plural } from './ui.js';
import { unlockSound } from './timer.js';

const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent);
const installed = navigator.standalone || matchMedia('(display-mode: standalone)').matches;

export const grouped = (templates) => {
  const groups = new Map();
  for (const t of templates) {
    const g = t.group?.trim() || '';
    if (!groups.has(g)) groups.set(g, []);
    groups.get(g).push(t);
  }
  return [...groups].sort((a, b) => (a[0] === '') - (b[0] === ''));
};

function week() {
  const start = new Date(weekStart(Date.now()));
  const today = new Date().toDateString();
  return `<ol class="week" aria-label="Séances de la semaine">${[...'LMMJVSD'].map((l, i) => {
    const d = new Date(start);
    d.setDate(d.getDate() + i);
    const did = S.sessions.some((s) => new Date(s.startedAt).toDateString() === d.toDateString());
    return `<li class="${did ? 'did' : ''}${d.toDateString() === today ? ' today' : ''}"${did ? ' aria-label="Séance faite"' : ''}><span>${l}</span><b>${d.getDate()}</b></li>`;
  }).join('')}</ol>`;
}

function backupNotice() {
  const last = S.settings.lastBackup;
  const since = S.sessions.filter((s) => !last || s.endedAt > last).length;
  if (since < 8) return '';
  return `<button class="notice" data-act="go" data-to="settings">${plural(since, 'séance')} depuis ta dernière sauvegarde. Exporte une copie dans Fichiers.${icon('next')}</button>`;
}

const card = (t) => {
  const last = S.sessions.find((s) => s.templateId === t.id);
  return `<li><button class="start" data-act="start" data-id="${esc(t.id)}"><span class="row-main"><b>${esc(t.name || 'Séance sans nom')}</b><small>${plural(t.items.length, 'exercice')}${last ? `, faite ${ago(last.startedAt)}` : ''}</small></span><span class="go">${icon('play')}</span></button></li>`;
};

add('home', {
  tab: 'home',
  html: () => {
    const groups = grouped(S.templates);
    const named = groups.some(([g]) => g);
    return `${top(dateLong(Date.now()), { right: `<button class="icon-btn" data-act="go" data-to="settings" aria-label="Réglages et sauvegarde">${icon('gear')}</button>` })}
    ${isIOS && !installed ? '<p class="notice">Avant de commencer, ajoute Fonte à ton écran d\'accueil : bouton Partager, puis « Sur l\'écran d\'accueil ». Les données saisies ici dans Safari ne suivront pas dans l\'application installée.</p>' : ''}
    ${week()}
    ${backupNotice()}
    ${S.templates.length ? groups.map(([g, list]) => `<section><h2>${esc(g || (named ? 'Autres séances' : 'Mes séances'))}</h2><ul class="list">${list.map(card).join('')}</ul></section>`).join('')
    : `<div class="empty"><h2>Crée ta première séance</h2><p>Donne-lui un nom, ajoute tes exercices, et elle sera prête à lancer d'ici à chaque entraînement.</p><button class="btn primary" data-act="newTemplate">Créer une séance</button></div>`}
    <button class="btn ghost" data-act="startFree">Démarrer une séance libre</button>`;
  },
});

async function begin(template) {
  if (S.active) {
    const v = await ask('Une séance est déjà en cours', `Termine ou abandonne « ${esc(S.active.name)} » avant d'en commencer une autre.`, [{ value: 'resume', label: 'Reprendre la séance en cours', kind: 'primary' }]);
    if (v) go('session');
    return;
  }
  unlockSound();
  startSession(template);
  go('session');
}
on({
  start: (el) => {
    const t = getTemplate(el.dataset.id);
    if (!t.items.length && !S.active) go('template', { id: t.id });
    else begin(t);
  },
  startFree: () => begin(null),
});
