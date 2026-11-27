/* SGC Repère Fiscal — outils communs : échappement, stockage IndexedDB, fenêtres, messages. */
(function (root) {
  'use strict';

  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // Seuls les liens https:// sont rendus cliquables.
  const safeUrl = u => (/^https:\/\/[^\s"'<>]+$/i.test(String(u || '')) ? String(u) : null);
  const pad = n => String(n).padStart(2, '0');
  const todayISO = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };

  const MF = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 3, maximumFractionDigits: 3, useGrouping: 'always' });
  const money = n => MF.format(n).replace(/[  ]/g, ' ') + ' DT';
  const WD = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
  const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  function dateFR(isoStr, withWeekday) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoStr || '');
    if (!m) return '';
    const base = `${m[3]}/${m[2]}/${m[1]}`;
    if (!withWeekday) return base;
    const w = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).getUTCDay();
    return `${WD[w]} ${base}`;
  }
  const greet = (d = new Date()) => (d.getHours() >= 5 && d.getHours() < 17 ? 'Bonjour' : 'Bonsoir');

  /* Stockage : IndexedDB avec miroir mémoire. Jamais localStorage pour les données (casier partagé de 5 Mo). */
  const STO = (() => {
    const mem = new Map();
    let db = null;
    const NAME = 'sgc-reperefiscal-v1', ST = 'kv';
    const open = () => new Promise(res => {
      try {
        const r = indexedDB.open(NAME, 1);
        r.onupgradeneeded = () => r.result.createObjectStore(ST);
        r.onsuccess = () => res(r.result);
        r.onerror = () => res(null);
        r.onblocked = () => res(null);
      } catch (e) { res(null); }
    });
    return {
      async init() {
        db = await open();
        if (!db) return false;
        await new Promise(res => {
          try {
            const rq = db.transaction(ST, 'readonly').objectStore(ST).openCursor();
            rq.onsuccess = () => { const c = rq.result; if (c) { mem.set(c.key, c.value); c.continue(); } else res(); };
            rq.onerror = () => res();
          } catch (e) { res(); }
        });
        try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) { /* facultatif */ }
        return true;
      },
      persistent: () => !!db,
      get: (k, d) => (mem.has(k) ? mem.get(k) : d),
      set(k, v) {
        mem.set(k, v);
        if (!db) return Promise.resolve(false);
        return new Promise(res => {
          try {
            const tx = db.transaction(ST, 'readwrite');
            tx.objectStore(ST).put(v, k);
            tx.oncomplete = () => res(true);
            tx.onerror = tx.onabort = () => res(false);
          } catch (e) { res(false); }
        });
      },
      remove(k) {
        mem.delete(k);
        if (!db) return Promise.resolve(false);
        return new Promise(res => {
          try {
            const tx = db.transaction(ST, 'readwrite');
            tx.objectStore(ST).delete(k);
            tx.oncomplete = () => res(true);
            tx.onerror = tx.onabort = () => res(false);
          } catch (e) { res(false); }
        });
      },
      async clear() { mem.clear(); if (!db) return; await new Promise(res => { try { const tx = db.transaction(ST, 'readwrite'); tx.objectStore(ST).clear(); tx.oncomplete = tx.onerror = tx.onabort = () => res(); } catch (e) { res(); } }); }
    };
  })();

  function toast(msg, err) {
    const box = document.getElementById('toast');
    if (!box) return;
    const d = document.createElement('div');
    if (err) d.className = 'err';
    d.textContent = msg;
    box.appendChild(d);
    setTimeout(() => d.remove(), err ? 6000 : 3200);
  }

  root.SGCCore = { esc, safeUrl, pad, todayISO, money, dateFR, greet, STO, toast, WD, MONTHS };
})(typeof self !== 'undefined' ? self : this);
