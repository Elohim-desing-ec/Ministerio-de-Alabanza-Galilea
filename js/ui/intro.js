/* =========================================================================
   GALILEA · Intro al abrir la app (película de marca en blanco y negro)
   1. "Todo • cambia"  2. "Su amor no."  3. barrido de luz: "Por eso adoramos."
   4. la estrella  5. estrella + "Galilea" + "Ministerio de Alabanza".
   (Las piezas AURORA, SILK y la bienvenida también las usan otras pantallas.)
   ---- historial: antes era estilo "lanzamiento" ----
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


  // Ondas de seda (también las usa la pantalla de entrada)
  // (son imágenes ya desenfocadas: el celular no tiene que calcular desenfoques,
  //  que es lo que hacía parpadear los fondos)
  const SILK = () => `<img class="ig-silk" src="assets/silk.webp" alt="" aria-hidden="true" decoding="async">`;

  // Aurora completa (también la usa la pantalla de entrada)
  const AURORA = `<div class="ig-aurora"><img class="ig-aurora-img" src="assets/aurora.webp" alt="" decoding="async"></div>`;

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
      const covered = new Promise((r) => setTimeout(r, reduce ? 50 : 600));
      const done = new Promise((r) => {
        setTimeout(() => {
          el.classList.add('is-leaving');
          setTimeout(() => { el.remove(); r(); }, reduce ? 160 : 1000);
        }, reduce ? 900 : 4600);
      });
      el.addEventListener('click', () => el.classList.add('is-leaving'));
      return { covered, done };
    },
    show() {
      const s = (App.store.state && App.store.state.settings) || {};
      const church = s.churchName || App.config.churchName;
      const ministry = s.ministryName || App.config.ministryName;
      const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      const el = document.createElement('div');
      el.className = 'intro intro--film';
      el.setAttribute('role', 'status');
      el.setAttribute('aria-label', `${ministry} ${church}`);
      // Intro tipo película de marca (blanco, negro y plata): frases con letra
      // normal + cursiva elegante, un barrido de luz, el logo y el nombre.
      el.innerHTML = `
        <div class="ix-scene ix-1" aria-hidden="true">
          <p class="ix-line"><span class="ix-sans ix-a">Todo</span><span class="ix-dot"></span><span class="ix-serif ix-b">cambia</span></p>
        </div>
        <div class="ix-scene ix-2" aria-hidden="true">
          <p class="ix-line"><span class="ix-serif ix-muted ix-a">Su amor</span> <span class="ix-sans ix-b">no.</span></p>
        </div>
        <div class="ix-scene ix-3" aria-hidden="true">
          <span class="ix-sweep"></span>
          <p class="ix-line ix-big"><span class="ix-sans">Por eso</span> <span class="ix-serif">adoramos.</span></p>
        </div>
        <div class="ix-scene ix-4" aria-hidden="true">
          <div class="ix-floor">${AURORA}</div>
          <img class="ix-star" src="assets/logo.png" alt="">
        </div>
        <div class="ix-scene ix-5" aria-hidden="true">
          <div class="ix-floor">${AURORA}</div>
          <div class="ix-lockup">
            <img class="ix-logo" src="assets/logo.png" alt="">
            <span class="ix-name">${esc(church)}</span>
          </div>
          <span class="ix-pill">${esc(ministry)}</span>
        </div>
        <div class="intro-foot">
          <p class="intro-status"><span class="typing"><span></span><span></span><span></span></span> Conectando con el ministerio…</p>
          <p class="intro-hint">Toca para continuar</p>
        </div>`;
      document.body.appendChild(el);
      if (reduce) el.classList.add('is-reduced');

      let resolveReady;
      const ready = new Promise((r) => { resolveReady = r; });
      const minTime = reduce ? 600 : 8700;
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
          return new Promise((r) => setTimeout(() => { el.remove(); r(); }, reduce ? 160 : 1000));
        }
      };
    }
  };
})();
