/* =========================================================================
   SELAH · App instalable (PWA)
   La página se instala en el celular o la computadora como una app:
   ícono propio, pantalla completa y funciona sin internet.
   No pasa por Google Play ni App Store.
   ========================================================================= */
(function () {
  const ui = App.ui, I = App.icon;
  let deferred = null;

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e;
  });
  window.addEventListener('appinstalled', () => {
    deferred = null;
    ui.toast('App instalada. Ya la tienes en tu pantalla de inicio.');
  });

  const isStandalone = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

  const steps = (list) => `<ol class="install-steps">${list.map((s) => `<li>${s}</li>`).join('')}</ol>`;

  async function install() {
    if (isStandalone()) { ui.toast('Ya estás usando la app instalada.'); return; }
    if (deferred) {
      deferred.prompt();
      const choice = await deferred.userChoice.catch(() => ({}));
      deferred = null;
      if (choice.outcome !== 'accepted') ui.toast('Puedes instalarla cuando quieras desde Ajustes.', { kind: 'info' });
      return;
    }
    ui.modal({
      title: 'Instalar la app',
      body: isIOS()
        ? `<p class="small muted">En iPhone o iPad:</p>${steps([
            'Abre esta página en <strong>Safari</strong>.',
            `Toca el botón <strong>Compartir</strong> ${I('arrow-up', 14)} (el cuadro con la flecha).`,
            'Elige <strong>Agregar a inicio</strong>.',
            'Toca <strong>Agregar</strong>. El ícono de Galilea aparece en tu pantalla.'
          ])}`
        : `<p class="small muted">En Android (Chrome) o en la computadora (Chrome o Edge):</p>${steps([
            `Abre el menú del navegador ${I('more', 14)}.`,
            'Toca <strong>Instalar app</strong> o <strong>Agregar a la pantalla principal</strong>.',
            'Confirma. La app se abre como cualquier otra, sin la barra del navegador.'
          ])}`,
      actions: [{ label: 'Entendido', kind: 'primary' }]
    });
  }

  // ---------------------------------------------------------------------
  // Actualizaciones: la versión nueva se baja sola y se ofrece con un aviso.
  // Si la app está en segundo plano, se aplica sin molestar.
  // ---------------------------------------------------------------------
  let waitingSW = null, banner = null;
  function applyUpdate() { if (waitingSW) waitingSW.postMessage('skip'); }
  function offerUpdate(sw) {
    waitingSW = sw;
    if (document.hidden) { applyUpdate(); return; }
    if (banner) return;
    banner = document.createElement('div');
    banner.className = 'upd-banner';
    banner.setAttribute('role', 'status');
    banner.innerHTML = `<span class="upd-dot"></span><span class="grow"><strong>Hay una versión nueva</strong><span class="xsmall">Actualiza para ver las mejoras.</span></span><button class="btn btn--primary btn--sm" data-upd="go">Actualizar</button><button class="btn btn--plain btn--icon btn--sm" data-upd="later" aria-label="Después">✕</button>`;
    banner.addEventListener('click', (e) => {
      const b = e.target.closest('[data-upd]');
      if (!b) return;
      if (b.dataset.upd === 'go') { b.disabled = true; b.textContent = 'Actualizando…'; applyUpdate(); }
      else { banner.remove(); banner = null; }
    });
    document.body.appendChild(banner);
  }

  function register() {
    if (!('serviceWorker' in navigator) || !/^https?:$/.test(location.protocol)) return;
    // La versión nueva pregunta si esta pantalla sabe mostrar el aviso
    navigator.serviceWorker.addEventListener('message', (e) => { if (e.data === 'galilea-can-ask' && e.ports && e.ports[0]) e.ports[0].postMessage('yes'); });
    const hadController = !!navigator.serviceWorker.controller;
    let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || reloaded) return;
      reloaded = true;
      location.reload();
    });
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then((reg) => {
      const watch = (sw) => sw && sw.addEventListener('statechange', () => { if (sw.state === 'installed' && navigator.serviceWorker.controller) offerUpdate(sw); });
      if (reg.waiting && navigator.serviceWorker.controller) offerUpdate(reg.waiting);
      watch(reg.installing);
      reg.addEventListener('updatefound', () => watch(reg.installing));
      const check = () => reg.update().catch(() => {});
      setInterval(check, 30 * 60 * 1000);      // cada 30 minutos con la app abierta
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) { if (waitingSW) applyUpdate(); }   // en segundo plano: aplicar
        else check();                                            // al volver: buscar
      });
    }).catch(() => { /* sin modo sin conexión */ });
  }

  App.pwa = { install, isStandalone, isIOS, register, applyUpdate };
})();
