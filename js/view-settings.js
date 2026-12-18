import { S, exportData, mergeBackup, parseBackup, setSettings } from './store.js';
import { add, render, top } from './router.js';
import { $, ask, dateFull, icon, num, on, plural, restLabel, toast } from './ui.js';
import { beep, unlockSound } from './timer.js';

const STEPS = [0.5, 1, 1.25, 2, 2.5, 5];
const toggle = (key, label, sub) => `<button class="line switch" role="switch" aria-checked="${S.settings[key]}" data-act="toggle" data-key="${key}"><span>${label}<small>${sub}</small></span><i></i></button>`;
const stepper = (act, value) => `<div class="stepper"><button data-act="${act}" data-d="-1" aria-label="Moins">${icon('minus')}</button><b>${value}</b><button data-act="${act}" data-d="1" aria-label="Plus">${icon('plus')}</button></div>`;

add('settings', {
  html: () => `${top('Réglages', { back: 'home' })}
  <section><h2>Pendant la séance</h2>
    <div class="line"><span>Repos par défaut<small>Pour les exercices sans temps précis</small></span>${stepper('defRest', restLabel(S.settings.defaultRest))}</div>
    <div class="line"><span>Pas des boutons + et − du poids</span>${stepper('defStep', `${num(S.settings.weightStep)} kg`)}</div>
    ${toggle('sound', 'Son à la fin du repos', "Le mode silencieux de l'iPhone peut le couper")}
    ${toggle('wakeLock', "Garder l'écran allumé", "Tant qu'une séance est en cours")}
  </section>
  <section><h2>Sauvegarde</h2>
    <p class="lead">Tes données sont enregistrées sur ce téléphone, et nulle part ailleurs. ${S.settings.lastBackup ? `Dernière copie exportée le ${dateFull(S.settings.lastBackup)}.` : 'Aucune copie exportée pour le moment.'}</p>
    <button class="btn primary" data-act="backup">Exporter mes données</button>
    <button class="btn" data-act="restore">Restaurer une sauvegarde</button>
    <input type="file" id="file" accept=".json,application/json" hidden>
    <p class="hint">La restauration ajoute ce qui manque. Elle n'efface et n'écrase rien.</p>
  </section>
  <p class="hint" id="storage"></p>`,
  ready: async () => {
    $('#file').onchange = (e) => restore(e.target.files[0]);
    const ok = await navigator.storage?.persisted?.().catch(() => false);
    const el = $('#storage');
    if (el) el.textContent = `Fonte 1.0. ${ok ? 'Le stockage de ce téléphone est protégé contre le nettoyage automatique.' : ''}`;
  },
});

async function restore(file) {
  if (!file) return;
  $('#file').value = '';
  try {
    const data = parseBackup(await file.text());
    if (!await ask('Restaurer cette sauvegarde ?', `Elle contient ${plural(data.sessions.length, 'entraînement')}, ${plural(data.templates.length, 'séance')} et ${plural(data.exercises.length, 'exercice')}. Seul ce qui manque sera ajouté.`, [{ value: 'y', label: 'Restaurer', kind: 'primary' }])) return;
    const n = await mergeBackup(data);
    render();
    toast(n.sessions + n.templates + n.exercises ? `${plural(n.sessions, 'entraînement')}, ${plural(n.templates, 'séance')} et ${plural(n.exercises, 'exercice')} ajoutés` : 'Tout était déjà là, rien à ajouter.');
  } catch (err) {
    toast(err.message);
  }
}

on({
  defRest: (el) => { setSettings({ defaultRest: Math.min(900, Math.max(15, S.settings.defaultRest + el.dataset.d * 15)) }); render(); },
  defStep: (el) => {
    const i = Math.max(0, STEPS.indexOf(S.settings.weightStep)) + +el.dataset.d;
    setSettings({ weightStep: STEPS[Math.min(STEPS.length - 1, Math.max(0, i))] });
    render();
  },
  toggle: (el) => {
    const { key } = el.dataset;
    setSettings({ [key]: !S.settings[key] });
    if (key === 'sound' && S.settings.sound) { unlockSound(); beep(); }
    render();
  },
  restore: () => $('#file').click(),
  backup: async () => {
    const d = new Date();
    const name = `fonte-sauvegarde-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.json`;
    const file = new File([exportData()], name, { type: 'application/json' });
    try {
      if (navigator.canShare?.({ files: [file] }) && matchMedia('(pointer: coarse)').matches) await navigator.share({ files: [file] });
      else {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(file);
        a.download = name;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 60000);
      }
    } catch (err) {
      if (err.name !== 'AbortError') toast("L'export a échoué. Réessaie.");
      return;
    }
    await setSettings({ lastBackup: Date.now() });
    render();
    toast('Copie exportée');
  },
});
