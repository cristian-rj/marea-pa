"use strict";
/* Ejecutar:  node --test */
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), path = require("path"), vm = require("vm");
const {make} = require("./fixture.js");
const src = ["data.js","engine.js"].map(f => fs.readFileSync(path.join(__dirname,"../js",f),"utf8").replace('"use strict";',"")).join("\n");
const E = vm.runInThisContext(`(()=>{${src}
return {solunar,moonInfo,buildForecast,buildTide,seaSafety,utcToPA,paToUTC,hhmm,dayKey,contextAt,bestBlock,tideAt,findWindows,coastOf,LURES,SPECIES,ZONES,bearing,moonHorizontal};})()`);

const START = Date.UTC(2026,11,29), NOW = new Date(2026,11,30,10,20);
const fc = (lat, lon, o={}) => { const m = make(lat, lon, {start:START, ...o}); return E.buildForecast({lat, lon, marine:m.marine, wx:m.wx, now:NOW}); };
const near = (d, y,mo,da,h,mi, tol=8) => assert.ok(Math.abs(d - new Date(y,mo,da,h,mi)) <= tol*60000, `${d} ≠ ${h}:${mi}`);

test("hora de Panamá: ida y vuelta, sin depender del huso del equipo", () => {
  const ms = Date.UTC(2026,11,30,3,15);
  const d = E.utcToPA(ms);
  assert.equal(E.dayKey(d), "2026-12-29"); assert.equal(E.hhmm(d), "22:15"); assert.equal(E.paToUTC(d), ms);
});

test("solunar en Amador coincide con efemérides (PyEphem) a ±8 min", () => {
  const get = (y,m,d) => { const a = new Date(y,m,d), b = new Date(y,m,d+2); const r = E.solunar(a,b,8.9142,-79.5262); return ev => r.find(x => x.ev===ev).time; };
  let g = get(2026,11,30);
  near(g("Luna en lo alto"),2026,11,30,5,53); near(g("Luna bajo los pies"),2026,11,30,18,16); near(g("Se pone la luna"),2026,11,30,12,0); near(g("Sale la luna"),2026,11,31,0,33);
  g = get(2027,2,20);
  near(g("Luna en lo alto"),2027,2,20,23,20); near(g("Luna bajo los pies"),2027,2,20,10,55); near(g("Sale la luna"),2027,2,20,17,4); near(g("Se pone la luna"),2027,2,20,4,49);
});

test("fases lunares", () => {
  assert.equal(E.moonInfo(new Date(2026,11,23,20,28)).name, "Luna llena");
  assert.equal(E.moonInfo(new Date(2027,0,7,15,24)).name, "Luna nueva");
  assert.equal(E.moonInfo(new Date(2027,0,15,15,34)).name, "Cuarto creciente");
  assert.ok(Math.abs(E.moonInfo(new Date(2026,11,30,0,0)).illum - .563) < .02);
});

test("pronóstico: 7 días desde hoy, 2 pleamares y 2 bajamares típicas", () => {
  const F = fc(8.9142,-79.5262);
  assert.equal(F.days.length, 7); assert.equal(F.days[0].key, "2026-12-30"); assert.equal(E.dayKey(F.tide.t[F.idxNow]), "2026-12-30");
  for(const d of F.days) assert.ok(d.extremes.length >= 3 && d.extremes.length <= 4);
  for(const s of F.scores){ assert.ok(s.total >= 0 && s.total <= 100); assert.ok(Number.isFinite(s.total)); }
});

test("ventanas: futuras, ordenadas y con una sola 'mejor', que es la de más calidad", () => {
  const F = fc(8.9142,-79.5262);
  assert.ok(F.windows.length > 0);
  assert.equal(F.windows.filter(w => w.best).length, 1);
  assert.equal(F.windows.find(w => w.best).quality, Math.max(...F.windows.map(w => w.quality)));
  for(let i=1;i<F.windows.length;i++) assert.ok(F.windows[i].start > F.windows[i-1].start);
  assert.ok(F.windows.every(w => w.end > NOW));
});

test("con temporal no se recomienda ninguna ventana", () => {
  const F = fc(8.9142,-79.5262,{storm:true});
  assert.equal(F.windows.length, 0); assert.ok(F.scores.every(s => s.total <= 30 && s.safety.level === 2));
});

test("la cola sin datos del modelo se recorta, no se inventa", () => {
  const F = fc(8.9142,-79.5262,{nullTail:40});
  assert.equal(F.tide.H.length, 8*24-40); assert.equal(F.days.length, 5);   // el día truncado con <12 h se descarta
  assert.equal(E.buildTide({hourly:{time:[],sea_level_height_msl:[]}}, NOW), null);
});

test("Caribe usa sus propios pesos: la marea no domina", () => {
  const F = fc(9.34,-82.24);
  assert.equal(F.region.key, "caribe"); assert.ok(Math.max(...F.scores.map(s => s.parts.flow)) <= 16);
});

test("equipo recomendado coherente", () => {
  const F = fc(8.9142,-79.5262), c = E.contextAt(F, F.idxNow);
  assert.ok(c.species.length && c.lures.length === 5 && c.leaders.length);
  assert.ok(c.lures.every(l => E.LURES[l.key] && l.colors.length === 4));
  const b = E.bestBlock(F, "2026-12-31"); assert.equal((b.end-b.start)/3600000, 3);
});

test("semáforo de mar", () => {
  assert.equal(E.seaSafety({wind:10,gust:15,wave:.5,code:1,pp:10}).level, 0);
  assert.equal(E.seaSafety({wind:28,gust:30,wave:.5,code:1,pp:10}).level, 1);
  assert.equal(E.seaSafety({wind:10,gust:15,wave:2.5,code:1,pp:10}).level, 2);
  assert.equal(E.seaSafety({wind:10,gust:15,wave:.5,code:95,pp:80}).level, 2);
});
