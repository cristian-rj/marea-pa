"use strict";
/* Respuestas SINTÉTICAS con la forma de Open-Meteo, sólo para pruebas automáticas.
   La app nunca carga este archivo. */
const p2 = n => String(n).padStart(2,"0");
function iso(ms){ const d = new Date(ms); return `${d.getUTCFullYear()}-${p2(d.getUTCMonth()+1)}-${p2(d.getUTCDate())}T${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}`; }
function make(lat, lon, {start, days = 8, storm = false, nullTail = 0} = {}){
  const H = 3600000, n = days*24, carib = lat > 9.1;
  const amp = carib ? .12 : 2.1;
  const time = [...Array(n)].map((_,i) => iso(start + i*H));
  const th = i => (start + i*H)/H;
  const sea = time.map((_,i) => i >= n-nullTail ? null :
    +(amp*Math.cos(2*Math.PI*th(i)/12.4206) + .28*amp*Math.cos(2*Math.PI*th(i)/12) + .2*amp*Math.cos(2*Math.PI*th(i)/12.6583)).toFixed(3));
  const hod = i => i%24, wob = (i,s) => Math.sin(i/7 + s + lat*2 + lon);
  const f = fn => time.map((_,i) => fn(i));
  const marine = {hourly:{time, sea_level_height_msl:sea,
    wave_height:f(i => +(.7 + .35*wob(i,1) + (carib?.6:0) + (lat<8?.3:0)).toFixed(2)), wave_period:f(i => +(8+2*wob(i,2)).toFixed(1)),
    wave_direction:f(i => carib ? 40 : 205+10*wob(i,3)), sea_surface_temperature:f(i => +(27.6 + (lat-8)*.6 + .3*wob(i,0)).toFixed(1)),
    ocean_current_velocity:f(i => +(1.2+.9*wob(i,4)).toFixed(1)), ocean_current_direction:f(i => (90+40*wob(i,5)+360)%360)}};
  const wx = {hourly:{time, temperature_2m:f(i => +(27+4*Math.sin((hod(i)-8)/24*2*Math.PI)).toFixed(1)),
    precipitation:f(i => hod(i)>=14&&hod(i)<=17 ? +(1.5+wob(i,2)).toFixed(1) : 0), precipitation_probability:f(i => hod(i)>=13&&hod(i)<=18 ? 65 : 15),
    weather_code:f(i => storm ? 95 : hod(i)>=15&&hod(i)<=16 ? 95 : hod(i)>=13&&hod(i)<=18 ? 61 : 2), cloud_cover:f(() => 45),
    pressure_msl:f(i => +(1010+1.4*Math.sin(i/12*2*Math.PI)).toFixed(1)), wind_speed_10m:f(i => +(storm ? 45 : 15+8*wob(i,6)+(lat<8.2?6:0)).toFixed(1)),
    wind_direction_10m:f(i => (15+30*wob(i,1)+360)%360), wind_gusts_10m:f(i => +(storm ? 62 : 24+11*wob(i,6)).toFixed(1))}};
  const D = [...Array(days)].map((_,d) => iso(start + d*24*H).slice(0,10));
  wx.daily = {time:D, sunrise:D.map(d=>d+"T06:36"), sunset:D.map(d=>d+"T18:13"), weather_code:D.map((_,i)=>[2,61,95,3,1,2,80,2][i%8]),
    temperature_2m_max:D.map((_,i)=>31+i%3), temperature_2m_min:D.map(()=>24), precipitation_sum:D.map((_,i)=>i%3*3), precipitation_probability_max:D.map((_,i)=>20+i*9)};
  return {marine:{latitude:lat, longitude:lon, ...marine}, wx:{latitude:lat, longitude:lon, ...wx}};
}
if(typeof module !== "undefined") module.exports = {make};
