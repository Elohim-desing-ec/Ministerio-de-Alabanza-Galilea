/* =========================================================================
   GALILEA · Mi espacio (personal, solo en este celular)
   Cada persona guarda sus propias cosas, sin base de datos:
   - Músicas: links (YouTube, SoundCloud, Drive, audio…) que le mandan.
   - Listados: copia de los listados de los cultos (canción, tono y link).
   Se guarda en el navegador (localStorage), separado por persona.
   ========================================================================= */
(function () {
  const U = App.utils;
  const uid = () => 'mi' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const key = () => { const me = App.model.me(); return 'galilea-mio-' + (me ? me.id : 'anon'); };
  const empty = () => ({ songs: [], lists: [] });
  const listeners = new Set();

  function load() {
    try { const d = JSON.parse(localStorage.getItem(key()) || 'null'); return d && Array.isArray(d.songs) ? Object.assign(empty(), d) : empty(); }
    catch (e) { return empty(); }
  }
  function save(d) {
    try { localStorage.setItem(key(), JSON.stringify(d)); }
    catch (e) { App.ui.toast('No hay espacio en este celular para guardar más.', { kind: 'warn' }); return false; }
    listeners.forEach((fn) => { try { fn(); } catch (err) { /* nada */ } });
    return true;
  }

  const Mine = {
    get: load,
    on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    hasSong: (url) => load().songs.some((s) => s.url === url),

    /** Guarda un link de música (si ya está, no lo repite). */
    addSong({ url, title = '' }) {
      const info = App.media.parse(url);
      if (!info) return { ok: false, msg: 'Ese link no se reconoce. Pega el link completo (https://…).' };
      const d = load();
      if (d.songs.some((s) => s.url === info.url)) return { ok: true, dup: true };
      const item = { id: uid(), url: info.url, title: title || App.media.cachedTitle(info.url) || '', at: Date.now() };
      d.songs.unshift(item);
      if (!save(d)) return { ok: false };
      if (!item.title) App.media.title(info).then((t) => { if (t) Mine.rename(item.id, t); });
      return { ok: true, item };
    },
    rename(id, title) { const d = load(); const s = d.songs.find((x) => x.id === id); if (s) { s.title = title; save(d); } },
    removeSong(id) { const d = load(); d.songs = d.songs.filter((x) => x.id !== id); save(d); },
    moveSong(id, dir) {
      const d = load(); const i = d.songs.findIndex((x) => x.id === id); const j = i + dir;
      if (i < 0 || j < 0 || j >= d.songs.length) return;
      [d.songs[i], d.songs[j]] = [d.songs[j], d.songs[i]]; save(d);
    },

    /** Guarda una copia del listado de un culto. */
    addListFromEvent(eventId) {
      const M = App.model, ev = M.event(eventId);
      if (!ev || !ev.setlist.length) return { ok: false, msg: 'Este culto todavía no tiene canciones en el listado.' };
      const linkOf = (it) => {
        const l = (ev.links || []).find((x) => x.songId === it.songId) || ((M.song(it.songId) || {}).links || [])[0];
        return it.link || (l ? l.url : '');
      };
      const items = ev.setlist.map((it) => { const s = M.song(it.songId); return { title: s ? s.title : (it.title || 'Canción'), key: it.key || (s && s.key) || '', url: linkOf(it), songId: s ? s.id : null }; });
      const d = load();
      const prev = d.lists.find((x) => x.eventId === ev.id);
      const rec = { id: prev ? prev.id : uid(), eventId: ev.id, title: ev.title, date: ev.date, time: ev.time, items, note: (ev.list && ev.list.note) || '', at: Date.now() };
      d.lists = [rec].concat(d.lists.filter((x) => x.eventId !== ev.id));
      if (!save(d)) return { ok: false };
      return { ok: true, updated: !!prev };
    },
    removeList(id) { const d = load(); d.lists = d.lists.filter((x) => x.id !== id); save(d); }
  };
  App.mine = Mine;

  // Botones "Guardar" en cualquier pantalla: [data-save-link] y [data-save-list]
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-save-link]');
    if (b) {
      e.preventDefault(); e.stopPropagation();
      const r = Mine.addSong({ url: b.dataset.saveLink, title: b.dataset.saveTitle || '' });
      if (r.ok) { b.classList.add('is-saved'); App.ui.toast(r.dup ? 'Ya estaba en Mi espacio.' : 'Guardada en Mi espacio.', { action: { label: 'Ver', onClick: () => App.router.go('mio') } }); }
      else if (r.msg) App.ui.toast(r.msg, { kind: 'warn' });
      return;
    }
    const l = e.target.closest('[data-save-list]');
    if (l) {
      e.preventDefault(); e.stopPropagation();
      const r = Mine.addListFromEvent(l.dataset.saveList);
      if (r.ok) App.ui.toast(r.updated ? 'Listado actualizado en Mi espacio.' : 'Listado guardado en Mi espacio.', { action: { label: 'Ver', onClick: () => App.router.go('mio') } });
      else if (r.msg) App.ui.toast(r.msg, { kind: 'warn' });
    }
  }, true);
})();
