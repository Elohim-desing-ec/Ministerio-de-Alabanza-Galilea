/* =========================================================================
   GALILEA · Proyección (multimedia)
   Solo la letra, por partes, en letras grandes, como en los programas de
   proyección de las iglesias:
   - Vista de control: diapositiva en vivo, la que sigue y el orden del culto.
   - "Pantalla del proyector": abre otra ventana que solo muestra la letra;
     se arrastra al proyector o TV y se pone en pantalla completa.
   - Negro y Logo para los momentos sin letra.
   Teclas: → / espacio / PageDown siguiente · ← / PageUp anterior ·
   B negro · L logo · F pantalla completa · Esc salir.
   ========================================================================= */
(function () {
  const U = App.utils, M = App.model, I = App.icon, esc = U.esc, C = App.chords;
  const MAX_LINES = 4;

  let el = null, st = null, out = null, wakeLock = null;

  // ---------------------------------------------------------------------
  // Diapositivas
  // ---------------------------------------------------------------------
  const lineText = (l) => {
    if (l.type === 'lyric') return l.segs.map((sg) => sg.text).join('').replace(/\s+/g, ' ').trim();
    if (l.type === 'text') return l.text.replace(/\s+/g, ' ').trim();
    return '';
  };

  /** Parte una sección en diapositivas de hasta 4 líneas (respeta las estrofas). */
  function chunk(lines) {
    const stanzas = [[]];
    lines.forEach((l) => {
      if (l.type === 'blank') { if (stanzas[stanzas.length - 1].length) stanzas.push([]); return; }
      const t = lineText(l);
      if (t) stanzas[stanzas.length - 1].push(t);
    });
    const slides = [];
    stanzas.filter((s) => s.length).forEach((s) => {
      if (s.length <= MAX_LINES) { slides.push(s); return; }
      const parts = Math.ceil(s.length / MAX_LINES);
      const size = Math.ceil(s.length / parts);
      for (let i = 0; i < s.length; i += size) slides.push(s.slice(i, i + size));
    });
    return slides;
  }

  function slidesFor(song) {
    const list = [{ kind: 'title', song, lines: [song.title], sub: song.artist || '' }];
    C.orderedSections(song.chart, song.arrangement).forEach((sec) => {
      chunk(sec.lines).forEach((lines, i) => list.push({ kind: 'lyric', song, section: sec.name || '', part: i, lines }));
    });
    return list;
  }

  function build(opts) {
    let songs = [];
    let title = '';
    if (opts.eventId) {
      const ev = M.event(opts.eventId);
      if (ev) { title = ev.title; songs = ev.setlist.map((it) => M.song(it.songId)).filter(Boolean); }
    } else if (opts.songId) {
      const s = M.song(opts.songId);
      if (s) { songs = [s]; title = s.title; }
    }
    const slides = [];
    const starts = [];
    songs.forEach((s) => { starts.push(slides.length); slides.push(...slidesFor(s)); });
    return { title, songs, slides, starts };
  }

  // ---------------------------------------------------------------------
  // Pantalla del proyector (otra ventana)
  // ---------------------------------------------------------------------
  const OUT_CSS = `
    html,body{margin:0;height:100%;background:#000;color:#fff;overflow:hidden;cursor:none;font-family:"Inter Tight","Inter",system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
    #stage{position:fixed;inset:0;display:grid;place-items:center;padding:6vh 6vw;box-sizing:border-box}
    #text{text-align:center;font-weight:700;line-height:1.22;letter-spacing:-.01em;text-shadow:0 2px 18px rgba(0,0,0,.6);max-width:100%;transition:opacity .35s ease}
    #text.is-title{font-weight:800}
    #text small{display:block;margin-top:.6em;font-size:.4em;font-weight:500;opacity:.7}
    #logo{position:fixed;inset:0;display:grid;place-items:center;opacity:0;transition:opacity .5s ease}
    #logo img{width:min(34vw,34vh);filter:drop-shadow(0 0 30px rgba(55,129,252,.8))}
    body.is-logo #logo{opacity:1} body.is-logo #text,body.is-black #text{opacity:0}
    #hint{position:fixed;left:0;right:0;bottom:12px;text-align:center;font:13px system-ui;color:rgba(255,255,255,.35)}
    body.is-fs #hint{display:none}`;

  function openOutput() {
    if (out && !out.closed) { out.focus(); return; }
    out = window.open('', 'galilea-proyector', 'popup=yes,width=1280,height=720');
    if (!out) { App.ui.toast('El navegador bloqueó la ventana. Permite las ventanas emergentes para este sitio.', { kind: 'warn', timeout: 6000 }); return; }
    const logo = new URL('assets/logo.png', location.href).href;
    out.document.open();
    out.document.write(`<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Proyector · Galilea</title><style>${OUT_CSS}</style></head>
      <body><div id="stage"><div id="text"></div></div><div id="logo"><img src="${logo}" alt=""></div>
      <p id="hint">Arrastra esta ventana al proyector y haz doble clic para pantalla completa</p></body></html>`);
    out.document.close();
    out.document.addEventListener('dblclick', () => {
      const d = out.document;
      if (d.fullscreenElement) d.exitFullscreen(); else d.documentElement.requestFullscreen().catch(() => {});
    });
    out.document.addEventListener('fullscreenchange', () => out.document.body.classList.toggle('is-fs', !!out.document.fullscreenElement));
    out.addEventListener('keydown', onKey);
    out.addEventListener('resize', () => paintOut());
    paintOut();
    draw();
  }

  /** Ajusta el tamaño de la letra para que quepa en la pantalla. */
  function fit(box, text, win) {
    const H = win.innerHeight * 0.86, W = win.innerWidth * 0.88;
    let size = Math.min(win.innerHeight * 0.12, win.innerWidth * 0.075);
    text.style.fontSize = `${size}px`;
    for (let i = 0; i < 24 && (text.scrollHeight > H || text.scrollWidth > W); i++) {
      size *= 0.92;
      text.style.fontSize = `${size}px`;
    }
  }

  function slideHTML(sl) {
    if (!sl) return '';
    if (sl.kind === 'title') return `${esc(sl.lines[0])}${sl.sub ? `<small>${esc(sl.sub)}</small>` : ''}`;
    return sl.lines.map(esc).join('<br>');
  }

  function paintOut() {
    if (!out || out.closed || !st) return;
    const d = out.document, b = d.body, t = d.getElementById('text');
    if (!t) return;
    const sl = st.slides[st.i];
    b.classList.toggle('is-black', st.mode === 'black');
    b.classList.toggle('is-logo', st.mode === 'logo');
    t.classList.toggle('is-title', !!sl && sl.kind === 'title');
    t.innerHTML = st.mode === 'live' ? slideHTML(sl) : '';
    fit(d.getElementById('stage'), t, out);
  }

  // ---------------------------------------------------------------------
  // Vista de control
  // ---------------------------------------------------------------------
  const songIndexOf = (i) => { let k = 0; st.starts.forEach((s, j) => { if (i >= s) k = j; }); return k; };

  function label(sl) {
    if (!sl) return '';
    if (sl.kind === 'title') return 'Título';
    return `${sl.section || 'Letra'}${sl.part ? ` · ${sl.part + 1}` : ''}`;
  }

  function draw() {
    if (!el || !st) return;
    const sl = st.slides[st.i], next = st.slides[st.i + 1];
    const cur = songIndexOf(st.i);
    const outOn = out && !out.closed;
    el.innerHTML = `
      <div class="pj-top">
        <div class="pj-title"><span class="eyebrow">Proyección${st.title ? ` · ${esc(st.title)}` : ''}</span>
          <strong>${sl ? esc(sl.song.title) : 'Sin canciones'}</strong></div>
        <div class="pj-top-actions">
          <button class="btn btn--ghost btn--sm" data-pj="output">${I('external', 15)} ${outOn ? 'Proyector abierto' : 'Pantalla del proyector'}</button>
          <button class="btn btn--ghost btn--icon btn--sm" data-pj="fs" aria-label="Pantalla completa">${I('expand', 16)}</button>
          <button class="btn btn--ghost btn--icon btn--sm" data-pj="close" aria-label="Cerrar">${I('x', 18)}</button>
        </div>
      </div>
      <div class="pj-main">
        <div class="pj-live ${st.mode !== 'live' ? `is-${st.mode}` : ''}" data-pj="tap">
          <span class="pj-badge">${st.mode === 'live' ? `<i class="pj-dot"></i> En vivo · ${esc(label(sl))}` : st.mode === 'black' ? 'Pantalla en negro' : 'Logo'}</span>
          <div class="pj-screen"><div class="pj-text ${sl && sl.kind === 'title' ? 'is-title' : ''}" id="pj-text">${st.mode === 'live' ? slideHTML(sl) : ''}</div>
            ${st.mode === 'logo' ? '<img class="pj-logo" src="assets/logo.png" alt="">' : ''}</div>
          <span class="pj-count mono">${st.slides.length ? st.i + 1 : 0}/${st.slides.length}</span>
        </div>
        <aside class="pj-side">
          <div class="pj-next"><span class="eyebrow">Sigue</span><div class="pj-next-text">${next ? `<span class="xsmall faint">${esc(next.song.title)} · ${esc(label(next))}</span><p>${next.lines.map(esc).join('<br>')}</p>` : '<p class="faint">Fin del listado</p>'}</div></div>
          <div class="pj-order">
            <span class="eyebrow">Orden del culto</span>
            ${st.songs.map((s, k) => {
              const from = st.starts[k], to = k + 1 < st.starts.length ? st.starts[k + 1] : st.slides.length;
              return `<div class="pj-song ${k === cur ? 'is-on' : ''}">
                <button class="pj-song-name" data-go="${from}"><span class="mono">${k + 1}</span> ${esc(s.title)}</button>
                ${k === cur ? `<div class="pj-parts">${st.slides.slice(from, to).map((x, j) => `<button class="pj-part ${from + j === st.i ? 'is-on' : ''}" data-go="${from + j}">${esc(label(x))}</button>`).join('')}</div>` : ''}
              </div>`;
            }).join('') || '<p class="small muted">Este culto todavía no tiene canciones en el listado.</p>'}
          </div>
        </aside>
      </div>
      <div class="pj-bar">
        <button class="pj-btn" data-pj="prev" aria-label="Anterior">${I('chevron-left', 22)}</button>
        <button class="pj-btn ${st.mode === 'black' ? 'is-on' : ''}" data-pj="black">Negro</button>
        <button class="pj-btn ${st.mode === 'logo' ? 'is-on' : ''}" data-pj="logo">Logo</button>
        <button class="pj-btn ${st.mode === 'live' ? 'is-on' : ''}" data-pj="live">Letra</button>
        <button class="pj-btn pj-btn--next" data-pj="next" aria-label="Siguiente">Siguiente ${I('chevron-right', 22)}</button>
      </div>`;
    const t = el.querySelector('#pj-text');
    if (t) fitPreview(t);
    paintOut();
  }

  function fitPreview(t) {
    const box = t.parentElement;
    let size = Math.min(box.clientHeight * 0.13, box.clientWidth * 0.075);
    t.style.fontSize = `${size}px`;
    for (let i = 0; i < 24 && (t.scrollHeight > box.clientHeight * 0.88 || t.scrollWidth > box.clientWidth * 0.92); i++) {
      size *= 0.92; t.style.fontSize = `${size}px`;
    }
  }

  function go(i) {
    if (!st || !st.slides.length) return;
    st.i = Math.max(0, Math.min(st.slides.length - 1, i));
    if (st.mode === 'black') st.mode = 'live';
    draw();
  }

  function onClick(e) {
    const g = e.target.closest('[data-go]');
    if (g) { st.mode = 'live'; go(Number(g.dataset.go)); return; }
    const b = e.target.closest('[data-pj]');
    if (!b) return;
    switch (b.dataset.pj) {
      case 'next': go(st.i + 1); break;
      case 'prev': go(st.i - 1); break;
      case 'black': st.mode = st.mode === 'black' ? 'live' : 'black'; draw(); break;
      case 'logo': st.mode = st.mode === 'logo' ? 'live' : 'logo'; draw(); break;
      case 'live': st.mode = 'live'; draw(); break;
      case 'output': openOutput(); break;
      case 'fs': if (document.fullscreenElement) document.exitFullscreen(); else el.requestFullscreen && el.requestFullscreen().catch(() => {}); break;
      case 'close': close(); break;
      case 'tap': {
        // En el celular: tocar la mitad derecha avanza, la izquierda retrocede
        const r = b.getBoundingClientRect();
        go(st.i + (e.clientX - r.left > r.width / 2 ? 1 : -1));
        break;
      }
    }
  }

  function onKey(e) {
    if (!st) return;
    const k = e.key;
    if (['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter'].includes(k)) { e.preventDefault(); go(st.i + 1); }
    else if (['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace'].includes(k)) { e.preventDefault(); go(st.i - 1); }
    else if (k === 'Home') go(0);
    else if (k === 'End') go(st.slides.length - 1);
    else if (k === 'b' || k === 'B' || k === '.') { st.mode = st.mode === 'black' ? 'live' : 'black'; draw(); }
    else if (k === 'l' || k === 'L') { st.mode = st.mode === 'logo' ? 'live' : 'logo'; draw(); }
    else if (k === 'f' || k === 'F') { if (document.fullscreenElement) document.exitFullscreen(); else el.requestFullscreen && el.requestFullscreen().catch(() => {}); }
    else if (k === 'Escape' && !document.fullscreenElement) close();
  }

  const onResize = () => draw();

  async function keepAwake() {
    try { if ('wakeLock' in navigator) wakeLock = await navigator.wakeLock.request('screen'); } catch (e) { wakeLock = null; }
  }

  function open(opts) {
    if (el) close();
    st = Object.assign({ i: 0, mode: 'live' }, build(opts));
    el = document.createElement('div');
    el.className = 'pj';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-label', 'Proyección');
    document.body.appendChild(el);
    document.body.classList.add('no-scroll');
    el.addEventListener('click', onClick);
    document.addEventListener('keydown', onKey);
    window.addEventListener('resize', onResize);
    keepAwake();
    draw();
  }

  function close() {
    if (!el) return;
    el.removeEventListener('click', onClick);
    document.removeEventListener('keydown', onKey);
    window.removeEventListener('resize', onResize);
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    el.remove(); el = null; st = null;
    document.body.classList.remove('no-scroll');
    if (out && !out.closed) out.close();
    out = null;
    if (wakeLock) { wakeLock.release().catch(() => {}); wakeLock = null; }
  }

  App.projection = {
    openEvent: (eventId) => open({ eventId }),
    openSong: (songId) => open({ songId }),
    close,
    slidesFor
  };
})();
