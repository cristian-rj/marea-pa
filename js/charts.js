"use strict";
/* ============================================================
   MAREA PA · gráficos (SVG propio, sin librerías)
   ============================================================ */
const C = {tide:"#6fe3d2", low:"#ffb03a", now:"#ff6f5c", sol:"#9d8cff", grid:"rgba(255,255,255,.08)", ink:"#a8c8d2", surf:"#0a2f3c"};
const ACT = ["#164553","#1f6b70","#3aa899","#8ff0df"];             // actividad: un tono, 4 pasos
const actColor = s => ACT[rating(s).n-1];
const stepWord = s => rating(s).label.toLowerCase();

/* Puntos-pez: valoración del día de 1 a 4 */
const ratingDots = n => `<span class="dots" role="img" aria-label="${n} de 4">${[1,2,3,4].map(i => `<i class="${i<=n?"on":""}"></i>`).join("")}</span>`;

/* ---------- Reloj de actividad: 24 h del día, medianoche abajo y mediodía arriba ---------- */
function dial(F){
  const day = F.days[0], S = 262, c = S/2, R = 104, r = 86, pt = (h,q) => { const a = (h/24*360+90)*RAD; return [(c+q*Math.cos(a)).toFixed(2), (c+q*Math.sin(a)).toFixed(2)]; };
  const arc = (h0,h1,a,b) => { const big = h1-h0 > 12 ? 1 : 0, p=pt(h0,a), q=pt(h1,a), s=pt(h1,b), t=pt(h0,b);
    return `M${p}A${a} ${a} 0 ${big} 1 ${q}L${s}A${b} ${b} 0 ${big} 0 ${t}Z`; };
  const hr = d => clamp((d-day.date)/HOUR, 0, 24), nowH = hr(F.now);
  let g = "";
  for(const i of day.idx){ const h = F.tide.t[i].getHours(), s = F.scores[i];
    g += `<path d="${arc(h-.5+.05,h+.5-.05,R,r)}" fill="${actColor(s.total)}" opacity="${h+.5 < nowH ? .5 : 1}"/>`; }
  for(const w of F.windows){ const a = hr(w.start), b = hr(w.end); if(b-a > .2) g += `<path d="${arc(a,b,R+7,R+3.5)}" fill="${C.low}"/>`; }
  const [nx,ny] = pt(nowH, (R+r)/2);
  const s = F.scores[F.idxNow];
  return `<svg class="dial" viewBox="0 0 ${S} ${S}" role="img" aria-label="Actividad ahora ${Math.round(s.total)} de 100, ${stepWord(s.total)}. Reloj de 24 horas con la actividad de hoy.">
    <circle cx="${c}" cy="${c}" r="${r-8}" fill="rgba(10,47,60,.6)"/>
    ${g}
    ${[0,6,12,18].map(h => { const [x,y] = pt(h, R+17); return `<text x="${x}" y="${+y+4}" text-anchor="middle" class="ax">${h}</text>`; }).join("")}
    <circle cx="${nx}" cy="${ny}" r="7" fill="${C.now}" stroke="${C.surf}" stroke-width="2.5"/>
    <text x="${c}" y="${c+11}" text-anchor="middle" class="dial-n">${Math.round(s.total)}</text>
    <text x="${c}" y="${c+31}" text-anchor="middle" class="dial-l">${rating(s.total).label} ahora</text></svg>`;
}

/* ---------- Día: marea, solunar y actividad sobre el mismo eje de horas ---------- */
function dayChart(host, F, di){
  const day = F.days[di]; if(!day) return;
  const W = Math.max(280, host.clientWidth-2), PL = 40, PR = 12, iw = W-PL-PR, T0 = 26, TH = 158, S0 = T0+TH+20, SH = 10, B0 = S0+SH+18, BH = 58, H = B0+BH+22;
  const st = +day.date, x = d => PL+(d-st)/86400000*iw, hx = h => PL+h/24*iw;
  const samples = []; for(let m=0;m<=1440;m+=20){ const d = new Date(st+m*60000), v = tideAt(F.tide, d); if(v != null) samples.push([x(d), v]); }
  let lo = Math.min(...samples.map(s=>s[1]), ...day.extremes.map(e=>e.height)), hi = Math.max(...samples.map(s=>s[1]), ...day.extremes.map(e=>e.height));
  const span = hi-lo || .1, padY = span*.16; lo -= padY; hi += padY;
  const y = v => T0+(1-(v-lo)/(hi-lo))*TH;
  const line = "M"+samples.map(s => s[0].toFixed(1)+","+y(s[1]).toFixed(1)).join("L");
  const base = T0+TH, nice = [.05,.1,.2,.5,1,2,5].find(s => U.hV(hi-lo)/s <= 5) || 10, k = U.hV(1);
  let g = "";
  for(let v = Math.ceil(lo*k/nice)*nice; v <= hi*k; v += nice) g += `<line x1="${PL}" x2="${W-PR}" y1="${y(v/k).toFixed(1)}" y2="${y(v/k).toFixed(1)}" stroke="${C.grid}"/><text x="${PL-7}" y="${(y(v/k)+3.5).toFixed(1)}" text-anchor="end" class="ax">${(Math.abs(v)<1e-9?0:v).toFixed(nice<.1?2:nice<1?1:0).replace("-","−")}</text>`;
  const stepH = iw < 480 ? 6 : 3;
  for(let h=0;h<=24;h+=stepH) g += `<text x="${hx(h)}" y="${H-5}" text-anchor="${h===24?"end":"middle"}" class="ax">${pad(h%24)}:00</text>`;
  const night = (a,b) => b > a ? `<rect x="${a.toFixed(1)}" y="${T0}" width="${(b-a).toFixed(1)}" height="${B0+BH-T0}" fill="#03141b" opacity=".42"/>` : "";
  const nights = day.sunrise ? night(PL,x(day.sunrise))+night(x(day.sunset),W-PR) : "";
  const wins = F.windows.map(w => { const a = Math.max(PL,x(w.start)), b = Math.min(W-PR,x(w.end)); return b > a+2 ? `<rect x="${a.toFixed(1)}" y="${T0}" width="${(b-a).toFixed(1)}" height="${TH}" fill="${C.tide}" opacity=".12"/><rect x="${a.toFixed(1)}" y="${T0-4}" width="${(b-a).toFixed(1)}" height="4" rx="2" fill="${C.low}"/>` : ""; }).join("");
  const sol = F.periods.map(p => { const a = Math.max(PL,x(p.start)), b = Math.min(W-PR,x(p.end)); return b > a+1 ? `<rect x="${a.toFixed(1)}" y="${p.kind==="mayor"?S0:S0+2.5}" width="${(b-a).toFixed(1)}" height="${p.kind==="mayor"?SH:SH-5}" rx="${p.kind==="mayor"?4:2.5}" fill="${C.sol}" opacity="${p.kind==="mayor"?1:.6}"/>` : ""; }).join("");
  const bw = Math.min(24, iw/24-2);
  const bars = day.idx.map(i => { const s = F.scores[i], h = F.tide.t[i].getHours(), bh = Math.max(3, s.total/100*BH), bx = hx(h+.5)-bw/2, r = Math.min(4,bw/2,bh);
    return `<path d="M${bx.toFixed(1)} ${B0+BH}V${(B0+BH-bh+r).toFixed(1)}q0-${r} ${r}-${r}h${(bw-2*r).toFixed(1)}q${r} 0 ${r} ${r}V${B0+BH}z" fill="${actColor(s.total)}"/>`; }).join("");
  const marks = day.extremes.map(e => { const ex = x(e.time), ey = y(e.height), up = e.type==="alta", tx = clamp(ex, PL+16, W-PR-16);
    return `<circle cx="${ex.toFixed(1)}" cy="${ey.toFixed(1)}" r="4.5" fill="${up?C.tide:C.low}" stroke="${C.surf}" stroke-width="2"/><text x="${tx.toFixed(1)}" y="${(up?ey-10:ey+18).toFixed(1)}" text-anchor="middle" class="lab">${hhmm(e.time)}</text>`; }).join("");
  const n = F.now, nowL = n >= st && n < st+86400000 ? `<line x1="${x(n).toFixed(1)}" x2="${x(n).toFixed(1)}" y1="${T0-8}" y2="${B0+BH}" stroke="${C.now}" stroke-width="1.5"/><text x="${clamp(x(n),PL+16,W-PR-16).toFixed(1)}" y="${T0-13}" text-anchor="middle" class="lab">Ahora</text>` : "";
  const id = "tg"+di;
  host.innerHTML = `<div class="chart"><svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" tabindex="0" role="img" aria-label="Marea y actividad por hora. Usa las flechas izquierda y derecha para recorrer el día. Los mismos datos están en la tabla por horas.">
    <defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.tide}" stop-opacity=".3"/><stop offset="1" stop-color="${C.tide}" stop-opacity="0"/></linearGradient></defs>
    ${nights}${wins}${g}<path d="${line}L${samples[samples.length-1][0].toFixed(1)},${base}L${samples[0][0].toFixed(1)},${base}Z" fill="url(#${id})"/><path d="${line}" fill="none" stroke="${C.tide}" stroke-width="2" stroke-linejoin="round"/>
    <text x="${PL}" y="${S0-6}" class="cap">Períodos solunares</text>${sol}
    <text x="${PL}" y="${B0-5}" class="cap">Actividad por hora</text>${bars}<line x1="${PL}" x2="${W-PR}" y1="${B0+BH+.5}" y2="${B0+BH+.5}" stroke="${C.grid}"/>
    ${nowL}${marks}<g class="cross" visibility="hidden"><line y1="${T0}" y2="${B0+BH}" stroke="#eaf4f2" stroke-opacity=".7"/><circle r="5" fill="${C.tide}" stroke="${C.surf}" stroke-width="2"/></g></svg><div class="ctip" hidden></div></div>
    <div class="legend"><span><i style="background:${C.tide}"></i>Pleamar</span><span><i style="background:${C.low}"></i>Bajamar</span><span><i class="ln"></i>Ventana recomendada</span><span><i style="background:${C.sol}"></i>Solunar mayor y menor</span></div>`;
  const svg = host.querySelector("svg"), cr = svg.querySelector(".cross"), tip = host.querySelector(".ctip");
  let cur = null;
  const show = mins => {
    cur = clamp(mins, 0, 1439); const d = new Date(st+cur*60000), v = tideAt(F.tide, d); if(v == null) return hide();
    const i = clamp(Math.round((d-F.tide.t[0])/HOUR), 0, F.scores.length-1), s = F.scores[i], px = x(d);
    cr.setAttribute("visibility","visible"); cr.firstChild.setAttribute("x1",px); cr.firstChild.setAttribute("x2",px); cr.lastChild.setAttribute("cx",px); cr.lastChild.setAttribute("cy",y(v));
    const p = F.periods.find(p => d >= p.start && d <= p.end);
    tip.innerHTML = `<b>${hhmm(d)}</b><span>Marea <em>${U.tide(v)}</em></span><span>Actividad <em>${Math.round(s.total)} · ${stepWord(s.total)}</em></span><span>Viento <em>${U.wind(s.wind)}</em></span><span>Olas <em>${U.wave(s.wave)}</em></span>${p?`<span>Solunar <em>${p.kind}</em></span>`:""}`;
    tip.hidden = false; tip.style.left = clamp(px > W/2 ? px-tip.offsetWidth-12 : px+12, 2, W-tip.offsetWidth-2)+"px";
  };
  const hide = () => { cr.setAttribute("visibility","hidden"); tip.hidden = true; };
  const mv = e => { const b = svg.getBoundingClientRect(); show(Math.round((e.clientX-b.left-PL)/iw*144)*10); };
  svg.addEventListener("pointermove", mv); svg.addEventListener("pointerdown", mv); svg.addEventListener("pointerleave", hide); svg.addEventListener("blur", hide);
  svg.addEventListener("keydown", e => { const k = {ArrowRight:30, ArrowLeft:-30}[e.key]; if(k){ e.preventDefault(); show((cur ?? 360)+k); } });
}

/* ---------- Tabla por horas (cada 3 h, 7 días): es también la vista de datos del gráfico ---------- */
function meteogram(F){
  const cols = [];
  for(const d of F.days) for(const i of d.idx) if(F.tide.t[i].getHours()%3 === 0 && F.tide.t[i] > +F.now-3*HOUR) cols.push({d, i, s:F.scores[i], first:!cols.length || cols[cols.length-1].d !== d});
  const cell = (v, layer, txt) => { if(v == null) return "<td>—</td>"; const c = rampColor(LAYERS[layer].ramp, v), lum = (.299*c[0]+.587*c[1]+.114*c[2]); return `<td class="t" style="background:rgb(${c.map(Math.round)});color:${lum>112?"#04191f":"#eaf4f2"}">${txt}</td>`; };
  const row = (name, unit, fn, cls="") => `<tr class="${cls}"><th scope="row">${name}${unit?`<small>${unit}</small>`:""}</th>${cols.map(c => fn(c).replace("<td", c.first ? '<td data-f' : "<td")).join("")}</tr>`;
  const spans = F.days.map(d => [d, cols.filter(c => c.d === d).length]).filter(x => x[1]);
  const night = c => { const h = F.tide.t[c.i]; return c.d.sunrise && (h < c.d.sunrise || h >= c.d.sunset); };
  return `<div class="met-wrap" tabindex="0" role="region" aria-label="Pronóstico cada tres horas"><table class="met"><thead><tr><th></th>${spans.map(([d,n]) => `<th colspan="${n}" scope="colgroup"><span>${n < 3 ? DOW[d.date.getDay()] : relDay(d.date,F.now)}</span></th>`).join("")}</tr></thead><tbody>
    ${row("Hora","",c => `<td>${pad(F.tide.t[c.i].getHours())}</td>`,"h")}
    ${row("Cielo","",c => `<td>${wxIcon(F.W.code[c.i], night(c))}</td>`,"ic")}
    ${row("Temp.",U.tempU(),c => `<td>${F.W.temp[c.i]==null?"—":Math.round(U.tempV(F.W.temp[c.i]))}</td>`)}
    ${row("Lluvia","mm",c => F.W.rain[c.i] > 0 ? cell(F.W.rain[c.i],"rain",F.W.rain[c.i].toFixed(1)) : `<td class="mute">0</td>`)}
    ${row("Viento",U.windU(),c => cell(F.W.wind[c.i],"wind",Math.round(U.windV(F.W.wind[c.i]))))}
    ${row("Rachas",U.windU(),c => cell(F.W.gust[c.i],"wind",Math.round(U.windV(F.W.gust[c.i]))))}
    ${row("Dirección","",c => F.W.dir[c.i]==null ? "<td>—</td>" : `<td><svg class="arr" viewBox="0 0 20 20" role="img" aria-label="${windDir(F.W.dir[c.i])}" style="transform:rotate(${F.W.dir[c.i]+180}deg)"><path d="M10 2l5 14-5-3-5 3z"/></svg></td>`)}
    ${row("Olas",U.hU(),c => cell(F.tide.wave&&F.tide.wave[c.i],"wave",F.tide.wave&&F.tide.wave[c.i]!=null?U.hV(F.tide.wave[c.i]).toFixed(1):""))}
    ${row("Período","s",c => `<td>${F.tide.period&&F.tide.period[c.i]!=null?Math.round(F.tide.period[c.i]):"—"}</td>`)}
    ${row("Marea",U.hU(),c => `<td>${U.hV(F.tide.H[c.i]).toFixed(1).replace("-","−")}<i class="${c.s.rising?"up":"dn"}"></i></td>`)}
    ${row("Actividad","0–100",c => { const n = rating(c.s.total).n; return `<td class="t" style="background:${ACT[n-1]};color:${n>2?"#04191f":"#eaf4f2"}">${Math.round(c.s.total)}</td>`; })}
  </tbody></table></div>`;
}

/* ---------- Barras horizontales simples (bitácora) ---------- */
function hbars(rows, unit){
  const max = Math.max(...rows.map(r => r[1]), 1);
  return `<ul class="hb">${rows.map(([n,v]) => `<li title="${esc(n)}: ${v} ${unit}"><span>${esc(n)}</span><i><b style="width:${(v/max*100).toFixed(1)}%"></b></i><em>${v}</em></li>`).join("")}</ul>`;
}
