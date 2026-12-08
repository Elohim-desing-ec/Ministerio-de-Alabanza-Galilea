/* =========================================================================
   GALILEA · Enviar una canción (cantantes)
   Quien canta escribe o pega la letra, o sube el PDF (LaCuerda.net u otro),
   y la envía. Queda en el repertorio como "Pendiente de acordes" y el líder
   de alabanza le pone los acordes. Opcionalmente la agrega al listado de un
   culto en el que canta.
   ========================================================================= */
(function () {
  const U = App.utils, M = App.model, ui = App.ui, I = App.icon, esc = U.esc, C = App.chords;

  const PLACEHOLDER = 'Coro:\nEscribe o pega aquí la letra…\n\nVerso 1:\nUna estrofa por bloque, separadas por una línea en blanco.\n\nSi la copias con los acordes encima de la letra, también sirve.';

  /** Letra pegada → hoja (secciones {Coro} y acordes [G] si los trae). */
  const toChart = (text) => C.fromChordsOverLyrics(String(text || '').trim());

  App.forms.songSubmit = function songSubmit(existing) {
    const me = M.me();
    if (!M.canWriteSongs(me) && !existing) { ui.toast('Solo los cantantes y el líder pueden enviar canciones.', { kind: 'info' }); return; }
    const s = existing ? U.clone(existing) : { title: '', artist: '', key: '', chart: '' };
    const keys = C.KEYS.concat(C.MINOR_KEYS);
    const events = existing ? [] : M.setlistEvents(me);

    const m = ui.modal({
      title: existing ? 'Corregir canción' : 'Enviar una canción',
      size: 'lg',
      body: `
        <form class="ss-form" id="ss-form" autocomplete="off">
          <p class="small muted">${existing ? 'Puedes corregir la letra mientras el líder no le ponga los acordes.' : 'Escribe la letra o sube el PDF. El líder de alabanza le pondrá los acordes y quedará en el repertorio para todos.'}</p>
          <div class="field-row">
            <div class="field grow"><label class="field-label" for="ss-title">Nombre de la canción</label><input class="input" id="ss-title" name="title" required value="${esc(s.title)}" placeholder="Ej.: Grande es tu fidelidad"></div>
            <div class="field grow"><label class="field-label" for="ss-artist">Autor o versión</label><input class="input" id="ss-artist" name="artist" value="${esc(s.artist || '')}" placeholder="Ej.: Marcos Witt"></div>
          </div>
          <div class="field-row">
            <div class="field"><label class="field-label" for="ss-key">Tono original</label>
              <select class="select mono" id="ss-key" name="key"><option value="">No lo sé</option>${keys.map((k) => `<option ${k === s.key ? 'selected' : ''}>${k}</option>`).join('')}</select></div>
            ${existing ? '' : `<div class="field grow"><label class="field-label" for="ss-link">Link de la versión (opcional)</label><input class="input" id="ss-link" name="link" type="url" inputmode="url" placeholder="YouTube, Spotify o Drive"></div>`}
          </div>
          <div class="field">
            <div class="row-between"><label class="field-label" for="ss-lyrics">Letra</label>
              <label class="btn btn--ghost btn--sm ss-file">${I('arrow-up', 14)} Subir PDF<input type="file" id="ss-file" accept=".pdf,.txt,.cho,.chopro" hidden></label></div>
            <textarea class="textarea mono ss-lyrics" id="ss-lyrics" name="lyrics" rows="14" required placeholder="${esc(PLACEHOLDER)}">${esc(s.chart || '')}</textarea>
            <p class="field-hint">Escribe el nombre de cada parte en su propia línea (<em>Coro</em>, <em>Verso 1</em>, <em>Puente</em>…). Así multimedia la proyecta por partes.</p>
          </div>
          ${events.length ? `<div class="field"><label class="field-label" for="ss-event">Agregar al listado de</label>
            <select class="select" id="ss-event" name="event"><option value="">Ningún culto por ahora</option>${events.map((e) => `<option value="${esc(e.id)}">${esc(e.title)} · ${U.fmtDate(e.date, 'short')}</option>`).join('')}</select></div>` : ''}
          <p class="ss-status small" id="ss-status" hidden></p>
        </form>`,
      actions: [
        { label: 'Cancelar', kind: 'ghost' },
        {
          label: existing ? 'Guardar' : 'Enviar canción', kind: 'primary',
          onClick: (api) => {
            const f = api.body.querySelector('form');
            if (!f.reportValidity()) return false;
            const d = Object.fromEntries(new FormData(f).entries());
            const chart = toChart(d.lyrics);
            if (!chart) return false;
            const key = d.key || 'C';
            if (existing) {
              App.actions.saveSong(Object.assign(U.clone(existing), { title: d.title.trim(), artist: d.artist.trim(), key: d.key || existing.key, chart }));
              ui.toast('Canción corregida.');
              return;
            }
            const song = App.actions.submitSong({ title: d.title.trim(), artist: d.artist.trim(), key, keyUnknown: !d.key, chart });
            if (d.link) App.actions.addSongLink(song.id, { url: d.link.trim(), label: 'Versión de referencia' });
            if (d.event) App.actions.addSong(d.event, song.id, song.key);
            ui.toast(M.isLeader() ? 'Canción agregada al repertorio.' : 'Canción enviada. El líder de alabanza le pondrá los acordes.', { kind: 'ok' });
            App.router.go('cancion', song.id);
          }
        }
      ]
    });

    const status = m.body.querySelector('#ss-status');
    const say = (t, kind) => { status.hidden = !t; status.textContent = t || ''; status.className = `ss-status small ${kind === 'warn' ? 'warn-text' : 'muted'}`; };
    m.body.querySelector('#ss-file').addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      say('Leyendo el archivo…');
      try {
        const isPdf = /\.pdf$/i.test(file.name) || file.type === 'application/pdf';
        const parsed = isPdf ? App.importer.parse(await App.importer.pdfToLines(file), { fileName: file.name })
          : App.importer.parse(await file.text(), { fileName: file.name });
        const v = (parsed.versions && parsed.versions[0]) || { chart: '' };
        const f = m.body;
        if (!f.querySelector('#ss-title').value && parsed.title) f.querySelector('#ss-title').value = parsed.title;
        if (!f.querySelector('#ss-artist').value && parsed.artist) f.querySelector('#ss-artist').value = parsed.artist;
        if (parsed.key && keys.includes(parsed.key)) f.querySelector('#ss-key').value = parsed.key;
        f.querySelector('#ss-lyrics').value = v.chart || '';
        say(v.chart ? `Listo: se leyó "${file.name}". Revisa la letra antes de enviar.` : 'No se pudo leer la letra del archivo. Cópiala y pégala aquí.', v.chart ? '' : 'warn');
      } catch (err) {
        say('No se pudo leer el archivo. Copia la letra y pégala aquí.', 'warn');
      }
      e.target.value = '';
    });
  };
})();
