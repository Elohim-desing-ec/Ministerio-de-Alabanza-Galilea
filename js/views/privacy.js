/* =========================================================================
   GALILEA · Vista: Privacidad y cookies (#privacidad)
   ========================================================================= */
(function () {
  const I = App.icon, esc = App.utils.esc;
  App.views.privacidad = {
    title: 'Privacidad',
    render(root) {
      const s = App.store.state.settings;
      const who = `${s.ministryName} ${s.churchName}`;
      root.innerHTML = `
        <div class="view view--privacy">
          <header class="view-head"><div class="titles">
            <a class="back-link" href="#ajustes">${I('chevron-left', 16)} Ajustes</a>
            <h1 class="view-title">Privacidad y cookies</h1>
            <p class="muted">Cómo cuida esta app tus datos. Es una herramienta interna de ${esc(who)}.</p>
          </div></header>
          <article class="panel pv-doc">
            <h2>Qué datos usa</h2>
            <ul>
              <li><strong>Del equipo (en la base de datos del ministerio):</strong> tu nombre, tus puestos, tus fechas no disponibles, los cultos, las canciones y el chat. Solo lo ven las personas con usuario del ministerio.</li>
              <li><strong>En este dispositivo:</strong> tu sesión, tus preferencias (tema, notación, hora), una copia para abrir sin internet, <a href="#mio">Mi espacio</a> y lo del Estudio. Nada de esto se sube a la base de datos.</li>
              <li><strong>Pistas separadas con IA:</strong> se procesan en la computadora de quien las separa. Si el líder las comparte, quedan en una carpeta privada del ministerio.</li>
              <li><strong>Asistente de IA:</strong> si pones tu propia clave (Gemini, Groq…), tus preguntas van a ese servicio. Sin clave, funciona en tu dispositivo.</li>
            </ul>
            <h2>Cookies</h2>
            <ul>
              <li>La app <strong>no usa cookies de publicidad ni de rastreo</strong>, ni vende o comparte tus datos.</li>
              <li>Usa almacenamiento del navegador solo para funcionar (sesión y preferencias).</li>
              <li>Los reproductores de <strong>YouTube, Spotify, SoundCloud, Deezer, Apple Music o Drive</strong> pueden poner cookies de esos servicios. Puedes desactivarlos en <a href="#ajustes">Ajustes → Privacidad</a>: los links se abrirán en su propia app o pestaña.</li>
            </ul>
            <h2>Tus derechos</h2>
            <ul>
              <li>Puedes borrar lo guardado en este dispositivo cuando quieras desde <a href="#ajustes">Ajustes → Privacidad y datos</a>.</li>
              <li>Para corregir o eliminar tus datos del equipo, pídeselo al líder de alabanza.</li>
            </ul>
          </article>
        </div>`;
    }
  };
})();
