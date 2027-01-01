/* =========================================================================
   GALILEA · Privacidad, cookies y datos de este dispositivo
   - La app NO usa cookies de publicidad ni de rastreo.
   - Guarda en el dispositivo: sesión, preferencias, copia para abrir sin
     internet, Mi espacio y el Estudio.
   - Los reproductores de YouTube, Spotify, SoundCloud, etc. pueden poner
     cookies de esos servicios: se pueden desactivar (los links se abren aparte).
   ========================================================================= */
(function () {
  const KEY = 'galilea-privacidad';
  const VERSION = 1;
  const read = () => { try { return JSON.parse(localStorage.getItem(KEY) || 'null') || {}; } catch (e) { return {}; } };
  const write = (v) => { try { localStorage.setItem(KEY, JSON.stringify(Object.assign(read(), v))); } catch (e) { /* nada */ } };

  const P = {
    get: read,
    accepted: () => read().v === VERSION,
    embedsAllowed: () => read().embeds !== false,
    setEmbeds(on) { write({ embeds: !!on }); },
    accept(opts = {}) { write(Object.assign({ v: VERSION, at: Date.now(), embeds: true }, opts)); },

    /** Aviso la primera vez (no bloquea: se puede seguir usando la app). */
    banner() {
      if (P.accepted() || document.querySelector('.pv-banner')) return;
      const el = document.createElement('div');
      el.className = 'pv-banner';
      el.setAttribute('role', 'dialog');
      el.setAttribute('aria-label', 'Privacidad');
      el.innerHTML = `
        <p class="small"><strong>Tu privacidad.</strong> Esta app no usa cookies de publicidad ni de rastreo. Guarda en este dispositivo tu sesión, tus preferencias y lo de Mi espacio. Los videos de YouTube o Spotify pueden usar cookies de esos servicios. <a href="#privacidad">Más información</a></p>
        <div class="pv-actions">
          <button class="btn btn--ghost btn--sm" data-pv="no-embeds">Solo lo necesario</button>
          <button class="btn btn--primary btn--sm" data-pv="ok">Aceptar</button>
        </div>`;
      el.addEventListener('click', (e) => {
        const b = e.target.closest('[data-pv]');
        if (e.target.closest('a[href="#privacidad"]')) { P.accept(); el.remove(); return; }
        if (!b) return;
        P.accept({ embeds: b.dataset.pv === 'ok' });
        el.classList.add('is-leaving');
        setTimeout(() => el.remove(), 300);
        if (b.dataset.pv !== 'ok') App.ui.toast('Listo: los videos y la música se abrirán en su propia app o pestaña.', { kind: 'info' });
      });
      document.body.appendChild(el);
    },

    /** Cuánto ocupa la app en este dispositivo (aproximado). */
    async usage() {
      try { const e = await navigator.storage.estimate(); return { used: e.usage || 0, quota: e.quota || 0 }; } catch (err) { return null; }
    },

    async clearMine() { Object.keys(localStorage).filter((k) => k.startsWith('galilea-mio-')).forEach((k) => localStorage.removeItem(k)); },
    async clearStudio() { await new Promise((r) => { try { const q = indexedDB.deleteDatabase('selah-studio'); q.onsuccess = q.onerror = q.onblocked = () => r(); } catch (e) { r(); } }); },
    async clearAI() { try { await caches.delete('galilea-ia-modelo-v1'); } catch (e) { /* nada */ } },
    async clearOffline() { try { const ks = await caches.keys(); await Promise.all(ks.filter((k) => k.startsWith('selah-galilea')).map((k) => caches.delete(k))); } catch (e) { /* nada */ } },
    /** Borra TODO lo de la app en este dispositivo (y cierra la sesión). */
    async clearAll() {
      await Promise.all([P.clearStudio(), P.clearAI(), P.clearOffline()]);
      try { localStorage.clear(); sessionStorage.clear(); } catch (e) { /* nada */ }
      try { const regs = await navigator.serviceWorker.getRegistrations(); await Promise.all(regs.map((r) => r.unregister())); } catch (e) { /* nada */ }
    }
  };
  App.privacy = P;
})();
