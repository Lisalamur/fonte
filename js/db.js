// Accès à IndexedDB, la base de données du téléphone.
const NAME = 'fonte';
const STORES = ['exercises', 'templates', 'sessions', 'meta'];
let opening = null;

function open() {
  opening ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(NAME, 1);
    req.onupgradeneeded = () => {
      for (const s of STORES) {
        if (!req.result.objectStoreNames.contains(s)) {
          req.result.createObjectStore(s, { keyPath: s === 'meta' ? 'key' : 'id' });
        }
      }
    };
    req.onsuccess = () => {
      // iOS peut couper la base quand l'app reste longtemps en arrière-plan : on la rouvrira.
      req.result.onclose = () => { opening = null; };
      req.result.onversionchange = () => { req.result.close(); opening = null; };
      resolve(req.result);
    };
    req.onerror = () => { opening = null; reject(req.error); };
  });
  return opening;
}

async function attempt(fn) {
  try {
    return await fn(await open());
  } catch {
    opening = null;
    return fn(await open());
  }
}

export const getAll = (store) => attempt((db) => new Promise((resolve, reject) => {
  const req = db.transaction(store).objectStore(store).getAll();
  req.onsuccess = () => resolve(req.result);
  req.onerror = () => reject(req.error);
}));

// Applique plusieurs écritures en une seule transaction : toutes réussissent, ou aucune.
// ops : [{ store, put: objet } | { store, del: clé }]
export const write = (ops) => attempt((db) => new Promise((resolve, reject) => {
  const tx = db.transaction([...new Set(ops.map((o) => o.store))], 'readwrite');
  for (const o of ops) {
    const s = tx.objectStore(o.store);
    if ('put' in o) s.put(o.put); else s.delete(o.del);
  }
  tx.oncomplete = () => resolve();
  tx.onerror = () => reject(tx.error);
  tx.onabort = () => reject(tx.error);
}));
