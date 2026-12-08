/* =========================================================================
   GALILEA · Intro al abrir la app (estilo "lanzamiento")
   Escena 1: del negro nace una aurora azul profundo; el león y "Galilea"
             se revelan de izquierda a derecha desde el desenfoque, con
             partículas de luz en el borde; sale una cápsula de vidrio
             "Alabanza" y todo se aleja despacio.
   Escena 2: ondas de seda turquesa sobre azul marino, retícula de puntos y
             la frase en degradado.
   Dura unos 4 s (menos con "reducir movimiento") y se salta con un toque.
   Mientras tanto la app se conecta con la base de datos.
   Uso: const intro = App.intro.show(); await intro.ready; await intro.leave();
   ========================================================================= */
(function () {
  const esc = App.utils.esc;

  // Logo (león). También lo usa la pantalla de entrada.
  const MARK = `<img class="intro-logo lion-logo" src="assets/logo.png" alt="">`;

  // Partículas del borde que revela el nombre (valores fijos: se ve igual siempre)
  const SPARKS = Array.from({ length: 28 }, (_, i) => {
    const x = ((i * 53) % 60) - 30, y = ((i * 37) % 100) - 50, s = 1.5 + (i % 3) * .8, d = ((i * 0.071) % .5);
    return `<i style="--x:${x}px;--y:${y}%;--s:${s}px;--d:${d.toFixed(2)}s"></i>`;
  }).join('');

  // Cortinas de aurora (columnas de luz desenfocadas)
  const CURTAINS = [
    [4, 42, '#0B2CB1', 0], [20, 34, '#1951FC', .2], [36, 40, '#03195B', .1], [50, 30, '#3781FC', .35],
    [64, 38, '#0B2CB1', .15], [80, 32, '#1951FC', .3], [96, 40, '#16A6B6', .45]
  ].map(([l, w, c, d], i) => `<span class="ig-curtain" style="--l:${l}%;--w:${w}vw;--c:${c};--d:${d}s;--r:${(i % 2 ? 1 : -1) * (4 + i)}deg"></span>`).join('');

  // Ondas de seda (también las usa la pantalla de entrada)
  const SILK = (id) => `
    <svg class="ig-silk" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id="${id}-silk-a" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#0B2CB1"/><stop offset=".5" stop-color="#16A6B6"/><stop offset="1" stop-color="#1951FC"/></linearGradient>
        <linearGradient id="${id}-silk-b" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#16A6B6"/><stop offset="1" stop-color="#03195B"/></linearGradient>
      </defs>
      <path class="ig-wave ig-wave--1" d="M-200 640 C 200 420, 520 820, 860 600 S 1400 360, 1800 560" stroke="url(#${id}-silk-a)"/>
      <path class="ig-wave ig-wave--2" d="M-200 420 C 260 260, 620 560, 980 380 S 1500 200, 1800 330" stroke="url(#${id}-silk-b)"/>
    </svg>`;

  // Aurora completa (también la usa la pantalla de entrada)
  const AURORA = `<div class="ig-aurora">${CURTAINS}<span class="ig-floor"></span></div>`;

  App.intro = {
    MARK, SILK, AURORA,
    /** Bienvenida al iniciar sesión: león + "Bienvenido" + nombre del ministerio.
        Devuelve una promesa que se cumple cuando la pantalla ya cubre todo
        (para cambiar lo de abajo sin que se note) y otra cuando termina. */
    welcome(member) {
      const s = (App.store.state && App.store.state.settings) || {};
      const church = s.churchName || App.config.churchName;
      const ministry = s.ministryName || App.config.ministryName;
      const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const first = member && member.name ? App.utils.firstName(member.name) : '';
      const words = `a ${ministry} ${church}`.split(/\s+/);
      const el = document.createElement('div');
      el.className = 'intro intro--welcome' + (reduce ? ' is-reduced' : '');
      el.setAttribute('role', 'status');
      el.setAttribute('aria-label', `Bienvenido a ${ministry} ${church}`);
      el.innerHTML = `
        <div class="ig-scene" aria-hidden="true">
          ${AURORA}
          <span class="iw-dots"></span>
          ${SILK('iw')}
          <div class="iw-stack">
            <img class="iw-lion" src="assets/logo.png" alt="">
            ${first ? `<p class="iw-hello">Hola, ${esc(first)}</p>` : ''}
            <h1 class="iw-title"><span class="ig-word">${Array.from('Bienvenido').map((ch, i) => `<span class="ig-ch" style="--i:${i}">${esc(ch)}</span>`).join('')}<span class="ig-front"><span class="ig-front-in">${SPARKS}</span></span></span></h1>
            <p class="iw-sub">${words.map((w, i) => `<span style="--i:${i}">${esc(w)}</span>`).join(' ')}</p>
          </div>
        </div>`;
      document.body.appendChild(el);
      const covered = new Promise((r) => setTimeout(r, reduce ? 50 : 450));
      const done = new Promise((r) => {
        setTimeout(() => {
          el.classList.add('is-leaving');
          setTimeout(() => { el.remove(); r(); }, reduce ? 160 : 800);
        }, reduce ? 900 : 3500);
      });
      el.addEventListener('click', () => el.classList.add('is-leaving'));
      return { covered, done };
    },
    show() {
      const s = (App.store.state && App.store.state.settings) || {};
      const church = s.churchName || App.config.churchName;
      const ministry = s.ministryName || App.config.ministryName;
      const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const phrase = ['En', 'espíritu', 'y', 'en', 'verdad'];

      const el = document.createElement('div');
      el.className = 'intro';
      el.setAttribute('role', 'status');
      el.setAttribute('aria-label', `${ministry} ${church}`);
      el.innerHTML = `
        <div class="ig-scene ig-scene--a" aria-hidden="true">
          ${AURORA}
          <div class="ig-lockup">
            <img class="ig-lion" src="assets/logo.png" alt="">
            <span class="ig-word">
              ${Array.from(church).map((ch, i) => `<span class="ig-ch" style="--i:${i}">${ch === ' ' ? '&nbsp;' : esc(ch)}</span>`).join('')}
              <span class="ig-front"><span class="ig-front-in">${SPARKS}</span></span>
            </span>
            <span class="ig-break"></span>
            <span class="ig-pill"><span>${esc(ministry)}</span></span>
          </div>
        </div>
        <div class="ig-scene ig-scene--b" aria-hidden="true">
          <span class="ig-dots"></span>
          ${SILK('ig')}
          <p class="ig-phrase">${phrase.map((w, i) => `<span style="--i:${i}">${esc(w)}</span>`).join(' ')}</p>
          <p class="ig-sub">${esc(ministry)} ${esc(church)}</p>
        </div>
        <div class="intro-foot">
          <p class="intro-status"><span class="typing"><span></span><span></span><span></span></span> Conectando con el ministerio…</p>
          <p class="intro-hint">Toca para continuar</p>
        </div>`;
      document.body.appendChild(el);
      if (reduce) el.classList.add('is-reduced');

      let resolveReady;
      const ready = new Promise((r) => { resolveReady = r; });
      const minTime = reduce ? 600 : 4300;
      const t = setTimeout(() => resolveReady(), minTime);
      const waitTimer = setTimeout(() => el.classList.add('is-waiting'), minTime + 350);
      const skip = () => { clearTimeout(t); el.classList.add('is-skipped'); resolveReady(); };
      const onKey = (e) => { if (['Enter', ' ', 'Escape'].includes(e.key)) skip(); };
      el.addEventListener('click', skip);
      document.addEventListener('keydown', onKey);

      return {
        ready,
        leave() {
          clearTimeout(waitTimer);
          document.removeEventListener('keydown', onKey);
          el.classList.add('is-leaving');
          return new Promise((r) => setTimeout(() => { el.remove(); r(); }, reduce ? 160 : 800));
        }
      };
    }
  };
})();
