/* =========================================================================
   GALILEA · Pistas con IA (como Moises)
   - Separa voz, batería, bajo y otros con Demucs (js/workers/demucs.js),
     en la computadora, gratis.
   - Comprime cada pista a MP3 (js/workers/mp3.js).
   - El líder las comparte: quedan en Supabase Storage (carpeta privada
     "galilea-pistas") ligadas a la canción del repertorio, y todo el equipo
     las escucha desde el celular sin procesar nada.
   ========================================================================= */
(function () {
  const BUCKET = 'galilea-pistas';
  const STEMS = ['voz', 'bateria', 'bajo', 'otros'];

  /** La IA se corre en computadora (en el celular se queda sin memoria). */
  const isDesktop = () => window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const hasGpu = () => !!navigator.gpu;
  const canSeparate = () => isDesktop() && typeof Worker !== 'undefined';

  /** Decodifica a 44.1 kHz estéreo (lo que pide el modelo). */
  async function decode44(blob) {
    const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    const ctx = new OAC(2, 1, 44100);
    const ab = await blob.arrayBuffer();
    return new Promise((res, rej) => { const p = ctx.decodeAudioData(ab, res, rej); if (p && p.catch) p.catch(rej); });
  }

  /** Decodifica una pista MP3 para reproducirla (menos memoria en el celular). */
  async function decodeStem(blob) {
    const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    const sr = isDesktop() ? 44100 : 22050;
    let ctx;
    try { ctx = new OAC(2, 1, sr); } catch (e) { ctx = App.practice.audio(); }
    const ab = await blob.arrayBuffer();
    return new Promise((res, rej) => { const p = ctx.decodeAudioData(ab, res, rej); if (p && p.catch) p.catch(rej); });
  }

  /**
   * Separa un AudioBuffer (44.1 kHz) en 4 pistas.
   * onProgress(phase, p, info): phase = 'model' (descarga) | 'load' | 'separate'
   */
  function separate(buf, onProgress = () => {}) {
    return new Promise((resolve, reject) => {
      let w;
      try { w = new Worker('js/workers/demucs.js', { type: 'module' }); } catch (e) { reject(new Error('Este navegador no puede usar la IA. Usa Chrome o Edge actualizados en una computadora.')); return; }
      let backend = '';
      w.onmessage = (e) => {
        const d = e.data || {};
        if (d.type === 'backend') backend = d.backend;
        if (d.type === 'progress') onProgress(d.phase, d.p, Object.assign({ backend }, d));
        if (d.type === 'done') { w.terminate(); resolve({ stems: d.stems, backend: d.backend || backend }); }
        if (d.type === 'error') { w.terminate(); reject(new Error(d.message)); }
      };
      w.onerror = (e) => { w.terminate(); reject(new Error((e && e.message) || 'La IA no pudo procesar la canción.')); };
      const L = buf.getChannelData(0).slice();
      const R = (buf.numberOfChannels > 1 ? buf.getChannelData(1) : buf.getChannelData(0)).slice();
      w.postMessage({ type: 'separate', L, R }, [L.buffer, R.buffer]);
    });
  }

  /** Comprime las 4 pistas a MP3 en paralelo. */
  function encode(stems, sr = 44100, onProgress = () => {}) {
    const prog = {};
    const report = () => onProgress(STEMS.reduce((a, k) => a + (prog[k] || 0), 0) / STEMS.length);
    return Promise.all(STEMS.map((k) => new Promise((resolve, reject) => {
      const w = new Worker('js/workers/mp3.js');
      w.onmessage = (e) => {
        const d = e.data || {};
        if (d.type === 'progress') { prog[k] = d.p; report(); }
        if (d.type === 'done') { prog[k] = 1; report(); w.terminate(); resolve([k, d.blob]); }
        if (d.type === 'error') { w.terminate(); reject(new Error(d.message)); }
      };
      w.onerror = (e) => { w.terminate(); reject(new Error((e && e.message) || 'No se pudo comprimir.')); };
      w.postMessage({ left: stems[k].left, right: stems[k].right, sr, kbps: 96 });
    }))).then((pairs) => Object.fromEntries(pairs));
  }

  // ---------------------------------------------------------------------
  // Compartir con el equipo (Supabase Storage)
  // ---------------------------------------------------------------------
  const client = () => (App.cloud && App.cloud.enabled && App.cloud.client ? App.cloud.client() : null);
  const canShare = () => !!client() && App.model.isLeader();

  async function upload(songId, blobs, onProgress = () => {}) {
    const c = client();
    if (!c) throw new Error('Para compartir las pistas hace falta la base de datos del ministerio.');
    const files = {};
    let n = 0;
    for (const k of STEMS) {
      const path = `${songId}/${k}.mp3`;
      const { error } = await c.storage.from(BUCKET).upload(path, blobs[k], { upsert: true, contentType: 'audio/mpeg', cacheControl: '31536000' });
      if (error) throw new Error(/bucket|not found/i.test(error.message) ? 'Falta activar el espacio de pistas en la base de datos.' : `No se pudo subir la pista: ${error.message}`);
      files[k] = path;
      onProgress(++n / STEMS.length);
    }
    return files;
  }

  async function download(meta, onProgress = () => {}) {
    const c = client();
    if (!c) throw new Error('Sin conexión con la base de datos del ministerio.');
    const out = {};
    let n = 0;
    for (const k of STEMS) {
      const path = meta.files && meta.files[k];
      if (!path) continue;
      const { data, error } = await c.storage.from(BUCKET).download(path);
      if (error || !data) throw new Error('No se pudieron descargar las pistas. Revisa tu conexión.');
      out[k] = data;
      onProgress(++n / STEMS.length);
    }
    return out;
  }

  async function removeShared(meta) {
    const c = client();
    if (!c || !meta || !meta.files) return;
    await c.storage.from(BUCKET).remove(Object.values(meta.files));
  }

  /** Mezcla de bajo + otros (sin voz ni batería) para reconocer mejor los acordes. */
  function harmonicMono(stems) {
    const a = stems.bajo, b = stems.otros, n = a.left.length, out = new Float32Array(n);
    for (let i = 0; i < n; i++) out[i] = (a.left[i] + a.right[i] + b.left[i] + b.right[i]) * 0.25;
    return out;
  }

  App.stemsAI = { BUCKET, STEMS, isDesktop, hasGpu, canSeparate, canShare, decode44, decodeStem, separate, encode, upload, download, removeShared, harmonicMono };
})();
