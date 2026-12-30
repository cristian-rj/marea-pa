"use strict";
/* Hilo del identificador: BioCLIP (MIT, Imageomics Institute) en ONNX int8 + clasificador lineal propio de 84 especies.
   La foto se procesa aquí, en el dispositivo; no se envía a ningún sitio. */
importScripts("../vendor/ort/ort.wasm.min.js");
ort.env.wasm.wasmPaths = new URL("../vendor/ort/", self.location.href).href;
ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency||1) : 1;
const STORE = "marea-modelo-v1", MEAN = [.48145466,.4578275,.40821073], STD = [.26862954,.26130258,.27577711];
let K = null, S = null, W = null, C = null;
const bytes = s => new Int8Array(Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer);

async function download(m, say){
  const c = await caches.open(STORE).catch(() => null), hit = c && await c.match(m.url);
  if(hit) return hit.arrayBuffer();
  const r = await fetch(m.url); if(!r.ok) throw new Error("El servidor del modelo respondió con error "+r.status+".");
  const buf = new Uint8Array(m.bytes), rd = r.body.getReader(); let n = 0, last = 0;
  for(;;){ const {done, value} = await rd.read(); if(done) break; if(n+value.length > m.bytes) throw new Error("El modelo descargado no es el esperado."); buf.set(value, n); n += value.length;
    if(n-last > 1e6){ last = n; say(n/m.bytes); } }
  const h = [...new Uint8Array(await crypto.subtle.digest("SHA-256", buf))].map(b => b.toString(16).padStart(2,"0")).join("");
  if(n !== m.bytes || h !== m.sha256) throw new Error("La descarga llegó incompleta. Vuelve a intentar.");
  if(c) await c.put(m.url, new Response(buf)).catch(() => {});        // sin espacio: funciona igual, pero habrá que descargarlo otra vez
  return buf.buffer;
}
async function ready(say){
  if(S) return;
  K = K || await (await fetch("../data/fish-id.json")).json(); W = bytes(K.w); C = bytes(K.cen);
  const buf = await download(K.model, f => say({step:"descarga", f})); say({step:"prepara"});
  S = await ort.InferenceSession.create(buf, {executionProviders:["wasm"]});
}
/* Dos vistas de la foto: recorte central y foto completa ajustada al cuadro (los peces son alargados) */
function view(bmp, squash){
  const N = 224, c = new OffscreenCanvas(N,N), x = c.getContext("2d", {willReadFrequently:true}); x.imageSmoothingQuality = "high";
  if(squash) x.drawImage(bmp, 0, 0, N, N); else { const s = Math.min(bmp.width, bmp.height); x.drawImage(bmp, (bmp.width-s)/2, (bmp.height-s)/2, s, s, 0, 0, N, N); }
  return x.getImageData(0,0,N,N).data;
}
/* Reducir a la mitad varias veces evita el dentado al pasar de fotos grandes a 224 px */
async function shrink(bmp){
  while(Math.min(bmp.width, bmp.height) > 560) bmp = await createImageBitmap(bmp, {resizeWidth:Math.round(bmp.width/2), resizeHeight:Math.round(bmp.height/2), resizeQuality:"high"});
  return bmp;
}
async function embed(blob){
  const bmp = await shrink(await createImageBitmap(blob)), T = 224*224, X = new Float32Array(2*3*T);
  [view(bmp,false), view(bmp,true)].forEach((d,b) => { for(let i=0;i<T;i++) for(let k=0;k<3;k++) X[b*3*T+k*T+i] = (d[i*4+k]/255-MEAN[k])/STD[k]; });
  const o = await S.run({pixel_values:new ort.Tensor("float32", X, [2,3,224,224])}), e = o.image_embeds.data, D = K.dim, v = new Float32Array(D);
  for(let b=0;b<2;b++){ let n = 0; for(let i=0;i<D;i++) n += e[b*D+i]**2; n = Math.sqrt(n); for(let i=0;i<D;i++) v[i] += e[b*D+i]/n; }
  const n = Math.hypot(...v); return v.map(q => q/n);
}
function classify(v, coast){
  const D = K.dim, z = v.map((q,i) => q-K.mu[i]), n = Math.hypot(...z), L = []; let near = -1;
  K.species.forEach((s,j) => {
    let a = 0, c = 0; for(let i=0;i<D;i++){ a += W[j*D+i]*z[i]; c += C[j*D+i]*v[i]; }
    near = Math.max(near, c*K.censcale); L.push(coast && s[3] !== "b" && s[3] !== coast ? -Infinity : a*K.scale[j]/n+K.bias[j]);
  });
  const mx = Math.max(...L), P = L.map(q => Math.exp(q-mx)), sum = P.reduce((a,b) => a+b, 0), G = new Map();
  K.species.forEach(([sci, es, key],j) => { const p = P[j]/sum, id = key || "otro:"+sci, g = G.get(id) || {key, p:0, top:0}; g.p += p; if(p >= g.top){ g.top = p; g.sci = sci; g.es = es; } G.set(id, g); });
  return {fish:near >= K.reject, near, list:[...G.values()].sort((a,b) => b.p-a.p).slice(0,3)};
}
self.onmessage = async e => {
  const {id, blob, coast} = e.data, say = m => self.postMessage({id, ...m});
  try{ await ready(say); say({step:"mira"}); say({step:"listo", ...classify(await embed(blob), coast)}); }
  catch(err){ say({step:"error", msg:err instanceof TypeError ? "No se pudo descargar el modelo. Revisa tu conexión." : err.message || "No se pudo analizar la foto."}); }
};
