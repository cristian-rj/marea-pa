"use strict";
/* ============================================================
   MAREA PA · fuentes propias
   1 · Marea armónica: se calcula en el teléfono, sirve para cualquier fecha y sin internet.
   2 · Viento, lluvia, olas y agua: NOAA GFS y GFS-Wave, que tools/noaa.py publica cada 6 h.
   Ambas devuelven los datos con la misma forma que usa js/engine.js.
   ============================================================ */

/* ---------- 1 · Marea ---------- */
const TIDE_MAX_KM = 150;
const _pred = {};
function predictor(ref){
  const r = TIDES.ref[ref];
  return _pred[ref] || (_pred[ref] = Slackwater.createTidePredictor(r.hc.map(([name, amplitude, phase]) => ({name, amplitude, phase})), {nodeCorrections:r.nodal}));
}
/* Estaciones de la misma costa, ponderadas por cercanía: la marea cambia de forma continua entre ellas */
function tideStation(lat, lon){
  const car = coastOf(lat, lon) === "caribe";
  const near = TIDES.stations.filter(s => (s[3] === "cristobal") === car)
    .map(([n, la, lo, ref, k, dt]) => ({n, ref, k, dt, km:haversine(lat, lon, la, lo)})).sort((a,b) => a.km-b.km);
  if(!near.length || near[0].km > TIDE_MAX_KM) return null;
  const use = near.slice(0,3), w = use.map(s => 1/Math.pow(s.km+2, 2)), sum = w.reduce((a,b) => a+b, 0), refs = {};
  use.forEach((s,i) => { const q = w[i]/sum, r = refs[s.ref] || (refs[s.ref] = {w:0, k:0, dt:0}); r.w += q; r.k += q*s.k; r.dt += q*s.dt; });
  for(const r of Object.values(refs)) r.dt /= r.w;
  return {name:near[0].n, km:near[0].km, refs};
}
/* Altura sobre el nivel medio, en metros, cada `step` minutos desde ms0 (UTC) */
function tideSeries(st, ms0, n, step = 60){
  const H = new Array(n).fill(0);
  for(const [ref, r] of Object.entries(st.refs)){
    const a = ms0 - r.dt*60000;
    const s = predictor(ref).getTimelinePrediction({start:new Date(a), end:new Date(a + (n-1)*step*60000 + 1000), timeFidelity:step*60});
    for(let i=0;i<n;i++) H[i] += r.k*s[i].level;
  }
  return H;
}
/* Pleamares y bajamares de `days` días desde una medianoche de Panamá */
function tideTable(lat, lon, from, days){
  const st = tideStation(lat, lon); if(!st) return null;
  const step = 15, ms0 = paToUTC(dayStart(from)) - step*60000, H = tideSeries(st, ms0, days*96+2, step), out = [];
  for(let d=0; d<days; d++) out.push({date:addDays(dayStart(from), d), ex:[]});
  for(let i=1;i<H.length-1;i++){
    const hi = H[i] >= H[i-1] && H[i] > H[i+1], lo = H[i] <= H[i-1] && H[i] < H[i+1]; if(!hi && !lo) continue;
    const den = H[i-1]-2*H[i]+H[i+1], x = den ? clamp(.5*(H[i-1]-H[i+1])/den, -.5, .5) : 0;
    const time = utcToPA(ms0 + (i+x)*step*60000), day = out[Math.round((dayStart(time)-out[0].date)/86400000)];
    if(day) day.ex.push({type:hi?"alta":"baja", time, height:H[i]-.25*(H[i-1]-H[i+1])*x});
  }
  out.forEach(d => { const h = d.ex.map(e => e.height); d.range = h.length > 1 ? Math.max(...h)-Math.min(...h) : 0; });
  return {station:st, days:out};
}

/* ---------- Salida y puesta de sol ---------- */
function sunAlt(ms, lat, lon){
  const d = daysJ2000(ms), l = sunLon(d)*RAD, e = 23.439*RAD, ra = Math.atan2(Math.cos(e)*Math.sin(l), Math.cos(l)), dec = Math.asin(Math.sin(e)*Math.sin(l));
  const H = (norm360(280.46062 + 360.98564737*d) + lon)*RAD - ra;
  return Math.asin(Math.sin(lat*RAD)*Math.sin(dec) + Math.cos(lat*RAD)*Math.cos(dec)*Math.cos(H))/RAD;
}
function sunTimes(day, lat, lon){
  const m = paToUTC(dayStart(day)), cross = (a, b, up) => {
    for(let k=0;k<22;k++){ const c = (a+b)/2; (sunAlt(c, lat, lon) > -.833) === up ? b = c : a = c; }
    return utcToPA(a);
  };
  return {sunrise:cross(m+3*HOUR, m+10*HOUR, true), sunset:cross(m+14*HOUR, m+21*HOUR, false)};
}

/* ---------- 2 · NOAA ---------- */
function noaaOpen(doc){
  if(!doc || doc.v !== 1 || !doc.f || !doc.grid) return null;
  const G = doc.grid, t0 = Date.parse(doc.start), D = {doc, G, t0, run:Date.parse(doc.run), end:t0+(doc.n-1)*doc.dh*HOUR, c:{}};
  if(!Number.isFinite(t0) || !Number.isFinite(D.run)) return null;
  for(const k in doc.f){ const s = doc.scale[k]; D.c[k] = doc.f[k].map(a => { if(!a) return null; let x = 0; return a.map(d => (x += d)/s); }); }
  return D;
}
/* Celdas y pesos para un punto. En el mar se descartan las celdas de tierra y, si no queda ninguna, vale la más próxima. */
function noaaCells(D, k, lat, lon, maxKm = 40){
  const G = D.G, x = (lon-G.lon0)/G.step, y = (lat-G.lat0)/G.step;
  if(x < 0 || y < 0 || x > G.nx-1 || y > G.ny-1) return null;
  const x0 = Math.min(Math.floor(x), G.nx-2), y0 = Math.min(Math.floor(y), G.ny-2), fx = x-x0, fy = y-y0, out = []; let sum = 0;
  for(const [dx,dy,w] of [[0,0,(1-fx)*(1-fy)],[1,0,fx*(1-fy)],[0,1,(1-fx)*fy],[1,1,fx*fy]]){
    const c = D.c[k][(y0+dy)*G.nx+x0+dx]; if(c && w > 0){ out.push([c,w]); sum += w; }
  }
  if(sum > .15) return out.map(([c,w]) => [c, w/sum]);
  let best = null, bd = maxKm;
  for(let j=Math.max(0,y0-2);j<=Math.min(G.ny-1,y0+3);j++) for(let i=Math.max(0,x0-2);i<=Math.min(G.nx-1,x0+3);i++){
    const c = D.c[k][j*G.nx+i]; if(!c) continue; const d = haversine(lat, lon, G.lat0+j*G.step, G.lon0+i*G.step); if(d < bd){ bd = d; best = c; } }
  return best && [[best,1]];
}
function noaaAt(D, cells, ms, stair){                  // lineal entre pasos; la lluvia es la media del tramo que contiene la hora
  if(!cells) return null;
  const q = (ms-D.t0)/(D.doc.dh*HOUR); if(q < 0 || q > D.doc.n-1) return null;
  const i = stair ? Math.ceil(q) : Math.min(Math.floor(q), D.doc.n-2), f = stair ? 0 : q-i;
  let s = 0; for(const [c,w] of cells) s += w*(f ? c[i]+(c[i+1]-c[i])*f : c[i]);
  return s;
}
/* Código WMO a partir de lluvia (mm/h), nubes (%) e inestabilidad (CAPE, J/kg) */
function skyCode(rain, cloud, cape){
  if(rain == null) return null;
  if(rain >= 2 && cape >= 1500) return 95;
  return rain >= 4 ? 65 : rain >= 1.2 ? 63 : rain >= .3 ? 61 : rain >= .1 ? 51 : cloud >= 85 ? 3 : cloud >= 45 ? 2 : cloud >= 15 ? 1 : 0;
}
const r1 = v => v == null ? null : Math.round(v*10)/10, r2 = v => v == null ? null : Math.round(v*100)/100;
const fromDir = (u, v) => norm360(Math.atan2(-u, -v)/RAD);
/* {marine, wx} de un punto, con la forma de Open-Meteo. false: tierra adentro · null: fuera de cobertura */
function noaaPoint(D, lat, lon, now){
  const G = D.G; if(lat < G.lat0 || lon < G.lon0 || lat > G.lat0+(G.ny-1)*G.step || lon > G.lon0+(G.nx-1)*G.step) return null;
  const st = tideStation(lat, lon); if(!st) return null;
  const C = {}; for(const k in D.c) C[k] = noaaCells(D, k, lat, lon);
  if(!C.wave) return false;
  const a = paToUTC(addDays(dayStart(now), -1)), n = Math.min((DAYS+1)*24, Math.floor((D.end-a)/HOUR)+1); if(n < 48) return null;
  const T = [...Array(n)].map((_,i) => a+i*HOUR), get = (k, stair) => T.map(t => noaaAt(D, C[k], t, stair));
  const u = get("u"), v = get("v"), rain = get("rain", true), cloud = get("cloud"), cape = get("cape", true), temp = get("temp").map(r1), time = T.map(t => fmtIso(utcToPA(t)));
  const code = rain.map((r,i) => skyCode(r, cloud[i], cape[i]));
  const hourly = {time, temperature_2m:temp, precipitation:rain.map(r1), weather_code:code, cloud_cover:cloud.map(x => x == null ? null : Math.round(clamp(x,0,100))),
    pressure_msl:get("pres").map(x => x == null ? null : r1(1000+x)), wind_speed_10m:u.map((x,i) => x == null ? null : r1(Math.hypot(x, v[i]))),
    wind_direction_10m:u.map((x,i) => x == null ? null : Math.round(fromDir(x, v[i]))), wind_gusts_10m:null};
  hourly.wind_gusts_10m = get("gust").map((g,i) => g == null ? null : r1(Math.max(g, hourly.wind_speed_10m[i])));
  const daily = {time:[], sunrise:[], sunset:[], weather_code:[], temperature_2m_max:[], temperature_2m_min:[], precipitation_sum:[], precipitation_probability_max:[]};
  for(let i=0;i<n;i+=24){
    const d = utcToPA(T[i]), s = sunTimes(d, lat, lon), own = x => x.slice(i, i+24).filter(q => q != null), tt = own(temp), cc = own(code);
    daily.time.push(dayKey(d)); daily.sunrise.push(fmtIso(s.sunrise)); daily.sunset.push(fmtIso(s.sunset));
    daily.weather_code.push(cc.length ? Math.max(...cc) : null); daily.temperature_2m_max.push(tt.length ? Math.max(...tt) : null); daily.temperature_2m_min.push(tt.length ? Math.min(...tt) : null);
    daily.precipitation_sum.push(r1(own(rain).reduce((p,q) => p+q, 0))); daily.precipitation_probability_max.push(null);
  }
  const deg = C.wdir && C.wdir.reduce((p,q) => q[1] > p[1] ? q : p);   // las direcciones no se promedian: manda la celda con más peso
  return {station:st, wx:{latitude:lat, longitude:lon, hourly, daily}, marine:{latitude:lat, longitude:lon, hourly:{time, sea_level_height_msl:tideSeries(st, a, n).map(x => Math.round(x*1000)/1000),
    wave_height:get("wave").map(r2), wave_period:get("per").map(r1), wave_direction:T.map(t => { const q = Math.round((t-D.t0)/(D.doc.dh*HOUR)); return deg && q >= 0 && q < D.doc.n ? norm360(deg[0][q]) : null; }),
    sea_surface_temperature:get("sst").map(r1)}}};
}
/* Malla horaria de 4 días para las capas del mapa */
function noaaGrid(D, src, now){
  const G = D.G, a = paToUTC(dayStart(now)), n = Math.min(96, Math.floor((D.end-a)/HOUR)+1), T = [...Array(n)].map((_,i) => a+i*HOUR), N = G.nx*G.ny, v = {};
  const one = (k, stair) => D.c[k].map(c => c ? T.map(t => noaaAt(D, [[c,1]], t, stair)) : []);
  if(src === "wx"){
    const u = one("u"), w = one("v");
    v.wind_speed_10m = u.map((c,p) => c.map((x,i) => x == null ? null : Math.hypot(x, w[p][i]))); v.wind_direction_10m = u.map((c,p) => c.map((x,i) => x == null ? null : fromDir(x, w[p][i])));
    v.precipitation = one("rain", true);
  }else{ v.wave_height = one("wave"); v.sea_surface_temperature = one("sst");
    v.wave_direction = D.c.wdir.map(c => c ? T.map(t => norm360(c[clamp(Math.round((t-D.t0)/(D.doc.dh*HOUR)), 0, D.doc.n-1)])) : []); }
  return {id:"noaa:"+src, at:D.run, time:T.map(t => fmtIso(utcToPA(t))), v, N, src:"noaa",
    grid:{lat0:G.lat0, lon0:G.lon0, step:G.step, nx:G.nx, ny:G.ny, lat1:G.lat0+(G.ny-1)*G.step, lon1:G.lon0+(G.nx-1)*G.step}};
}
