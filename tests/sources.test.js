"use strict";
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), path = require("path"), vm = require("vm");
const rd = f => fs.readFileSync(path.join(__dirname, "..", f), "utf8").replace('"use strict";', "");
const E = vm.runInThisContext(`(()=>{const module=undefined;${["vendor/slackwater/engine.min.js","data/tides.js","js/data.js","js/engine.js","js/sources.js"].map(rd).join("\n")}
return {tideStation,tideSeries,tideTable,noaaOpen,noaaPoint,noaaGrid,skyCode,sunTimes,buildForecast,paToUTC,hhmm,fromDir,windDir};})()`);
const NOW = new Date(2026,11,30,10,20);
const mins = d => d.getHours()*60+d.getMinutes();

/* Archivo sintético con la forma que escribe tools/noaa.py: viento del norte de 20 km/h, ola de 1 m, tierra en una esquina */
function doc(){
  const n = 80, ny = 19, nx = 31, flat = (v, hole) => [...Array(ny*nx)].map((_,c) => hole && c%nx < 8 && c < nx*8 ? null : [v, ...Array(n-1).fill(0)]);
  return {v:1, run:"2026-12-30T12:00Z", start:"2026-12-28T09:00Z", dh:3, n, grid:{lat0:6.25, lon0:-84, step:.25, ny, nx},
    scale:{u:10,v:10,gust:10,temp:10,sst:10,pres:10,cloud:1,cape:.1,rain:10,wave:100,per:10,wdir:1},
    f:{u:flat(0),v:flat(-200),gust:flat(150),temp:flat(280),sst:flat(285),pres:flat(100),cloud:flat(20),cape:flat(200),rain:flat(0),wave:flat(100,true),per:flat(90,true),wdir:flat(200,true)}};
}

test("marea de Balboa: horas y alturas del 30 dic 2026", () => {
  const T = E.tideTable(8.967,-79.567, NOW, 1), ex = T.days[0].ex;
  assert.equal(T.station.name, "Balboa"); assert.deepEqual(ex.map(e => e.type), ["baja","alta","baja","alta"]);
  [[2,25,-2.2],[8,36,1.95],[14,44,-2.16],[21,5,2.08]].forEach(([h,m,z],i) => { assert.ok(Math.abs(mins(ex[i].time)-(h*60+m)) <= 6, E.hhmm(ex[i].time)); assert.ok(Math.abs(ex[i].height-z) < .12, ex[i].height); });
});
test("la marea es continua entre estaciones y distinta en cada costa", () => {
  const ms = E.paToUTC(NOW); let prev = null;
  for(let lon=-79.6; lon>-82.2; lon-=.05){ const h = E.tideSeries(E.tideStation(7.6,lon), ms, 1)[0]; if(prev != null) assert.ok(Math.abs(h-prev) < .25, `${lon}: ${prev} → ${h}`); prev = h; }
  const r = (la,lo) => Math.max(...E.tideTable(la,lo,NOW,7).days.map(d => d.range));
  assert.ok(r(8.9,-79.5) > 3.5); assert.ok(r(9.4,-79.9) < .8); assert.equal(E.tideStation(20,-90), null);
});
test("punto con datos de NOAA: unidades, dirección y forma que espera el motor", () => {
  const D = E.noaaOpen(doc()), p = E.noaaPoint(D, 8.9,-79.5, NOW), h = p.wx.hourly;
  assert.equal(h.wind_speed_10m[40], 20); assert.equal(E.windDir(h.wind_direction_10m[40]), "N"); assert.equal(h.temperature_2m[40], 28); assert.equal(h.pressure_msl[40], 1010);
  assert.ok(h.wind_gusts_10m[40] >= h.wind_speed_10m[40], "la racha nunca es menor que el viento"); assert.equal(p.marine.hourly.wave_height[40], 1);
  const F = E.buildForecast({lat:8.9, lon:-79.5, ...p, now:NOW}); assert.equal(F.days.length, 7); assert.ok(F.scores.every(s => Number.isFinite(s.total)));
});
test("tierra adentro no da pronóstico; fuera de la malla se deja al respaldo", () => {
  const D = E.noaaOpen(doc()); assert.equal(E.noaaPoint(D, 6.6,-83.6, NOW), null, "sin estación de marea cerca"); assert.equal(E.noaaPoint(D, 5,-79, NOW), null);
  const d = doc(); d.f.wave = d.f.wave.map(() => null); assert.equal(E.noaaPoint(E.noaaOpen(d), 8.1,-81, NOW), false);
  assert.equal(E.noaaOpen({v:2}), null); assert.equal(E.noaaOpen(null), null);
});
test("cielo: tormenta sólo con lluvia fuerte e inestabilidad; sin dato, sin código", () => {
  assert.equal(E.skyCode(3,90,2500), 95); assert.equal(E.skyCode(.2,90,3000), 51); assert.equal(E.skyCode(3,90,300), 63); assert.equal(E.skyCode(0,10,3000), 0); assert.equal(E.skyCode(null,10,0), null);
});
test("amanecer y atardecer en Panamá", () => {
  const s = E.sunTimes(new Date(2026,11,30), 8.95,-79.55); assert.ok(Math.abs(mins(s.sunrise)-(6*60+33)) <= 3, E.hhmm(s.sunrise)); assert.ok(Math.abs(mins(s.sunset)-(18*60+9)) <= 3, E.hhmm(s.sunset));
});
