"use strict";
/* ============================================================
   MAREA PA · motor
   Funciones puras (sin DOM): tiempo, astronomía, marea,
   puntuación de ventanas, semáforo de mar y recomendaciones.
   ============================================================ */

const TZ = "America/Panama";
const DAYS = 7;                                   // días de pronóstico (más 1 de historia)
const DOW  = ["Dom","Lun","Mar","Mié","Jue","Vie","Sáb"];
const DOWL = ["domingo","lunes","martes","miércoles","jueves","viernes","sábado"];
const MES  = ["ene","feb","mar","abr","may","jun","jul","ago","sep","oct","nov","dic"];

const pad   = n => String(n).padStart(2,"0");
const clamp = (v,a,b) => Math.min(b, Math.max(a, v));
const HOUR  = 3600000;
const esc = s => String(s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));

/* ---------- 1 · Tiempo ----------
   Las fechas internas son "hora de pared de Panamá": un Date cuyos campos locales
   valen lo que marca un reloj en Panamá, aunque el teléfono esté en otra zona.
   Panamá es UTC−5 todo el año. */
function parseLocal(iso){
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/.exec(iso);
  if(!m) return new Date(iso);
  return new Date(+m[1], +m[2]-1, +m[3], +(m[4]||0), +(m[5]||0));
}
function utcToPA(ms){
  const u = new Date(ms - 5*HOUR);
  return new Date(u.getUTCFullYear(), u.getUTCMonth(), u.getUTCDate(), u.getUTCHours(), u.getUTCMinutes(), u.getUTCSeconds());
}
function paToUTC(d){
  return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes(), d.getSeconds()) + 5*HOUR;
}
const nowPA  = () => utcToPA(Date.now());
const hhmm   = d => pad(d.getHours())+":"+pad(d.getMinutes());
const dayKey = d => d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate());
const fmtIso = d => dayKey(d)+"T"+hhmm(d);
const addDays = (d,n) => new Date(d.getFullYear(), d.getMonth(), d.getDate()+n, d.getHours(), d.getMinutes());
const dayStart = d => new Date(d.getFullYear(), d.getMonth(), d.getDate());
function relDay(d, now){
  const n = Math.round((dayStart(d) - dayStart(now))/86400000);
  return n===0 ? "Hoy" : n===1 ? "Mañana" : n===-1 ? "Ayer" : DOW[d.getDay()]+" "+d.getDate();
}

/* ---------- 2 · Sol y luna ----------
   Posición lunar de baja precisión (términos principales de Meeus). Error típico: unos
   pocos minutos en tránsitos y salidas, de sobra para períodos solunares. */
const RAD = Math.PI/180;
const norm360 = x => ((x%360)+360)%360;
function daysJ2000(ms){ return ms/86400000 - 10957.5; }

function sunLon(d){
  const g = RAD*norm360(357.529 + 0.98560028*d);
  return norm360(280.459 + 0.98564736*d + 1.915*Math.sin(g) + 0.020*Math.sin(2*g));
}
function moonEcl(d){
  const L = norm360(218.316 + 13.17639648*d), M = RAD*norm360(134.963 + 13.06499295*d);
  const F = RAD*norm360(93.272 + 13.22935024*d), D = RAD*norm360(297.850 + 12.19074912*d);
  const Ms = RAD*norm360(357.529 + 0.98560028*d);
  const lon = L + 6.289*Math.sin(M) + 1.274*Math.sin(2*D-M) + 0.658*Math.sin(2*D)
    + 0.214*Math.sin(2*M) - 0.186*Math.sin(Ms) - 0.114*Math.sin(2*F);
  const lat = 5.128*Math.sin(F) + 0.281*Math.sin(M+F) + 0.278*Math.sin(M-F) + 0.173*Math.sin(2*D-F);
  return {lon:norm360(lon), lat};
}
function moonHorizontal(ms, lat, lon){
  const d = daysJ2000(ms), m = moonEcl(d), e = 23.439*RAD;
  const l = m.lon*RAD, b = m.lat*RAD;
  const ra  = Math.atan2(Math.sin(l)*Math.cos(e) - Math.tan(b)*Math.sin(e), Math.cos(l));
  const dec = Math.asin(Math.sin(b)*Math.cos(e) + Math.cos(b)*Math.sin(e)*Math.sin(l));
  const gmst = norm360(280.46062 + 360.98564737*d);
  let H = norm360(gmst + lon - ra/RAD); if(H > 180) H -= 360;
  const alt = Math.asin(Math.sin(lat*RAD)*Math.sin(dec) + Math.cos(lat*RAD)*Math.cos(dec)*Math.cos(H*RAD))/RAD;
  return {H, alt};
}
/* Tránsitos (períodos mayores) y salida/puesta de luna (menores) entre dos horas de pared */
function solunar(from, to, lat, lon){
  const out = [], step = 10*60000, h0 = 0.125;   // altura del centro al salir (paralaje − refracción − semidiámetro)
  let prev = null;
  for(let t = paToUTC(from); t <= paToUTC(to); t += step){
    const p = moonHorizontal(t, lat, lon);
    if(prev){
      const at = f => utcToPA(t - step + f*step);
      if(prev.H < 0 && p.H >= 0 && p.H < 90) out.push({kind:"mayor", ev:"Luna en lo alto", time:at(-prev.H/(p.H-prev.H))});
      if(prev.H > 90 && p.H < -90) out.push({kind:"mayor", ev:"Luna bajo los pies", time:at((180-prev.H)/((p.H+360)-prev.H))});
      if(prev.alt < h0 && p.alt >= h0) out.push({kind:"menor", ev:"Sale la luna", time:at((h0-prev.alt)/(p.alt-prev.alt))});
      if(prev.alt >= h0 && p.alt < h0) out.push({kind:"menor", ev:"Se pone la luna", time:at((h0-prev.alt)/(p.alt-prev.alt))});
    }
    prev = p;
  }
  return out.map(e => {
    const half = (e.kind==="mayor" ? 60 : 30)*60000;
    return {...e, start:new Date(+e.time-half), end:new Date(+e.time+half)};
  });
}
function moonInfo(date){                          // date: hora de pared de Panamá
  const d = daysJ2000(paToUTC(date));
  const el = norm360(moonEcl(d).lon - sunLon(d)); // elongación: 0 nueva · 180 llena
  const illum = (1 - Math.cos(el*RAD))/2;
  const names = ["Luna nueva","Creciente","Cuarto creciente","Gibosa creciente","Luna llena","Gibosa menguante","Cuarto menguante","Menguante"];
  // Las fases principales ocupan ±12° (≈1 día); el resto, los tramos intermedios
  const q = Math.round(el/90)%4, off = Math.abs(((el - Math.round(el/90)*90)));
  const name = off <= 12 ? names[q*2] : names[Math.floor(el/90)*2+1];
  const dToSyzygy = Math.min(el, Math.abs(el-180), 360-el)/12.19;   // en días
  return {el, illum, name, waxing: el < 180, spring: dToSyzygy < 2.5, dToSyzygy};
}

/* ---------- 3 · Marea ---------- */
function buildTide(marine, now){
  let h = marine.hourly.sea_level_height_msl || [];
  let last = h.length-1; while(last >= 0 && h[last] == null) last--;       // el modelo puede acabar antes
  let first = 0; while(first <= last && h[first] == null) first++;
  if(last - first < 12) return null;
  const cut = a => a ? a.slice(first, last+1) : null;
  const t = marine.hourly.time.slice(first, last+1).map(parseLocal);
  const H = h.slice(first, last+1);
  for(let i=0;i<H.length;i++) if(H[i] == null){                            // huecos: interpolación lineal
    let b = i+1; while(H[b] == null) b++;
    H[i] = H[i-1] + (H[b]-H[i-1])/(b-i+1);
  }

  const extremes = [];                                                     // con refinamiento parabólico
  for(let i=1;i<H.length-1;i++){
    const isMax = H[i] >= H[i-1] && H[i] > H[i+1];
    const isMin = H[i] <= H[i-1] && H[i] < H[i+1];
    if(!isMax && !isMin) continue;
    const den = H[i-1] - 2*H[i] + H[i+1];
    const d = clamp(den !== 0 ? 0.5*(H[i-1]-H[i+1])/den : 0, -0.5, 0.5);
    extremes.push({type:isMax?"alta":"baja", time:new Date(+t[i] + d*HOUR), height:H[i] - 0.25*(H[i-1]-H[i+1])*d});
  }

  const rate = H.map((_,i) => i===0 ? H[1]-H[0] : i===H.length-1 ? H[i]-H[i-1] : (H[i+1]-H[i-1])/2);
  const maxRate = Math.max(...rate.map(Math.abs)) || 1;

  const all = [];
  for(let i=0;i<H.length;i++){
    const k = dayKey(t[i]);
    let d = all[all.length-1];
    if(!d || d.key !== k){ d = {key:k, date:dayStart(t[i]), idx:[], min:Infinity, max:-Infinity}; all.push(d); }
    d.idx.push(i); d.min = Math.min(d.min, H[i]); d.max = Math.max(d.max, H[i]);
  }
  all.forEach(d => { d.range = d.max - d.min; d.extremes = extremes.filter(e => dayKey(e.time) === d.key); });
  const today = dayKey(now);
  const days = all.filter(d => d.key >= today && d.idx.length >= 12);
  if(!days.length) return null;

  return {t, H, rate, maxRate, extremes, days, allDays:all, maxRange:Math.max(...all.map(d=>d.range)) || 1,
    wave:cut(marine.hourly.wave_height), period:cut(marine.hourly.wave_period), waveDir:cut(marine.hourly.wave_direction),
    sst:cut(marine.hourly.sea_surface_temperature), current:cut(marine.hourly.ocean_current_velocity)};
}
function tideAt(tide, date){                      // altura interpolada en cualquier momento
  const x = (date - tide.t[0])/HOUR, i = Math.floor(x);
  if(i < 0 || i >= tide.H.length-1) return null;
  const f = x-i, f2 = f*f, f3 = f2*f;               // Hermite cúbico: suave y con la pendiente real de cada hora
  return tide.H[i]*(2*f3-3*f2+1) + tide.rate[i]*(f3-2*f2+f) + tide.H[i+1]*(3*f2-2*f3) + tide.rate[i+1]*(f3-f2);
}

/* ---------- 4 · Clima alineado al eje horario de la marea ---------- */
function alignWeather(tide, wx){
  const at = {}; wx.hourly.time.forEach((s,i) => at[s.slice(0,16)] = i);
  const map = tide.t.map(t => at[fmtIso(t)]);
  const pick = k => map.map(i => i === undefined || !wx.hourly[k] ? null : wx.hourly[k][i] ?? null);
  const W = {temp:pick("temperature_2m"), rain:pick("precipitation"), pp:pick("precipitation_probability"), code:pick("weather_code"),
    cloud:pick("cloud_cover"), pressure:pick("pressure_msl"), wind:pick("wind_speed_10m"), dir:pick("wind_direction_10m"), gust:pick("wind_gusts_10m")};
  W.rain24 = map.map((_,i) => { let s=0; for(let k=Math.max(0,i-24);k<=i;k++) s += W.rain[k] ?? 0; return s; });
  W.daily = {};
  wx.daily.time.forEach((k,i) => W.daily[k] = {sunrise:parseLocal(wx.daily.sunrise[i]), sunset:parseLocal(wx.daily.sunset[i]),
    code:wx.daily.weather_code[i], tmax:wx.daily.temperature_2m_max[i], tmin:wx.daily.temperature_2m_min ? wx.daily.temperature_2m_min[i] : null,
    pp:wx.daily.precipitation_probability_max[i], rain:wx.daily.precipitation_sum[i]});
  return W;
}

/* ---------- 5 · Semáforo de mar ----------
   Umbrales pensados para embarcación pequeña y pesca desde la roca. Orientativo. */
const SAFETY = [
  {level:0, key:"ok",   label:"Mar favorable"},
  {level:1, key:"warn", label:"Precaución"},
  {level:2, key:"stop", label:"No recomendable"}
];
function seaSafety({wind, gust, wave, code, pp}){
  let level = 0; const why = [];
  const hit = (l,txt) => { level = Math.max(level,l); why.push({l,txt}); };
  if(wind >= 38) hit(2,"viento de "+Math.round(wind)+" km/h"); else if(wind >= 26) hit(1,"viento de "+Math.round(wind)+" km/h");
  if(gust >= 55) hit(2,"rachas de "+Math.round(gust)+" km/h"); else if(gust >= 40) hit(1,"rachas de "+Math.round(gust)+" km/h");
  if(wave >= 2.2) hit(2,"olas de "+wave.toFixed(1)+" m"); else if(wave >= 1.4) hit(1,"olas de "+wave.toFixed(1)+" m");
  if(code >= 95) hit(pp == null || pp >= 60 ? 2 : 1, "tormenta eléctrica");
  why.sort((a,b) => b.l - a.l);
  return {...SAFETY[level], why:why.map(x => x.txt)};
}

/* ---------- 6 · Puntuación por hora (0–100) ----------
   En el Pacífico manda el movimiento de agua. En el Caribe la marea es de decímetros:
   pesan más la luz, el clima y la luna. */
const WEIGHTS = {
  pacifico:{flow:36, light:25, range:11, moon:6, solunar:7,  wx:15},
  caribe:  {flow:16, light:33, range:4,  moon:8, solunar:14, wx:25}
};
const FACTORS = {
  flow:"Movimiento de agua", light:"Luz", range:"Amplitud del día", moon:"Fase lunar", solunar:"Período solunar", wx:"Clima y mar"
};
const gauss = (dtMin, sigma) => Math.exp(-0.5*Math.pow(dtMin/sigma, 2));

function scoreHours(tide, W, coast, periods){
  const wt = WEIGHTS[coast];
  const suns = Object.values(W.daily);
  return tide.t.map((time,i) => {
    const flow = Math.abs(tide.rate[i])/tide.maxRate;

    let light = 0, lightTag = null;
    for(const s of suns) for(const [ev,tag] of [[s.sunrise,"amanecer"],[s.sunset,"atardecer"]]){
      const g = gauss((time-ev)/60000, 80);
      if(g > light){ light = g; lightTag = tag; }
    }
    const day = tide.allDays.find(d => d.key === dayKey(time));
    const mi = moonInfo(time);

    let sol = 0, solTag = null;
    for(const p of periods){
      const g = gauss((time-p.time)/60000, p.kind==="mayor" ? 60 : 35) * (p.kind==="mayor" ? 1 : .6);
      if(g > sol){ sol = g; solTag = p; }
    }

    const wind = W.wind[i] ?? 12, gust = W.gust[i] ?? wind, pp = W.pp[i] ?? 20, code = W.code[i] ?? 0;
    const wave = (tide.wave && tide.wave[i]) ?? 0.6;
    let wx = 16;
    if(wind > 20)  wx -= (wind-20)*0.42;
    if(gust > 35)  wx -= (gust-35)*0.22;
    if(pp   > 55)  wx -= (pp-55)*0.10;
    if(wave > 1.2) wx -= (wave-1.2)*7;
    wx = clamp(wx/16, 0, 1);

    const parts = {
      flow: wt.flow*Math.pow(flow,.8), light: wt.light*light, range: wt.range*((day?day.range:0)/tide.maxRange),
      moon: wt.moon*clamp(1-mi.dToSyzygy/6,0,1), solunar: wt.solunar*sol, wx: wt.wx*wx
    };
    const safety = seaSafety({wind, gust, wave, code, pp});
    const raw = clamp(Object.values(parts).reduce((a,b)=>a+b,0), 0, 100);
    const total = safety.level === 2 ? Math.min(raw, 30) : raw;     // nunca recomendar salir con mar peligroso
    return {i, time, total, raw, parts, safety, lightTag: light > .35 ? lightTag : null, solTag: sol > .35 ? solTag : null,
      rising: tide.rate[i] > 0, flow, rate: tide.rate[i], height: tide.H[i], wind, gust, pp, wave, code};
  });
}
function rating(score){
  return score >= 80 ? {n:4, label:"Excelente"} : score >= 65 ? {n:3, label:"Buena"} : score >= 45 ? {n:2, label:"Aceptable"} : {n:1, label:"Floja"};
}

/* ---------- 7 · Ventanas ---------- */
function findWindows(scores, tide, now, max = 5){
  const future = scores.filter(s => +s.time > +now - 30*60000);
  if(!future.length) return [];
  const sorted = future.map(s=>s.total).sort((a,b)=>b-a);
  const thr = Math.max(52, sorted[Math.floor(sorted.length*0.22)] || 52);

  const runs = []; let cur = null;
  for(const s of future){
    if(s.total >= thr) (cur = cur || []).push(s);
    else if(cur){ runs.push(cur); cur = null; }
  }
  if(cur) runs.push(cur);

  const wins = runs.map(items => {
    const mean = items.reduce((a,b)=>a+b.total,0)/items.length;
    const peak = items.reduce((a,b)=> b.total>a.total?b:a);
    const start = new Date(+items[0].time - 30*60000), end = new Date(+items[items.length-1].time + 30*60000);
    const hrs = (end-start)/HOUR;
    const quality = mean + (hrs>=1.5 ? 3 : 0) + (peak.lightTag ? 2 : 0);
    let nearest = null, best = Infinity;
    for(const e of tide.extremes){ const d = Math.abs(e.time-peak.time); if(d < best){ best = d; nearest = e; } }
    const safety = items.reduce((a,b)=> b.safety.level > a.level ? b.safety : a, items[0].safety);
    return {items, mean, peak, start, end, hrs, quality, nearest, nearestMin:best/60000, safety};
  });
  wins.sort((a,b)=> b.quality-a.quality);
  const top = wins.slice(0,max);
  if(top[0]) top[0].best = true;
  return top.sort((a,b)=> a.start-b.start);
}

/* ---------- 8 · Pronóstico completo de un punto ---------- */
function buildForecast({lat, lon, marine, wx, now}){
  const tide = buildTide(marine, now);
  if(!tide) return null;
  const region = regionOf(lat, lon);
  const W = alignWeather(tide, wx);
  const periods = solunar(tide.t[0], tide.t[tide.t.length-1], lat, lon);
  const scores = scoreHours(tide, W, region.coast, periods);
  const windows = findWindows(scores, tide, now);
  const idxNow = clamp(Math.round((now - tide.t[0])/HOUR), 0, tide.t.length-1);
  const days = tide.days.map(d => {
    const own = d.idx.map(i => scores[i]);
    const left = own.filter(s => +s.time > +now - HOUR);
    const pool = (left.length >= 3 ? left : own).map(s=>s.total).sort((a,b)=>b-a);
    const score = pool.slice(0,3).reduce((a,b)=>a+b,0)/Math.min(3,pool.length);
    const daytime = own.filter(s => s.time.getHours() >= 5 && s.time.getHours() <= 19);
    const wins = windows.filter(w => dayKey(w.peak.time) === d.key);
    return {...d, ...W.daily[d.key], score, rating:rating(score), wins, periods:periods.filter(p => dayKey(p.time) === d.key),
      moon:moonInfo(new Date(+d.date + 12*HOUR)), maxWind:Math.max(...daytime.map(s=>s.wind)), maxWave:Math.max(...daytime.map(s=>s.wave))};
  });
  return {lat, lon, region, zones:zonesAt(lat,lon), tide, W, periods, scores, windows, days, idxNow, now};
}
/* Mejor tramo de ~3 h de un día concreto, para comparar spots entre sí */
function bestBlock(F, key){
  const own = F.scores.filter(s => dayKey(s.time) === key && +s.time > +F.now - 30*60000);
  let best = null;
  for(let i=0;i+2<own.length;i++){
    const it = own.slice(i,i+3), mean = (it[0].total+it[1].total+it[2].total)/3;
    if(!best || mean > best.mean) best = {mean, start:new Date(+it[0].time-30*60000), end:new Date(+it[2].time+30*60000), peak:it[1],
      safety:it.reduce((a,b)=> b.safety.level>a.level?b.safety:a, it[0].safety)};
  }
  return best;
}
function pressureTrend(F, i){
  const a = F.W.pressure[Math.max(0,i-3)], b = F.W.pressure[i];
  if(a == null || b == null) return null;
  const d = b-a;
  return {now:b, d, label: d > 1 ? "subiendo" : d < -1 ? "bajando" : "estable"};
}

/* ---------- 9 · Agua, especies, señuelos y bajos ---------- */
function waterClarity(F, i){
  const {tide, W} = F, day = tide.allDays.find(d => d.key === dayKey(tide.t[i]));
  const wave = (tide.wave && tide.wave[i]) ?? 0.5;
  const t = clamp(W.rain24[i]/12,0,1)*.42 + clamp(wave/1.8,0,1)*.30 + clamp(((day?day.range:1)-1.5)/4,0,1)*.28;
  if(t > 0.55) return {level:"turbia", label:"Turbia", t};
  if(t > 0.28) return {level:"semiclara", label:"Semiclara", t};
  return {level:"clara", label:"Clara", t};
}
function contextAt(F, i){
  const s = F.scores[i];
  const ctx = {i, clarity:waterClarity(F,i), lowLight:!!s.lightTag, flowStrength:s.flow, waveH:s.wave, region:F.region, rising:s.rising};
  ctx.species = speciesFor(ctx);
  ctx.speciesKeys = ctx.species.map(x => x.key);
  ctx.lures = recommendLures(ctx);
  ctx.leaders = leadersFor(ctx.species);
  return ctx;
}
function recommendLures(ctx){
  const {clarity, lowLight, flowStrength, waveH, region, rising, speciesKeys = []} = ctx;
  const s = {};
  const add = (k,v) => s[k] = (s[k]||0) + v;

  // Base por región
  if(region.key === "pac_ciudad"){ add("jig",30); add("paddle",28); add("spoon",24); add("minnow",16); add("bucktail",14); add("crank",8); }
  else if(region.key === "caribe"){ add("stick",24); add("jig",22); add("paddle",22); add("minnow",20); add("popper",20); add("shad",16); }
  else { add("jig",28); add("popper",26); add("stick",24); add("paddle",20); add("spoon",18); add("minnow",14); add("bucktail",10); }

  // Luz baja → superficie y perfiles vibrantes
  if(lowLight){ add("popper",18); add("stick",18); add("minnow",16); add("spoon",10); }
  else { add("jig",14); add("paddle",12); add("crank",8); }

  // Corriente fuerte → peso
  if(flowStrength > 0.6){ add("jig",20); add("paddle",10); add("popper",-10); add("stick",-8); add("shad",-8); }
  else if(flowStrength < 0.25){ add("shad",12); add("stick",8); add("minnow",8); add("jig",-6); }

  // Claridad
  if(clarity.level === "turbia"){ add("paddle",16); add("spoon",12); add("crank",10); add("shad",-12); add("stick",-8); }
  else if(clarity.level === "clara"){ add("shad",16); add("minnow",12); add("stick",10); add("crank",-6); }

  // Mar movido → menos superficie fina
  if(waveH > 1.2){ add("jig",10); add("popper",-12); add("stick",-10); add("shad",-8); }

  // Especies presentes que piden un señuelo concreto
  if(speciesKeys.includes("aguja")) add("rope", waveH < 1.0 ? 34 : 22);

  const colors = COLOR_SETS[clarity.level].slice();
  if(lowLight){
    colors.unshift(["Dorado","#e8b93c"]);
    if(clarity.level !== "clara") colors.splice(2,0,["Negro silueta","#1b1b1b"]);
  }

  return Object.entries(s)
    .sort((a,b)=> b[1]-a[1])
    .slice(0,5)
    .map(([k,v],i) => ({key:k, rank:i+1, score:v, ...LURES[k], colors:colors.slice(0,4)}));
}

function speciesFor(ctx){
  const {region, lowLight, clarity, flowStrength} = ctx;
  const list = region.core.slice();
  if(lowLight) region.bonus.forEach(b => { if(!list.includes(b)) list.push(b); });
  return list.map(k => ({key:k, ...SPECIES[k]})).map(sp => {
    let fit = 55;
    // La luz baja sube el pez a la columna, pero el fondo y la estructura
    // siguen siendo prime al amanecer: no los penalizamos.
    if(lowLight){
      if(/superficie/.test(sp.layer)) fit += 14;
      if(/estructura/.test(sp.layer)) fit += 10;
      if(/fondo/.test(sp.layer)) fit += 6;
    } else {
      if(/fondo|estructura/.test(sp.layer)) fit += 16;
      if(/superficie/.test(sp.layer)) fit -= 6;
    }
    if(clarity.level === "turbia" && /fondo|estructura/.test(sp.layer)) fit += 8;
    if(clarity.level === "clara" && /superficie|media/.test(sp.layer)) fit += 8;
    if(flowStrength > 0.55 && /media|superficie/.test(sp.layer)) fit += 6;
    return {...sp, fit:clamp(fit,0,100)};
  }).sort((a,b)=> b.fit - a.fit).slice(0,7);
}

function leadersFor(speciesList){
  const groups = new Map();
  for(const sp of speciesList){
    const t = sp.tier;
    if(!groups.has(t)) groups.set(t, {...LEADER_TIERS[t], key:t, species:[]});
    groups.get(t).species.push(sp.n);
  }
  return [...groups.values()].sort((a,b)=> a.order - b.order);
}

function winNote(w){
  const fr = w.peak.flow;
  const parts = [];
  if(w.peak.lightTag === "amanecer") parts.push("Empieza con superficie mientras hay penumbra y baja al fondo cuando entre el sol");
  else if(w.peak.lightTag === "atardecer") parts.push("Sube a media agua y superficie conforme caiga la luz");
  else parts.push(w.peak.rising ? "Trabaja la orilla y la estructura que se va cubriendo" : "Sigue el agua que se retira y peina las caídas y canales");
  if(fr > 0.6) parts.push("con la corriente fuerte, sube el peso del señuelo");
  else if(fr < 0.25) parts.push("con poca corriente, afina el bajo y baja el peso");
  if(w.peak.wind > 28) parts.push("el viento pide metal y lances bajos");
  return parts.join("; ") + ".";
}

function windDir(deg){
  if(deg == null) return "—";
  const dirs = ["N","NNE","NE","ENE","E","ESE","SE","SSE","S","SSO","SO","OSO","O","ONO","NO","NNO"];
  return dirs[Math.round(deg/22.5)%16];
}

/* ---------- 10 · Navegación ---------- */
const KM_NM = 0.539957;
function bearing(a1,o1,a2,o2){
  const y = Math.sin((o2-o1)*RAD)*Math.cos(a2*RAD);
  const x = Math.cos(a1*RAD)*Math.sin(a2*RAD) - Math.sin(a1*RAD)*Math.cos(a2*RAD)*Math.cos((o2-o1)*RAD);
  return norm360(Math.atan2(y,x)/RAD);
}
function fmtDur(ms){
  const m = Math.max(0, Math.round(ms/60000)), h = Math.floor(m/60);
  if(h >= 48) return Math.round(h/24)+" días";
  return h ? h+" h"+(m%60 ? " "+(m%60)+" min" : "") : m+" min";
}
