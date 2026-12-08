/* =========================================================================
   SELAH · Vista: Canciones (repertorio)
   ========================================================================= */
(function () {
  const U = App.utils, M = App.model, ui = App.ui, I = App.icon, esc = U.esc;

  const vs = App.viewState.songs = { q: '', tempo: 'all', tag: 'all', sort: 'az', pending: false, build: '' };

  /** Culto cuyo listado se está armando desde aquí (si la persona puede). */
  const buildEvent = () => { const ev = vs.build ? M.event(vs.build) : null; return ev && M.canEditSetlist(ev) ? ev : null; };

  function filteredSongs() {
    const q = U.normalize(vs.q);
    let list = M.songs().filter((s) =>
      (!vs.pending || s.status === 'pendiente') &&
      (vs.tempo === 'all' || s.tempo === vs.tempo) &&
      (vs.tag === 'all' || (s.tags || []).includes(vs.tag)) &&
      (!q || U.normalize(`${s.title} ${s.artist} ${(s.tags || []).join(' ')} ${s.key}`).includes(q)));
    if (vs.sort === 'az') list = list.sort((a, b) => a.title.localeCompare(b.title));
    if (vs.sort === 'uso') list = list.sort((a, b) => M.songUseCount(b.id) - M.songUseCount(a.id));
    if (vs.sort === 'reciente') list = list.sort((a, b) => (M.songLastUsed(b.id) || '').localeCompare(M.songLastUsed(a.id) || ''));
    if (vs.sort === 'bpm') list = list.sort((a, b) => b.bpm - a.bpm);
    return list;
  }

  function rows() {
    if (!M.songs().length) {
      return ui.empty({
        icon: 'music', title: 'Tu repertorio está vacío',
        text: 'Sube los PDF de LaCuerda.net y la app lee la letra, los acordes y el tono por ti.',
        action: M.isLeader() ? `<div class="row" style="justify-content:center"><button class="btn btn--primary" data-act="import">${I('arrow-up', 16)} Importar PDF</button><button class="btn btn--ghost" data-act="new">${I('plus', 16)} Escribir una</button></div>`
          : M.canWriteSongs() ? `<div class="row" style="justify-content:center"><button class="btn btn--primary" data-act="submit">${I('plus', 16)} Enviar una canción</button></div>` : ''
      });
    }
    const list = filteredSongs();
    if (!list.length) return ui.empty({ icon: 'search', title: 'No encontramos canciones', text: 'Prueba con otra palabra o quita los filtros.' });
    const notation = App.store.state.prefs.notation;
    const bev = buildEvent();
    const inSet = new Set(bev ? bev.setlist.map((it) => it.songId) : []);
    return `
      <div class="card song-table ${bev ? 'is-build' : ''}" role="table" aria-label="Repertorio">
        <div class="song-tr song-th" role="row">
          <span role="columnheader">Canción</span><span role="columnheader">Tono</span><span role="columnheader">BPM</span><span role="columnheader">Temas</span><span role="columnheader">Última vez</span>${bev ? '<span role="columnheader">Listado</span>' : ''}
        </div>
        ${list.map((s) => {
          const last = M.songLastUsed(s.id);
          const tag = bev ? 'div' : 'a';
          const name = `<span class="strong truncate">${esc(s.title)}</span>`;
          return `
          <${tag} class="song-tr" role="row" ${bev ? '' : `href="#cancion-${esc(s.id)}"`}>
            <span class="song-name" role="cell">${bev ? `<a href="#cancion-${esc(s.id)}">${name}</a>` : name}<span class="xsmall faint truncate">${esc(s.artist || '')}${s.status === 'pendiente' ? ' · <span class="warn-text">Pendiente de acordes</span>' : ''}${s.stems && s.stems.files ? ' · <span class="song-stems">Pistas IA</span>' : ''}</span></span>
            <span role="cell">${ui.keyBadge(s.key)}</span>
            <span role="cell" class="mono small">${s.bpm || '—'} <span class="faint">· ${esc(M.tempoLabel(s.tempo))}</span></span>
            <span role="cell" class="song-tags">${(s.tags || []).slice(0, 3).map((t) => `<span class="tag">${esc(t)}</span>`).join('')}</span>
            <span role="cell" class="small muted song-last">${last ? U.relDay(last) : 'Nunca'}${M.isLeader() && !bev ? `<button class="song-del" data-del="${esc(s.id)}" aria-label="Eliminar ${esc(s.title)}" title="Eliminar">${I('trash', 15)}<span>Eliminar</span></button>` : ''}</span>
            ${bev ? `<span role="cell" class="song-build-cell">${inSet.has(s.id)
              ? `<button class="btn btn--ghost btn--sm" data-unadd="${esc(s.id)}">${I('check', 14)} En el listado</button>`
              : `<button class="btn btn--soft btn--sm" data-add="${esc(s.id)}">${I('plus', 14)} Agregar</button>`}</span>` : ''}
          </${tag}>`;
        }).join('')}
      </div>
      <p class="xsmall faint">${U.plural(list.length, 'canción', 'canciones')} · Tonalidades en notación ${notation === 'latino' ? 'latina (Do Re Mi)' : 'americana (C D E)'}.</p>`;
  }

  App.views.canciones = {
    title: 'Canciones',
    render(root) {
      const leader = M.isLeader();
      const tags = M.allTags();
      const buildable = M.setlistEvents();
      const bev = buildEvent();
      const pendingN = M.pendingSongs().length;
      root.innerHTML = `
        <div class="view view--songs">
          <header class="view-head">
            <div class="titles">
              <span class="eyebrow">Repertorio</span>
              <h1 class="view-title">Canciones</h1>
              <p class="muted">${U.plural(M.songs().length, 'canción', 'canciones')} con acordes, tonalidad y arreglo.</p>
            </div>
            <div class="view-actions">
              ${leader ? `<button class="btn btn--ghost" data-act="new">${I('plus', 16)} Nueva canción</button><button class="btn btn--primary" data-act="import">${I('arrow-up', 16)} Importar PDF</button>`
                : M.canWriteSongs() ? `<button class="btn btn--primary" data-act="submit">${I('plus', 16)} Enviar canción</button>` : ''}
            </div>
          </header>

          ${leader && pendingN ? `<button class="notice notice--warn notice--btn" data-act="pending">${I('guitar', 16)}<span><strong>${U.plural(pendingN, 'canción espera', 'canciones esperan')} tus acordes.</strong> ${vs.pending ? 'Toca para ver todas.' : 'Toca para verlas.'}</span></button>` : ''}

          ${buildable.length ? `<section class="build-bar ${bev ? 'is-on' : ''}">
            <div class="build-bar-main">
              <span class="build-bar-icon">${I('list', 18)}</span>
              <div class="grow"><label class="field-label" for="song-build">Armar el listado de</label>
                <select class="select" id="song-build"><option value="">Elige un culto…</option>${buildable.map((e) => `<option value="${esc(e.id)}" ${bev && bev.id === e.id ? 'selected' : ''}>${esc(e.title)} · ${U.fmtDate(e.date, 'short')} · ${U.fmtTime(e.time)}</option>`).join('')}</select></div>
            </div>
            ${bev ? `<div class="build-bar-sum"><span class="small"><strong>${U.plural(bev.setlist.length, 'canción', 'canciones')}</strong> en el listado. Busca por nombre y toca <em>Agregar</em>.</span>
              <div class="row"><a class="btn btn--ghost btn--sm" href="#evento-${esc(bev.id)}">Ver el culto</a>${bev.setlist.length ? `<button class="btn btn--primary btn--sm" data-listado="${esc(bev.id)}">${I('send', 14)} ${bev.list ? 'Reenviar listado' : 'Enviar listado'}</button>` : ''}</div></div>` : ''}
          </section>` : ''}

          <div class="songs-filters">
            <div class="search grow"><label class="sr-only" for="song-q">Buscar canciones</label>${I('search', 16)}<input class="input" id="song-q" placeholder="Buscar por título, autor, tema o tono" value="${esc(vs.q)}"></div>
            <div class="seg" role="group" aria-label="Ritmo">
              <button class="${vs.tempo === 'all' ? 'is-on' : ''}" data-tempo="all">Todas</button>
              ${App.config.tempos.map((t) => `<button class="${vs.tempo === t.id ? 'is-on' : ''}" data-tempo="${t.id}">${esc(t.label)}s</button>`).join('')}
            </div>
            <label class="sr-only" for="song-sort">Ordenar</label>
            <select class="select songs-sort" id="song-sort">
              <option value="az" ${vs.sort === 'az' ? 'selected' : ''}>A–Z</option>
              <option value="uso" ${vs.sort === 'uso' ? 'selected' : ''}>Más cantadas</option>
              <option value="reciente" ${vs.sort === 'reciente' ? 'selected' : ''}>Usadas recientemente</option>
              <option value="bpm" ${vs.sort === 'bpm' ? 'selected' : ''}>Más rápidas</option>
            </select>
          </div>
          <div class="chip-row chip-row--scroll">
            <button class="chip ${vs.tag === 'all' ? 'is-on' : ''}" data-tag="all">Todos los temas</button>
            ${tags.map((t) => `<button class="chip ${vs.tag === t ? 'is-on' : ''}" data-tag="${esc(t)}">${esc(t)}</button>`).join('')}
          </div>

          <div id="song-rows">${rows()}</div>
        </div>`;

      const rowsEl = root.querySelector('#song-rows');
      root.querySelector('#song-q').addEventListener('input', U.debounce((e) => { vs.q = e.target.value; rowsEl.innerHTML = rows(); }, 120));
      root.querySelector('#song-sort').addEventListener('change', (e) => { vs.sort = e.target.value; rowsEl.innerHTML = rows(); });
      const bsel = root.querySelector('#song-build');
      if (bsel) bsel.addEventListener('change', (e) => { vs.build = e.target.value; App.app.refresh(); });
      root.addEventListener('click', (e) => {
        const tempo = e.target.closest('[data-tempo]');
        if (tempo) { vs.tempo = tempo.dataset.tempo; App.app.refresh(); return; }
        const tag = e.target.closest('[data-tag]');
        if (tag) { vs.tag = tag.dataset.tag; App.app.refresh(); return; }
        const add = e.target.closest('[data-add]');
        if (add) {
          const ev = buildEvent(), song = M.song(add.dataset.add);
          if (ev && song) { App.actions.addSong(ev.id, song.id, song.key); ui.toast(`"${song.title}" agregada al listado.`); }
          return;
        }
        const un = e.target.closest('[data-unadd]');
        if (un) {
          const ev = buildEvent();
          const i = ev ? ev.setlist.findIndex((it) => it.songId === un.dataset.unadd) : -1;
          if (i >= 0) App.actions.removeSong(ev.id, i);
          return;
        }
        const del = e.target.closest('[data-del]');
        if (del) {
          e.preventDefault(); e.stopPropagation();
          App.songDelete(M.song(del.dataset.del), del.closest('.song-tr'));
          return;
        }
        if (e.target.closest('[data-act="pending"]')) { vs.pending = !vs.pending; App.app.refresh(); return; }
        if (e.target.closest('[data-act="submit"]')) { App.forms.songSubmit(); return; }
        if (e.target.closest('[data-act="new"]')) App.forms.song();
        if (e.target.closest('[data-act="import"]')) App.importer.open();
      });
    }
  };
})();
