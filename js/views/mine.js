/* =========================================================================
   GALILEA · Vista: Mi espacio (#mio)
   Lo de cada persona, guardado en su celular: sus músicas (links) con un
   reproductor, y los listados de los cultos que guardó.
   ========================================================================= */
(function () {
  const U = App.utils, M = App.model, ui = App.ui, I = App.icon, esc = U.esc, C = App.chords;
  const vs = App.viewState.mine = { cur: 0, open: {} };
  let unsub = null;

  const titleOf = (s) => s.title || App.media.cachedTitle(s.url) || App.media.fallbackTitle(App.media.parse(s.url));
  const thumbOf = (url) => { const info = App.media.parse(url); return info && info.thumb ? info.thumb : ''; };

  function nowCard(songs) {
    if (!songs.length) return '';
    vs.cur = Math.min(vs.cur, songs.length - 1);
    const s = songs[vs.cur];
    const info = App.media.parse(s.url);
    const th = thumbOf(s.url);
    return `
      <section class="mi-now" aria-label="Reproductor">
        <div class="mi-now-head"><span class="mi-now-brand">${I('bookmark', 16)} Mi música</span><span class="mi-now-count mono">${vs.cur + 1}/${songs.length}</span></div>
        <div class="mi-now-card">
          <span class="mi-now-art">${th ? `<img src="${esc(th)}" alt="">` : I('music', 28)}</span>
          <div class="mi-now-text">
            <span class="mi-now-eyebrow">• ${esc(App.media.platform(info && info.kind).label)}</span>
            <strong class="mi-now-title" ${s.title ? '' : `data-lt="${esc(s.url)}"`}>${esc(titleOf(s))}</strong>
            <span class="mi-now-sub">Guardada ${U.timeAgo(s.at)}</span>
          </div>
        </div>
        <div class="mi-now-controls">
          <button class="mi-ctl" data-mi="prev" aria-label="Anterior" ${vs.cur ? '' : 'disabled'}>${I('prev', 18)}</button>
          <button class="mi-play" data-mi="play" aria-label="Escuchar">${I('play', 22)}</button>
          <button class="mi-ctl" data-mi="next" aria-label="Siguiente" ${vs.cur < songs.length - 1 ? '' : 'disabled'}>${I('next', 18)}</button>
        </div>
        <button class="mi-all" data-mi="all">${I('loop', 14)} Escuchar todas en orden</button>
      </section>`;
  }

  function songRows(songs) {
    if (!songs.length) return ui.empty({ icon: 'music', title: 'Todavía no guardas músicas', text: 'Pega abajo el link de una alabanza, o toca “Guardar” en cualquier link que te envíe el equipo (Escuchar, canciones o cultos).' });
    return `<div class="mi-list card">${songs.map((s, i) => `
      <div class="mi-row ${i === vs.cur ? 'is-cur' : ''}">
        <button class="mi-row-art" data-pick="${i}" aria-label="Elegir">${App.media.thumb(App.media.parse(s.url))}</button>
        <button class="mi-row-text" data-pick="${i}"><span class="strong small truncate" ${s.title ? '' : `data-lt="${esc(s.url)}"`}>${esc(titleOf(s))}</span><span class="xsmall faint">${App.media.badge(App.media.parse(s.url))}</span></button>
        <button class="btn btn--plain btn--icon btn--sm" data-up="${esc(s.id)}" aria-label="Subir" ${i ? '' : 'disabled'}>${I('arrow-up', 14)}</button>
        <button class="btn btn--plain btn--icon btn--sm" data-go="${i}" aria-label="Escuchar">${I('play', 14)}</button>
        <button class="btn btn--plain btn--icon btn--sm" data-rm="${esc(s.id)}" aria-label="Quitar">${I('trash', 14)}</button>
      </div>`).join('')}</div>`;
  }

  function listCards(lists) {
    if (!lists.length) return ui.empty({ icon: 'list', title: 'Sin listados guardados', text: 'En cada culto, toca “Guardar en Mi espacio” para tener su listado aquí, con el tono y el link de cada canción.' });
    const notation = App.store.state.prefs.notation;
    return `<div class="mi-lists">${lists.map((l) => {
      const open = !!vs.open[l.id];
      const withLink = l.items.filter((x) => x.url).length;
      return `
        <article class="mi-lcard card ${open ? 'is-open' : ''}">
          <button class="mi-lhead" data-toggle="${esc(l.id)}">
            <span class="mi-ldate"><b>${U.fmtDate(l.date, 'day')}</b><span>${U.fmtDate(l.date, 'mon')}</span></span>
            <span class="grow stack-sm"><span class="strong">${esc(l.title)}</span><span class="xsmall faint">${U.plural(l.items.length, 'canción', 'canciones')} · ${U.fmtDate(l.date, 'short')}${l.time ? ' · ' + U.fmtTime(l.time) : ''}</span></span>
            ${I(open ? 'chevron-up' : 'chevron-down', 16)}
          </button>
          ${open ? `
            <ol class="mi-litems">${l.items.map((it, k) => `
              <li><span class="mono xsmall faint">${k + 1}</span><span class="grow truncate">${it.songId && M.song(it.songId) ? `<a href="#cancion-${esc(it.songId)}">${esc(it.title)}</a>` : esc(it.title)}</span>${it.key ? ui.keyBadge(it.key) : ''}
                ${it.url ? `<button class="btn btn--plain btn--icon btn--sm" data-lplay="${esc(l.id)}:${k}" aria-label="Escuchar">${I('play', 13)}</button>` : ''}</li>`).join('')}</ol>
            ${l.note ? `<p class="small muted mi-lnote">${esc(l.note)}</p>` : ''}
            <div class="row">
              ${withLink ? `<button class="btn btn--primary btn--sm" data-lplay="${esc(l.id)}:all">${I('play', 13)} Escuchar el listado</button>` : ''}
              ${M.event(l.eventId) ? `<a class="btn btn--ghost btn--sm" href="#evento-${esc(l.eventId)}">Ver el culto</a>` : ''}
              <button class="btn btn--plain btn--sm" data-lrm="${esc(l.id)}">${I('trash', 13)} Quitar</button>
            </div>` : ''}
        </article>`;
    }).join('')}</div>`;
  }

  function playFrom(songs, i) {
    if (!songs.length) return;
    ui.playLinks(songs.map((s) => ({ url: s.url, title: titleOf(s) })), i);
  }

  App.views.mio = {
    title: 'Mi espacio',
    onLeave() { if (unsub) unsub(); unsub = null; },
    render(root) {
      const d = App.mine.get();
      root.innerHTML = `
        <div class="view view--mine">
          <header class="view-head">
            <div class="titles">
              <span class="eyebrow">Solo tuyo</span>
              <h1 class="view-title">Mi espacio</h1>
              <p class="muted">Tus músicas y los listados que guardaste. Se guardan en este celular, no en la base de datos del ministerio.</p>
            </div>
          </header>

          <div class="mi-grid">
            <div class="stack">
              ${nowCard(d.songs)}
              <form class="mi-add" id="mi-add" autocomplete="off">
                <label class="sr-only" for="mi-url">Link de la música</label>
                <div class="search grow">${I('link', 16)}<input class="input" id="mi-url" inputmode="url" placeholder="Pega el link (YouTube, SoundCloud, Drive…)"></div>
                <button class="btn btn--primary" type="submit">${I('plus', 15)} Guardar</button>
              </form>
            </div>
            <section class="section">
              <div class="section-head"><h2 class="section-title">Mis músicas</h2><span class="xsmall faint">${U.plural(d.songs.length, 'guardada', 'guardadas')}</span></div>
              ${songRows(d.songs)}
            </section>
          </div>

          <section class="section">
            <div class="section-head"><h2 class="section-title">Mis listados</h2><span class="xsmall faint">${U.plural(d.lists.length, 'listado', 'listados')}</span></div>
            ${listCards(d.lists)}
          </section>
        </div>`;

      ui.hydrateLinkTitles(root);
      if (unsub) unsub();
      unsub = App.mine.on(() => { if (document.body.contains(root)) App.app.refresh(); });

      root.querySelector('#mi-add').addEventListener('submit', (e) => {
        e.preventDefault();
        const inp = root.querySelector('#mi-url');
        const v = inp.value.trim();
        if (!v) return;
        const r = App.mine.addSong({ url: v });
        if (!r.ok) { ui.toast(r.msg || 'No se pudo guardar.', { kind: 'warn' }); return; }
        inp.value = '';
        vs.cur = 0;
        ui.toast(r.dup ? 'Ya estaba guardada.' : 'Guardada.');
      });

      root.addEventListener('click', (e) => {
        const d2 = App.mine.get(), songs = d2.songs;
        const b = e.target.closest('[data-mi]');
        if (b) {
          if (b.dataset.mi === 'prev') { vs.cur = Math.max(0, vs.cur - 1); App.app.refresh(); }
          if (b.dataset.mi === 'next') { vs.cur = Math.min(songs.length - 1, vs.cur + 1); App.app.refresh(); }
          if (b.dataset.mi === 'play') playFrom(songs, vs.cur);
          if (b.dataset.mi === 'all') playFrom(songs, 0);
          return;
        }
        const pk = e.target.closest('[data-pick]');
        if (pk) { vs.cur = Number(pk.dataset.pick); App.app.refresh(); return; }
        const go = e.target.closest('[data-go]');
        if (go) { vs.cur = Number(go.dataset.go); playFrom(songs, vs.cur); App.app.refresh(); return; }
        const up = e.target.closest('[data-up]');
        if (up) { App.mine.moveSong(up.dataset.up, -1); return; }
        const rm = e.target.closest('[data-rm]');
        if (rm) {
          const s = songs.find((x) => x.id === rm.dataset.rm);
          App.mine.removeSong(rm.dataset.rm);
          ui.toast('Quitada de Mi espacio.', { kind: 'info', action: { label: 'Deshacer', onClick: () => App.mine.addSong(s) } });
          return;
        }
        const tg = e.target.closest('[data-toggle]');
        if (tg) { vs.open[tg.dataset.toggle] = !vs.open[tg.dataset.toggle]; App.app.refresh(); return; }
        const lp = e.target.closest('[data-lplay]');
        if (lp) {
          const [id, k] = lp.dataset.lplay.split(':');
          const l = d2.lists.find((x) => x.id === id);
          if (!l) return;
          const withUrl = l.items.filter((x) => x.url);
          const start = k === 'all' ? 0 : Math.max(0, withUrl.indexOf(l.items[Number(k)]));
          ui.playLinks(withUrl.map((x) => ({ url: x.url, title: `${x.title}${x.key ? ' · ' + C.formatKey(x.key, App.store.state.prefs.notation) : ''}` })), start);
          return;
        }
        const lr = e.target.closest('[data-lrm]');
        if (lr) { App.mine.removeList(lr.dataset.lrm); ui.toast('Listado quitado de Mi espacio.', { kind: 'info' }); }
      });
    }
  };
})();
