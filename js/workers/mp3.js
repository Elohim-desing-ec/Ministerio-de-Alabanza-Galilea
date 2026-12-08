/* =========================================================================
   GALILEA · Comprime una pista a MP3 (para guardarla y compartirla)
   Entrada: { left, right, sr, kbps }  ·  Salida: { type: 'done', blob }
   ========================================================================= */
importScripts('../vendor/lamejs/lame.min.js');

self.onmessage = (e) => {
  const { left, right, sr = 44100, kbps = 96 } = e.data || {};
  try {
    const enc = new lamejs.Mp3Encoder(2, sr, kbps);
    const toI16 = (f, from, to) => { const o = new Int16Array(to - from); for (let i = from; i < to; i++) { const s = Math.max(-1, Math.min(1, f[i])); o[i - from] = s < 0 ? s * 32768 : s * 32767; } return o; };
    // lamejs trabaja de a 1152 muestras (un cuadro MP3); bloques más grandes se pierden
    const BLOCK = 1152, parts = [];
    const L16 = toI16(left, 0, left.length), R16 = toI16(right, 0, right.length);
    let k = 0;
    for (let i = 0; i < L16.length; i += BLOCK) {
      const out = enc.encodeBuffer(L16.subarray(i, i + BLOCK), R16.subarray(i, i + BLOCK));
      if (out.length) parts.push(new Uint8Array(out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength)));
      if (++k % 400 === 0) self.postMessage({ type: 'progress', p: i / L16.length });
    }
    const tail = enc.flush();
    if (tail.length) parts.push(new Uint8Array(tail));
    self.postMessage({ type: 'done', blob: new Blob(parts, { type: 'audio/mpeg' }) });
  } catch (err) {
    self.postMessage({ type: 'error', message: (err && err.message) || 'No se pudo comprimir la pista.' });
  }
};
