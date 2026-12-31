"use strict";
/* ============================================================
   MAREA PA · datos del usuario y red
   Todo se guarda en el dispositivo: ajustes y spots en localStorage;
   capturas (con foto) y pronósticos en caché en IndexedDB.
   ============================================================ */
const LS = {
  get(k, d){ try{ const v = localStorage.getItem("marea."+k); return v == null ? d : JSON.parse(v); }catch(e){ return d; } },
  set(k, v){ try{ localStorage.setItem("marea."+k, JSON.stringify(v)); return true; }catch(e){ return false; } }
};

const PREFS = Object.assign({wind:"kmh", height:"m", temp:"c", boat:15, trip:"dep", base:"oscuro", zones:true, marks:true, catches:true}, LS.get("prefs", {}));
const savePrefs = () => LS.set("prefs", PREFS);

/* ---------- Unidades ---------- */
const U = {
  windU:() => ({kmh:"km/h", kn:"nudos", mph:"mph"})[PREFS.wind],
  windV:v => v*({kmh:1, kn:.539957, mph:.621371})[PREFS.wind],
  wind:v => v == null ? "—" : Math.round(U.windV(v))+" "+U.windU(),
  hU:() => PREFS.height === "ft" ? "ft" : "m",
  hV:v => PREFS.height === "ft" ? v*3.28084 : v,
  wave:v => v == null ? "—" : U.hV(v).toFixed(1)+" "+U.hU(),
  tide:v => (v >= 0 ? "+" : "−")+Math.abs(U.hV(v)).toFixed(2)+" "+U.hU(),
  tempV:v => PREFS.temp === "f" ? v*9/5+32 : v,
  temp:(v,d=0) => v == null ? "—" : U.tempV(v).toFixed(d)+"°",
  tempU:() => PREFS.temp === "f" ? "°F" : "°C"
};

/* ---------- IndexedDB mínimo ---------- */
const DB = (() => {
  let p = null; const mem = {catches:new Map(), cache:new Map()};
  const open = () => p || (p = new Promise((ok, no) => {
    const r = indexedDB.open("marea-pa", 1);
    r.onupgradeneeded = () => { r.result.createObjectStore("catches", {keyPath:"id"}); r.result.createObjectStore("cache", {keyPath:"id"}); };
    r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
  }));
  const run = async (store, mode, fn) => {
    const db = await open();
    return new Promise((ok, no) => { const tx = db.transaction(store, mode), rq = fn(tx.objectStore(store));
      tx.oncomplete = () => ok(rq && rq.result); tx.onerror = tx.onabort = () => no(tx.error); });
  };
  return {
    persistent:true,
    async all(s){ try{ return await run(s, "readonly", o => o.getAll()); }catch(e){ DB.persistent = false; return [...mem[s].values()]; } },
    async get(s, id){ try{ return await run(s, "readonly", o => o.get(id)); }catch(e){ return mem[s].get(id); } },
    async put(s, v){ try{ await run(s, "readwrite", o => o.put(v)); return true; }catch(e){ mem[s].set(v.id, v); return false; } },
    async del(s, id){ mem[s].delete(id); try{ await run(s, "readwrite", o => o.delete(id)); }catch(e){} },
    async clear(s){ mem[s].clear(); try{ await run(s, "readwrite", o => o.clear()); }catch(e){} }
  };
})();

/* ---------- Spots guardados ---------- */
let savedSpots = [];
async function loadSaved(){
  savedSpots = LS.get("spots", null);
  if(!savedSpots){                                  // migración desde la versión anterior (visor de Claude)
    savedSpots = [];
    try{ const r = window.storage && window.storage.get && await window.storage.get("spots"); if(r && r.value) savedSpots = JSON.parse(r.value); }catch(e){}
  }
  savedSpots = savedSpots.filter(s => s && Number.isFinite(s.lat) && Number.isFinite(s.lon));
}
const sameSpot = (a, lat, lon) => Math.abs(a.lat-lat) < .002 && Math.abs(a.lon-lon) < .002;
const savedIndex = (lat, lon) => savedSpots.findIndex(s => sameSpot(s, lat, lon));
const persistSaved = () => { const ok = LS.set("spots", savedSpots); syncSoon(); return ok; };

/* ---------- Red ---------- */
class NetError extends Error { constructor(kind, msg){ super(msg); this.kind = kind; } }
async function jget(url, ms = 20000){
  const c = new AbortController(), to = setTimeout(() => c.abort(), ms);
  let r;
  try{ r = await fetch(url, {signal:c.signal}); }
  catch(e){ throw new NetError("red", "No hay conexión con el servicio de datos."); }
  finally{ clearTimeout(to); }
  const j = await r.json().catch(() => null);
  if(r.status === 429){                             // el cupo gratuito es por IP: por minuto, por hora o por día
    const why = (j && j.reason) || "", wait = /daily/i.test(why) ? "Se renueva mañana." : /hourly/i.test(why) ? "Vuelve a intentar en una hora." : "Espera un minuto y vuelve a intentar.";
    throw new NetError("limite", "Se agotó el cupo de consultas gratuitas para tu conexión. "+wait);
  }
  if(!r.ok || !j || j.error) throw new NetError("api", (j && j.reason) || "El servicio de datos respondió con error "+r.status+".");
  return j;
}
/* Fuente principal: el archivo propio con datos de NOAA (tools/noaa.py), de uso libre también comercial.
   Open-Meteo queda de respaldo y para la capa de corriente. Su plan gratuito es SÓLO para uso no comercial:
   si la app va a generar ingresos, pon OPEN_METEO en false (o contrata su plan). */
const OPEN_METEO = true;
const NOAA_URL = "https://raw.githubusercontent.com/cristian-rj/marea-pa/datos/panama.json";
const API = {
  marine:"https://marine-api.open-meteo.com/v1/marine",
  weather:"https://api.open-meteo.com/v1/forecast",
  geo:"https://geocoding-api.open-meteo.com/v1/search"
};
const coordsParam = pts => ({latitude:pts.map(p => p.lat.toFixed(4)).join(","), longitude:pts.map(p => p.lon.toFixed(4)).join(",")});
const asArray = j => Array.isArray(j) ? j : [j];
function fetchMarine(pts){
  if(!OPEN_METEO) return Promise.reject(new NetError("red", "El pronóstico no está disponible ahora mismo."));
  return jget(API.marine+"?"+new URLSearchParams({...coordsParam(pts),
    hourly:"sea_level_height_msl,wave_height,wave_period,wave_direction,sea_surface_temperature,ocean_current_velocity",
    timezone:TZ, past_days:"1", forecast_days:String(DAYS), cell_selection:"sea"})).then(asArray);
}
function fetchWeather(pts){
  if(!OPEN_METEO) return Promise.reject(new NetError("red", "El pronóstico no está disponible ahora mismo."));
  return jget(API.weather+"?"+new URLSearchParams({...coordsParam(pts),
    hourly:"temperature_2m,precipitation,precipitation_probability,weather_code,cloud_cover,pressure_msl,wind_speed_10m,wind_direction_10m,wind_gusts_10m",
    daily:"sunrise,sunset,weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max",
    timezone:TZ, past_days:"1", forecast_days:String(DAYS)})).then(asArray);
}
const geocode = name => jget(API.geo+"?"+new URLSearchParams({name, count:"10", language:"es", format:"json"}));

/* Archivo de NOAA: uno para todo el país. En memoria, luego en caché, y la red cada 2 h como mucho */
const NOAA = {D:null, at:0, failed:0, load:null};
function loadNoaa(){
  if(NOAA.D && Date.now()-NOAA.at < 2*HOUR) return Promise.resolve(NOAA.D);
  return NOAA.load || (NOAA.load = (async () => {
    const ok = D => D && D.end > Date.now()+2*24*HOUR;               // debe cubrir al menos dos días más
    const c = NOAA.D ? {doc:NOAA.D.doc, at:NOAA.at} : await DB.get("cache", "noaa");
    let D = NOAA.D || noaaOpen(c && c.doc);
    if(!(c && D && Date.now()-c.at < 2*HOUR) && Date.now()-NOAA.failed > 5*60000){
      try{ const N = noaaOpen(await jget(NOAA_URL, 25000)); if(!ok(N)) throw 0; D = N; NOAA.at = Date.now(); DB.put("cache", {id:"noaa", at:NOAA.at, doc:N.doc}); }
      catch(e){ NOAA.failed = Date.now(); }
    }else if(c) NOAA.at = c.at;
    return NOAA.D = ok(D) ? D : null;
  })().finally(() => { NOAA.load = null; }));
}

/* Pronóstico por punto, con caché de 1 h y copia para uso sin conexión.
   Varias coordenadas viajan en una sola petición. */
const FRESH = HOUR, STALE = 4*24*HOUR;
const pointKey = p => "p:"+p.lat.toFixed(3)+","+p.lon.toFixed(3);
async function loadPoints(pts){
  const out = new Array(pts.length), miss = [], inland = new Set(), now = nowPA(), D = await loadNoaa();
  await Promise.all(pts.map(async (p,i) => {
    const own = D && noaaPoint(D, p.lat, p.lon, now);
    if(own === false){ inland.add(i); return; }                       // tierra adentro
    if(own){ const old = Date.now()-D.run > 20*HOUR; out[i] = {...own, src:"noaa", run:D.run, at:old ? D.run : Date.now(), stale:old}; return; }
    const c = await DB.get("cache", pointKey(p));
    if(c && Date.now()-c.at < FRESH) out[i] = c; else miss.push({p, i, old:c});
  }));
  if(miss.length){
    try{
      const [m, w] = await Promise.all([fetchMarine(miss.map(x => x.p)), fetchWeather(miss.map(x => x.p))]);
      miss.forEach((x,k) => { out[x.i] = {id:pointKey(x.p), at:Date.now(), marine:m[k], wx:w[k]}; DB.put("cache", out[x.i]); });
    }catch(e){
      const usable = miss.filter(x => x.old && Date.now()-x.old.at < STALE);
      if(!usable.length || (pts.length === 1 && !usable.length)) throw e;
      usable.forEach(x => { out[x.i] = {...x.old, stale:true}; });
    }
  }
  return out.map((r,i) => {
    if(!r || inland.has(i)) return null;
    const st = r.station || tideStation(pts[i].lat, pts[i].lon);
    if(!r.station && st && r.marine.hourly.sea_level_height_msl.some(v => v != null)){   // la marea propia manda también sobre Open-Meteo
      const h = r.marine.hourly; r = {...r, marine:{...r.marine, hourly:{...h, sea_level_height_msl:tideSeries(st, paToUTC(parseLocal(h.time[0])), h.time.length)}}};
    }
    const F = buildForecast({lat:pts[i].lat, lon:pts[i].lon, marine:r.marine, wx:r.wx, now});
    if(F){ F.at = r.at; F.stale = !!r.stale; F.src = r.src || "open-meteo"; F.run = r.run || null; F.station = st; F.name = pts[i].n; }
    return F;
  });
}
async function pruneCache(){
  for(const c of await DB.all("cache")) if(Date.now()-c.at > STALE) DB.del("cache", c.id);
}
