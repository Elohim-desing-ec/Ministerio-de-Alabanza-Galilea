/* =========================================================================
   GALILEA · Separación de pistas con IA (Demucs de Meta) en segundo plano
   Corre en la computadora, con la tarjeta de video (WebGPU) si hay; si no,
   con el procesador (mucho más lento).
   - El modelo (~180 MB) se descarga una sola vez y queda guardado.
   Entrada:  { type: 'separate', L, R }  (Float32Array, 44.1 kHz, estéreo)
   Salida:   { type: 'progress', phase, p } … { type: 'done', stems }
             stems = { voz: {left,right}, bateria, bajo, otros }
   ========================================================================= */
import { DemucsProcessor, } from '../vendor/demucs/processor.js';
import { CONSTANTS } from '../vendor/demucs/constants.js';

const ORT = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0/dist/';
const MODEL_CACHE = 'galilea-ia-modelo-v1';

let ort = null, proc = null, backend = '';
const post = (m, t) => self.postMessage(m, t || []);

async function loadOrt() {
  if (ort) return ort;
  ort = await import(ORT + 'ort.webgpu.min.mjs');
  ort.env.wasm.wasmPaths = ORT;
  ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 2) : 1;
  return ort;
}

/** El modelo se guarda en el navegador para no volver a descargarlo. */
async function modelBuffer() {
  const url = CONSTANTS.DEFAULT_MODEL_URL;
  let cache = null;
  try { cache = await caches.open(MODEL_CACHE); } catch (e) { cache = null; }
  const hit = cache && await cache.match(url);
  if (hit) { post({ type: 'progress', phase: 'model', p: 1, cached: true }); return hit.arrayBuffer(); }
  const res = await fetch(url);
  if (!res.ok) throw new Error('No se pudo descargar el modelo de IA. Revisa tu conexión.');
  const total = Number(res.headers.get('Content-Length')) || 180534758;
  const reader = res.body.getReader();
  const chunks = [];
  let got = 0, last = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value); got += value.length;
    const p = got / total;
    if (p - last > 0.01) { last = p; post({ type: 'progress', phase: 'model', p, mb: Math.round(got / 1048576), total: Math.round(total / 1048576) }); }
  }
  const blob = new Blob(chunks, { type: 'application/octet-stream' });
  if (cache) { try { await cache.put(url, new Response(blob)); } catch (e) { /* sin espacio: se descargará otra vez */ } }
  return blob.arrayBuffer();
}

async function ensure() {
  if (proc) return;
  await loadOrt();
  const hasGpu = !!(self.navigator && navigator.gpu && await navigator.gpu.requestAdapter().catch(() => null));
  backend = hasGpu ? 'webgpu' : 'wasm';
  post({ type: 'backend', backend });
  const buf = await modelBuffer();
  post({ type: 'progress', phase: 'load', p: 0 });
  proc = new DemucsProcessor({
    ort,
    sessionOptions: { executionProviders: hasGpu ? ['webgpu', 'wasm'] : ['wasm'], graphOptimizationLevel: 'basic' },
    onProgress: ({ progress }) => post({ type: 'progress', phase: 'separate', p: progress })
  });
  await proc.loadModel(buf);
}

self.onmessage = async (e) => {
  const d = e.data || {};
  if (d.type !== 'separate') return;
  try {
    await ensure();
    post({ type: 'progress', phase: 'separate', p: 0 });
    const r = await proc.separate(d.L, d.R);
    const stems = { voz: r.vocals, bateria: r.drums, bajo: r.bass, otros: r.other };
    const transfer = [];
    Object.values(stems).forEach((s) => transfer.push(s.left.buffer, s.right.buffer));
    post({ type: 'done', stems, backend }, transfer);
  } catch (err) {
    const msg = String((err && err.message) || err || '');
    post({ type: 'error', message: /memory|allocation|OOM|out of/i.test(msg) ? 'La computadora se quedó sin memoria. Cierra otras pestañas o prueba con una canción más corta.' : (msg || 'No se pudo separar con IA.') });
  }
};
