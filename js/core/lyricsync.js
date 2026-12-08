/* =========================================================================
   GALILEA · Letra a la par de la música
   Con la pista de VOZ separada con IA:
   1. Frases: dónde canta y dónde respira/calla (energía de la voz).
   2. Reparto: cada línea de la letra (en el orden del arreglo) se ubica en
      las frases según su largo (sílabas). Programación dinámica: una frase
      puede llevar varias líneas, una línea puede ocupar varias frases, y se
      permiten adornos del cantante (frases sin línea) o líneas no cantadas.
   3. El líder puede marcarlo a mano (karaoke) y queda para todo el equipo.
   ========================================================================= */
(function () {
  const C = App.chords;

  /** Líneas de letra en el mismo orden en que se dibujan (con el arreglo). */
  function lines(song) {
    if (!song || !song.chart) return [];
    const out = [];
    C.orderedSections(song.chart, song.arrangement).forEach((sec) => {
      sec.lines.forEach((l) => {
        if (l.type !== 'lyric' && l.type !== 'text') return;
        const text = (l.type === 'lyric' ? l.segs.map((s) => s.text).join('') : l.text).replace(/\s+/g, ' ').trim();
        if (!text) return;
        out.push({ text, syl: syllables(text) });
      });
    });
    return out;
  }

  /** Sílabas aproximadas (grupos de vocales) — suficiente para medir el largo. */
  function syllables(t) {
    const m = App.utils.normalize(t).match(/[aeiouy]+/g);
    return Math.max(1, m ? m.length : 1);
  }

  /** Frases cantadas en la pista de voz → [[inicio, fin], …] en segundos. */
  function phrases(samples, sr) {
    const hop = Math.round(sr * 0.0116), win = hop * 2;
    const n = Math.max(0, Math.floor((samples.length - win) / hop));
    if (n < 10) return [];
    const db = new Float32Array(n);
    for (let f = 0; f < n; f++) {
      let s = 0;
      const o = f * hop;
      for (let i = 0; i < win; i++) { const x = samples[o + i]; s += x * x; }
      db[f] = 10 * Math.log10(s / win + 1e-10);
    }
    const sorted = Float32Array.from(db).sort();
    const pct = (p) => sorted[Math.min(n - 1, Math.floor(p * n))];
    const floor = pct(0.15), loud = pct(0.95);
    if (loud - floor < 6) return []; // casi no hay voz
    const thr = floor + (loud - floor) * 0.38;
    // Suavizado (mediana de 5) para no cortar por consonantes
    const on = new Uint8Array(n);
    for (let f = 0; f < n; f++) {
      let c = 0;
      for (let k = -2; k <= 2; k++) { const g = f + k; if (g >= 0 && g < n && db[g] > thr) c++; }
      on[f] = c >= 3 ? 1 : 0;
    }
    const t = (f) => (f * hop + win / 2) / sr;
    let segs = [];
    let start = -1;
    for (let f = 0; f <= n; f++) {
      if (f < n && on[f]) { if (start < 0) start = f; }
      else if (start >= 0) { segs.push([t(start), t(f - 1)]); start = -1; }
    }
    // Unir cortes muy cortos (respiraciones dentro de la palabra) y quitar ruidos
    const merged = [];
    segs.forEach((s) => {
      const last = merged[merged.length - 1];
      if (last && s[0] - last[1] < 0.16) last[1] = s[1]; else merged.push(s.slice());
    });
    segs = merged.filter((s) => s[1] - s[0] >= 0.22);
    return segs.map((s) => [Math.round(s[0] * 1000) / 1000, Math.round(s[1] * 1000) / 1000]);
  }

  /**
   * Ubica cada línea en el tiempo. Devuelve un arreglo de segundos (uno por
   * línea, en orden) o null si no hay con qué.
   */
  function auto(lineList, ph) {
    const n = lineList.length, m = ph.length;
    if (!n || m < 2) return null;
    const totalSyl = lineList.reduce((a, l) => a + l.syl, 0);
    const totalVoice = ph.reduce((a, p) => a + (p[1] - p[0]), 0);
    const rate = totalVoice / totalSyl;
    const sylFrom = new Float64Array(n + 1);
    for (let i = 0; i < n; i++) sylFrom[i + 1] = sylFrom[i] + lineList[i].syl;

    const INF = 1e18, W = m + 1;
    const dp = new Float64Array((n + 1) * W).fill(INF);
    const how = new Int32Array((n + 1) * W).fill(-1); // codifica (a, b, tipo)
    dp[0] = 0;
    const SKIP_PHRASE = 0.9, SKIP_LINE = 2.2, EXTRA = 0.18;
    for (let i = 0; i <= n; i++) {
      for (let j = 0; j <= m; j++) {
        const cur = dp[i * W + j];
        if (cur >= INF) continue;
        // Frase sin línea (adorno, coro de fondo, "oh oh")
        if (j < m) {
          const c = cur + SKIP_PHRASE * Math.min(1, (ph[j][1] - ph[j][0]) / 1.5 + 0.3);
          if (c < dp[i * W + j + 1]) { dp[i * W + j + 1] = c; how[i * W + j + 1] = 1000; }
        }
        // Línea no cantada
        if (i < n) {
          const c = cur + SKIP_LINE;
          if (c < dp[(i + 1) * W + j]) { dp[(i + 1) * W + j] = c; how[(i + 1) * W + j] = 2000; }
        }
        // a líneas en b frases
        for (let a = 1; a <= 3 && i + a <= n; a++) {
          for (let b = 1; b <= 3 && j + b <= m; b++) {
            const actual = ph[j + b - 1][1] - ph[j][0];
            const expected = rate * (sylFrom[i + a] - sylFrom[i]);
            const r = Math.log(Math.max(0.05, actual) / Math.max(0.05, expected));
            const c = cur + r * r + EXTRA * (a - 1 + b - 1);
            const k = (i + a) * W + j + b;
            if (c < dp[k]) { dp[k] = c; how[k] = a * 10 + b; }
          }
        }
      }
    }
    // Reconstruir
    const times = new Array(n).fill(null);
    let i = n, j = m;
    while (i > 0 || j > 0) {
      const h = how[i * W + j];
      if (h < 0) break;
      if (h === 1000) { j--; continue; }
      if (h === 2000) { i--; continue; }
      const a = Math.floor(h / 10), b = h % 10;
      const s = ph[j - b][0], e = ph[j - 1][1];
      const tot = sylFrom[i] - sylFrom[i - a];
      for (let k = 0; k < a; k++) times[i - a + k] = s + (e - s) * ((sylFrom[i - a + k] - sylFrom[i - a]) / tot);
      i -= a; j -= b;
    }
    // Líneas no cantadas: entre la anterior y la siguiente
    for (let k = 0; k < n; k++) {
      if (times[k] != null) continue;
      const prev = k > 0 ? times[k - 1] : 0;
      let next = null;
      for (let q = k + 1; q < n; q++) if (times[q] != null) { next = times[q]; break; }
      times[k] = next != null ? (prev + next) / 2 : prev + 2;
    }
    for (let k = 1; k < n; k++) if (times[k] < times[k - 1]) times[k] = times[k - 1] + 0.05;
    return times.map((x) => Math.max(0, Math.round(x * 100) / 100));
  }

  /** Índice de la línea que suena en t (con un pequeño adelanto para leer). */
  function lineAt(times, t, lead = 0.15) {
    if (!times || !times.length) return -1;
    let lo = 0, hi = times.length - 1, ans = -1;
    while (lo <= hi) { const mid = (lo + hi) >> 1; if (times[mid] <= t + lead) { ans = mid; lo = mid + 1; } else hi = mid - 1; }
    return ans;
  }

  App.lyricSync = { lines, syllables, phrases, auto, lineAt };
})();
