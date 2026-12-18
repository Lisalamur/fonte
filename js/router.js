// Passage d'un écran à l'autre. Chaque écran fournit { html(), ready?(), leave?(), tab }.
import { $, icon, on } from './ui.js';

export const views = {};
export const route = { name: 'home', params: {} };
export const add = (name, view) => { views[name] = view; };

const TABS = [
  ['home', 'Accueil', 'home'],
  ['programs', 'Programmes', 'list'],
  ['exercises', 'Exercices', 'bell'],
  ['history', 'Historique', 'past'],
  ['stats', 'Statistiques', 'stats'],
];

let afterRender = () => {};
export const onRender = (fn) => { afterRender = fn; };

export function render() {
  const main = $('#view');
  const view = views[route.name];
  main.innerHTML = view.html(route.params);
  const tabs = $('#tabs');
  tabs.hidden = !view.tab;
  tabs.innerHTML = TABS.map(([name, label, ic]) => `<button data-act="tab" data-to="${name}"${view.tab === name ? ' aria-current="page"' : ''}>${icon(ic)}<span>${label}</span></button>`).join('');
  document.body.dataset.view = route.name;
  view.ready?.(route.params);
  afterRender();
}

export function go(name, params = {}) {
  views[route.name].leave?.(route.params);
  $('#toast').classList.remove('on');
  Object.assign(route, { name, params });
  render();
  $('#view').scrollTop = 0;
}
on({
  tab: (el) => go(el.dataset.to),
  go: (el) => go(el.dataset.to, el.dataset.id ? { id: el.dataset.id } : {}),
});

export const top = (title, { back, right = '', sub = '' } = {}) => `<header class="top">${
  back ? `<button class="icon-btn" data-act="go" data-to="${back}" aria-label="Retour">${icon('back')}</button>` : ''
}<div class="top-title"><h1>${title}</h1>${sub ? `<p>${sub}</p>` : ''}</div>${right}</header>`;
