"use strict";
/* ============================================================
   MAREA PA · interfaz
   ============================================================ */
const $ = (s, r=document) => r.querySelector(s), $$ = (s, r=document) => [...r.querySelectorAll(s)];
const panel = $("#panel"), sheet = $("#sheet"), dlg = $("#dlg");
let F = null, CTXI = null, TAB = "resumen", DAY = 0, CATCHES = [], reqId = 0;
const isMobile = () => matchMedia("(max-width:899px)").matches;
const cap = s => s.charAt(0).toUpperCase()+s.slice(1);

function toast(msg, act){
  const t = $("#toast"); t.innerHTML = `<span>${esc(msg)}</span>${act ? `<button>${esc(act.label)}</button>` : ""}`;
  t.classList.add("on"); if(act) t.lastChild.onclick = () => { t.classList.remove("on"); act.fn(); };
  clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove("on"), act ? 7000 : 3600);
}
function openDlg(title, body, cls=""){
  dlg.className = cls;
  dlg.innerHTML = `<div class="dlg-h"><h2 id="dlgT">${esc(title)}</h2><button class="ib" data-close aria-label="Cerrar">${icon("x")}</button></div><div class="dlg-b">${body}</div>`;
  if(!dlg.open) dlg.showModal(); dlg.scrollTop = 0; return dlg;
}
dlg.addEventListener("click", e => { if(e.target === dlg || e.target.closest("[data-close]")) dlg.close(); });
async function share(text, url, title){
  if(navigator.share){ try{ await navigator.share({title, text, url}); return; }catch(e){ if(e.name === "AbortError") return; } }
  copy(text+(url ? "\n"+url : ""));
}
async function copy(txt){ try{ await navigator.clipboard.writeText(txt); toast("Copiado al portapapeles"); }catch(e){ toast("Tu navegador no permitió copiar"); } }
function download(name, type, data){
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([data], {type})); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
const pointURL = (lat, lon, n) => location.origin+location.pathname+"#p="+lat.toFixed(4)+","+lon.toFixed(4)+(n ? "&n="+encodeURIComponent(n) : "");
const titleOf = f => f.name || f.lat.toFixed(3)+", "+f.lon.toFixed(3);

/* ============================================================
   Navegación entre secciones
   ============================================================ */
const VIEWS = [["map","Mapa","map"],["spots","Comparar","trophy"],["log","Bitácora","log"],["guide","Guía","book"],["more","Perfil","user"]];
$("#nav").innerHTML = VIEWS.map(([k,n,i]) => `<button data-view="${k}">${icon(i)}<span>${n}</span></button>`).join("");
let VIEW = "map";
function go(v){
  if(v !== VIEW) $("#toast").classList.remove("on");
  VIEW = v;
  $$(".view").forEach(s => s.classList.toggle("on", s.id === "v-"+v));
  $$("#nav button").forEach(b => b.dataset.view === v ? b.setAttribute("aria-current","page") : b.removeAttribute("aria-current"));
  if(v === "map"){ if(WXMAP.ok) WXMAP.map.invalidateSize(); if(F && TAB === "pronostico") drawDay(); }
  if(v === "spots") renderCompare(); if(v === "log") renderLog(); if(v === "guide") renderGuide(); if(v === "more") renderMore();
}
$("#nav").addEventListener("click", e => { const b = e.target.closest("[data-view]"); if(b) go(b.dataset.view); });
$("#home").addEventListener("click", e => { e.preventDefault(); go("map"); goHome(); });

/* ---------- Hoja inferior en móvil: baja, media, completa ---------- */
const SNAP = {low:() => innerHeight-64-98, mid:() => Math.round(innerHeight*.46), full:() => 8};
let snap = "mid";
function setSnap(s){ snap = s; sheet.dataset.snap = s; sheet.style.transform = isMobile() ? `translateY(${SNAP[s]()}px)` : ""; panel.style.maxHeight = ""; }
(() => {
  let y0, t0, on = false, moved = false, base;
  const start = e => { if(!isMobile()) return; const inHead = e.target.closest(".grab,.ph"); if(!inHead || e.target.closest(".ph button, .ph a")) return;
    on = true; moved = false; y0 = e.clientY; t0 = Date.now(); base = SNAP[snap](); sheet.classList.add("drag"); };
  const move = e => { if(!on) return; const d = e.clientY-y0; if(Math.abs(d) > 5) moved = true; sheet.style.transform = `translateY(${clamp(base+d, SNAP.full(), SNAP.low())}px)`; };
  const end = e => { if(!on) return; on = false; sheet.classList.remove("drag"); const d = e.clientY-y0, v = d/(Date.now()-t0), o = ["full","mid","low"];
    if(!moved){ setSnap(snap); return; }
    let i = o.indexOf(snap); if(Math.abs(v) > .5) i = clamp(i+Math.sign(d), 0, 2); else { const y = base+d; i = o.reduce((b,k,n) => Math.abs(SNAP[k]()-y) < Math.abs(SNAP[o[b]]()-y) ? n : b, 0); }
    setSnap(o[i]); };
  sheet.addEventListener("pointerdown", start); addEventListener("pointermove", move); addEventListener("pointerup", end); addEventListener("pointercancel", end);
  $("#grab").addEventListener("click", () => { if(!moved) setSnap(snap === "full" ? "mid" : snap === "mid" ? "full" : "mid"); });
})();

/* ============================================================
   Inicio: promesa de la app y ranking de hoy
   ============================================================ */
const allSpots = () => [...savedSpots.map(s => ({...s, saved:true})), ...PRESETS.filter(p => savedIndex(p.lat,p.lon) < 0)];
function goHome(){
  F = null; reqId++; history.replaceState(null, "", location.pathname);
  if(WXMAP.marker){ WXMAP.map.removeLayer(WXMAP.marker); WXMAP.marker = null; }
  frameCountry();
  renderHome(); setSnap("mid");
}
const frameCountry = () => { if(WXMAP.ok) WXMAP.map.fitBounds([[7.15,-83],[9.7,-77.2]], {paddingTopLeft:[10,isMobile()?120:60], paddingBottomRight:[10,isMobile()?Math.round(innerHeight*.54)-64:20], animate:false}); };
async function renderHome(){
  panel.innerHTML = `<div class="ph hero"><h1>Toca un punto del mar y te digo <em>cuándo salir</em>.</h1>
    <p>Mareas, viento y olas para cualquier punto de la costa panameña, con las mejores horas, el señuelo y el bajo de línea que debes llevar.</p></div>
    <div class="pb"><div class="sh"><h2>Hoy en la costa</h2><button class="link" data-go="spots">Comparar todos ${icon("right")}</button></div><div id="homeRank">${skeleton(5)}</div></div>`;
  const my = reqId;
  try{ const r = await rankSpots(0); if(my !== reqId || F) return; const el = $("#homeRank");
    if(el) el.innerHTML = r.length ? `<ol class="rank">${r.slice(0,6).map((x,i) => rankRow(x,i,false)).join("")}</ol>` : emptyMsg("Sin datos por ahora.");
  }catch(e){ const el = $("#homeRank"); if(el && my === reqId) el.innerHTML = errBox(e, "home"); }
}
const skeleton = n => `<div class="sk" aria-label="Cargando">${"<i></i>".repeat(n)}</div>`;
const emptyMsg = t => `<p class="empty">${t}</p>`;
const errBox = (e, retry) => `<div class="err" role="alert"><b>${e.kind === "red" ? "Sin conexión a los datos" : e.kind === "limite" ? "Demasiadas consultas" : "No se pudo consultar"}</b><p>${esc(e.message)}</p><button class="btn" data-retry="${retry}">${icon("undo")} Reintentar</button></div>`;

/* ============================================================
   Pronóstico de un punto
   ============================================================ */
async function selectPoint(lat, lon, name, opts = {}){
  if(VIEW !== "map") go("map");
  const my = ++reqId; name = name || null;
  if(!name){ const s = savedSpots[savedIndex(lat,lon)] || PRESETS.find(p => sameSpot(p,lat,lon)); if(s) name = s.n; }
  if(snap === "low" || opts.open) setSnap("mid");
  setMarker(lat, lon, isMobile() && snap !== "low" ? Math.round(innerHeight*.22) : 0);
  history.replaceState(null, "", pointURL(lat,lon,name));
  selectPoint.last = [lat,lon,name];
  panel.scrollTop = 0;
  panel.innerHTML = `<div class="ph"><h1>${esc(name || lat.toFixed(4)+", "+lon.toFixed(4))}</h1><p class="where">Leyendo marea y clima…</p></div><div class="pb">${skeleton(6)}</div>`;
  let f;
  try{ [f] = await loadPoints([{lat, lon, n:name}]); }
  catch(e){ if(my === reqId) panel.innerHTML = `<div class="ph"><h1>${esc(name || "Punto elegido")}</h1></div><div class="pb">${errBox(e,"point")}${tideStation(lat,lon) ? `<p class="mini">La marea sí la tengo: se calcula en tu teléfono, sin internet.</p><button class="btn wide" data-tides>${icon("cal")} Tabla de mareas</button>` : ""}</div>`; return; }
  if(my !== reqId) return;
  if(!f){
    panel.innerHTML = `<div class="ph"><h1>${esc(name || "Punto elegido")}</h1></div><div class="pb"><div class="err"><b>Sin datos de marea aquí</b><p>El modelo marino no cubre este punto: probablemente está tierra adentro o en una zona muy resguardada. Toca más cerca de mar abierto.</p></div></div>`;
    F = null; return;
  }
  F = f; DAY = 0; CTXI = null; if(!opts.keepTab) TAB = "resumen"; renderPanel();
}

const TABS = [["resumen","Resumen"],["pronostico","Pronóstico"],["pesca","Qué pescar"],["zona","Normativa"]];
function renderPanel(){
  const s = F.scores[F.idxNow], saved = savedIndex(F.lat,F.lon) >= 0, stop = F.zones.some(z => z.level === "stop");
  panel.innerHTML = `
  <header class="ph">
    <div class="ph-t"><h1>${esc(titleOf(F))}</h1><span class="badge n${rating(s.total).n}" title="Actividad ahora">${Math.round(s.total)}</span></div>
    <p class="where">${esc(F.region.label)} <span class="mono">${F.lat.toFixed(4)}, ${F.lon.toFixed(4)}</span></p>
    <div class="acts">
      <button class="btn ${saved?"on":""}" id="aSave" aria-pressed="${saved}">${icon("star")}<span>${saved?"Guardado":"Guardar"}</span></button>
      <button class="btn" id="aCatch">${icon("fish")}<span>Anotar captura</span></button>
      <button class="btn" id="aShare" aria-label="Compartir este punto">${icon("share")}</button>
      <a class="btn" href="https://www.google.com/maps/dir/?api=1&destination=${F.lat},${F.lon}" target="_blank" rel="noopener" aria-label="Cómo llegar">${icon("nav")}</a>
    </div>
    ${F.stale ? `<p class="flag warn">${icon("clock")} Sin conexión: datos de hace ${fmtDur(Date.now()-F.at)}.</p>` : ""}
    ${F.zones.length ? `<button class="flag ${stop?"stop":"warn"}" data-tab="zona">${icon(stop?"stop":"warn")} ${stop?"Zona restringida":"Área con reglas especiales"}: ${esc(F.zones[0].name)}${icon("right")}</button>` : ""}
  </header>
  <div class="tabs" role="tablist" aria-label="Detalle del punto">${TABS.map(([k,n]) => `<button role="tab" id="t-${k}" data-tab="${k}" aria-selected="${k===TAB}" aria-controls="tabBody" tabindex="${k===TAB?0:-1}">${n}</button>`).join("")}</div>
  <div class="pb" id="tabBody" role="tabpanel" aria-labelledby="t-${TAB}"></div>`;
  $("#aSave").onclick = toggleSave; $("#aCatch").onclick = () => catchForm();
  $("#aShare").onclick = () => share(shareText(), pointURL(F.lat,F.lon,F.name), "Marea PA");
  renderTab();
}
function renderTab(){
  $$(".tabs [role=tab]").forEach(b => { const on = b.dataset.tab === TAB; b.setAttribute("aria-selected", on); b.tabIndex = on ? 0 : -1; });
  const el = $("#tabBody"); el.setAttribute("aria-labelledby","t-"+TAB);
  el.innerHTML = {resumen:tabResumen, pronostico:tabPronostico, pesca:tabPesca, zona:tabZona}[TAB]();
  if(TAB === "pronostico") drawDay();
}
function setTab(t){ TAB = t; renderTab(); const y = $(".ph", panel).offsetHeight; if(panel.scrollTop > y) panel.scrollTop = y; if(isMobile() && t !== "resumen") setSnap("full"); }

function toggleSave(){
  const i = savedIndex(F.lat,F.lon);
  if(i >= 0){ const [old] = savedSpots.splice(i,1); persistSaved(); toast("Spot eliminado", {label:"Deshacer", fn:() => { savedSpots.splice(i,0,old); persistSaved(); afterSpots(); }}); afterSpots(); return; }
  if(F.name && F.name !== "Mi ubicación"){ addSpot(F.name); return; }
  openDlg("Guardar spot", `<form method="dialog" id="fS"><label class="f">Nombre<input name="n" required maxlength="60" placeholder="Ej. La piedra de afuera" autofocus></label><div class="fa"><button class="btn solid">Guardar spot</button></div></form>`, "sm");
  $("#fS").onsubmit = e => { const n = e.target.n.value.trim(); if(n){ F.name = n; addSpot(n); } };
}
function addSpot(n){ savedSpots.unshift({n, lat:F.lat, lon:F.lon}); const ok = persistSaved(); afterSpots(); toast(ok ? "Spot guardado" : "Guardado sólo hasta cerrar: el navegador bloquea el almacenamiento"); }
function afterSpots(){ drawSpots(selectPoint); if(F) renderPanel(); if(VIEW === "spots") renderCompare(); }

/* ---------- Veredicto ---------- */
function verdict(f){
  const now = f.now, cur = f.windows.find(w => w.start <= now && w.end > now), next = f.windows.find(w => w.start > now), s = f.scores[f.idxNow];
  const span = w => `${hhmm(w.start)} a ${hhmm(w.end)}`;
  if(cur) return {w:cur, h:"Sal ya", p:`La ventana sigue abierta hasta las ${hhmm(cur.end)}. Te quedan ${fmtDur(cur.end-now)}.`};
  if(next){
    const rd = relDay(next.start, now), day = rd === "Hoy" ? "Hoy" : rd === "Mañana" ? "Mañana" : "El "+DOWL[next.start.getDay()];
    return {w:next, h:`${day}, de ${span(next)}`, p: rd === "Hoy" ? `Empieza en ${fmtDur(next.start-now)}.`
      : s.safety.level === 2 ? `Ahora no salgas: ${s.safety.why[0]}.` : "Hoy ya no queda una ventana que valga el viaje."};
  }
  const bad = f.scores.filter(x => x.time > now && x.safety.level === 2).length;
  return {w:null, h:"Mejor en tierra", p: bad > 24 ? "El mar no da tregua en los próximos días. Revisa de nuevo mañana." : "No hay una ventana clara en los próximos días. Prueba otro punto."};
}
function winWhy(w){
  const y = [];
  if(w.peak.lightTag) y.push([w.peak.lightTag === "amanecer" ? "sunrise" : "sunset", cap(w.peak.lightTag)]);
  y.push([w.peak.rising ? "up" : "downa", "Marea "+(w.peak.rising ? "subiendo" : "bajando")]);
  y.push(["waves", w.peak.flow > .6 ? "Corriente fuerte" : w.peak.flow > .3 ? "Agua en movimiento" : "Corriente floja"]);
  if(w.nearest && w.nearestMin < 110) y.push(["clock", (w.nearest.type === "alta" ? "Pleamar " : "Bajamar ")+hhmm(w.nearest.time)]);
  if(w.peak.solTag) y.push(["moon", "Solunar "+w.peak.solTag.kind]);
  if(moonInfo(w.peak.time).spring) y.push(["moon", "Marea viva"]);
  if(w.peak.wind > 25) y.push(["wind", "Viento "+U.wind(w.peak.wind)]);
  if(w.peak.pp > 55) y.push(["rain", "Lluvia "+w.peak.pp+"%"]);
  return `<div class="why">${y.map(([i,t]) => `<span>${icon(i)}${esc(t)}</span>`).join("")}</div>`;
}
const safeTag = s => `<span class="safe ${s.key}">${icon(["ok","warn","stop"][s.level])}${s.label}</span>`;

function tabResumen(){
  const s = F.scores[F.idxNow], v = verdict(F), i = F.idxNow, pr = pressureTrend(F,i), wt = WEIGHTS[F.region.coast], nx = F.tide.extremes.find(e => e.time > F.now);
  const st = (k,ic,val,sub) => `<div class="stat"><span class="k">${icon(ic)}${k}</span><b>${val}</b><small>${sub}</small></div>`;
  return `
  <section class="verdict">${dial(F)}
    <div><h2>${v.h}</h2><p>${esc(v.p)}</p>${safeTag(v.w ? v.w.safety : s.safety)}
    ${v.w && v.w.safety.why.length ? `<p class="mini">${esc(cap(v.w.safety.why.join(", ")))}.</p>` : ""}
    ${v.w ? `<button class="btn solid" data-plan="${F.windows.indexOf(v.w)}">${icon("cal")} Planear salida</button>` : ""}</div>
  </section>
  <section><div class="sh"><h2>Ahora mismo</h2><span>${hhmm(F.now)} en Panamá</span></div>
    ${s.safety.level ? `<p class="flag ${s.safety.key}">${icon(s.safety.level===2?"stop":"warn")} ${s.safety.label}: ${esc(s.safety.why.join(", "))}.</p>` : ""}
    <div class="stats">
      ${st("Marea","waves",U.tide(tideAt(F.tide,F.now) ?? s.height), `${s.rising?"Subiendo":"Bajando"}${nx ? `, ${nx.type==="alta"?"pleamar":"bajamar"} ${hhmm(nx.time)}` : ""}`)}
      ${st("Viento","wind",U.wind(s.wind), `${windDir(F.W.dir[i])}, rachas ${Math.round(U.windV(s.gust))}`)}
      ${st("Olas","ship",U.wave(F.tide.wave && F.tide.wave[i]), F.tide.period && F.tide.period[i] != null ? `Período ${Math.round(F.tide.period[i])} s` : "Altura significativa")}
      ${st("Agua","temp",U.temp(F.tide.sst && F.tide.sst[i],1), waterClarity(F,i).label+" (estimado)")}
      ${st("Presión","gauge",pr ? Math.round(pr.now)+" hPa" : "—", pr ? cap(pr.label) : "")}
      ${st("Lluvia","drop",F.W.pp[i] != null ? F.W.pp[i]+"%" : F.W.rain[i] != null ? F.W.rain[i].toFixed(1)+" mm/h" : "—", WMO(F.W.code[i]))}
    </div></section>
  <section><div class="sh"><h2>Los próximos días</h2><span>Toca un día</span></div>
    <div class="week">${F.days.map((d,k) => `<button data-day="${k}"><span>${k===0?"Hoy":DOW[d.date.getDay()]+" "+d.date.getDate()}</span>${wxIcon(d.code)}${ratingDots(d.rating.n)}<b>${Math.round(d.score)}</b></button>`).join("")}</div>${F.station ? `<button class="btn wide" data-tides>${icon("cal")} Tabla de mareas del mes</button>` : ""}</section>
  <section><div class="sh"><h2>Mejores ventanas para salir</h2></div>
    ${F.windows.length ? F.windows.map((w,k) => winCard(w,k)).join("") : emptyMsg("Ningún tramo destaca en los próximos días.")}</section>
  <section><div class="sh"><h2>Por qué ${Math.round(s.total)} puntos ahora</h2></div>
    <ul class="parts">${Object.keys(FACTORS).map(k => `<li><span>${FACTORS[k]}</span><i><b style="width:${(s.parts[k]/wt[k]*100).toFixed(0)}%"></b></i><em>${Math.round(s.parts[k])}<small>/${wt[k]}</small></em></li>`).join("")}</ul>
    ${s.total < s.raw-1 ? `<p class="mini">La suma daba ${Math.round(s.raw)}, pero el puntaje se limita a 30 cuando el mar es peligroso.</p>` : ""}
    ${F.region.coast === "caribe" ? `<p class="mini">En el Caribe la marea es de decímetros: aquí pesan más la luz, el clima y la luna.</p>` : ""}</section>`;
}
function winCard(w, k){
  return `<article class="win ${w.best?"best":""}"><header><div><span class="d">${relDay(w.start,F.now)}${w.best ? `<em>Mejor opción</em>` : ""}</span><h3>${hhmm(w.start)} – ${hhmm(w.end)}</h3></div>
    <div class="sc"><b>${Math.round(w.mean)}</b><span>${rating(w.mean).label}</span></div></header>
    ${winWhy(w)}<p>${winNote(w)}</p>${w.safety.level ? `<p class="mini">${icon("warn")} ${esc(cap(w.safety.why.join(", ")))}</p>` : ""}
    <footer><button class="btn" data-plan="${k}">${icon("cal")} Planear</button><button class="btn ghost" data-gear="${k}">Qué llevar</button></footer></article>`;
}

/* ---------- Pronóstico ---------- */
function tabPronostico(){
  return `<section><div class="days" role="group" aria-label="Día">${F.days.map((d,i) => `<button data-dsel="${i}" aria-pressed="${i===DAY}"><b>${i===0?"Hoy":DOW[d.date.getDay()]+" "+d.date.getDate()}</b><small>${U.hV(d.range).toFixed(1)} ${U.hU()}</small></button>`).join("")}</div>
    <div id="chartHost"></div><div id="dayInfo"></div></section>
    <section><div class="sh"><h2>Por horas</h2><span>Desliza hacia la derecha</span></div>${meteogram(F)}</section>
    <p class="fine">Alturas referidas al nivel medio del mar, no al cero de las cartas náuticas. Compara con la tabla oficial antes de una salida seria.</p>`;
}
function drawDay(){
  const h = $("#chartHost"); if(!h) return; const d = F.days[DAY]; dayChart(h, F, DAY);
  $("#dayInfo").innerHTML = `<div class="ext n${d.extremes.length}">${d.extremes.map(e => `<div class="${e.type}"><span>${icon(e.type==="alta"?"up":"downa")}${e.type==="alta"?"Pleamar":"Bajamar"}</span><b>${hhmm(e.time)}</b><small>${U.tide(e.height)}</small></div>`).join("")}</div>
    <div class="astro"><div>${moonIcon(d.moon)}<span><b>${d.moon.name}</b><small>${Math.round(d.moon.illum*100)}% iluminada${d.moon.spring?", marea viva":""}</small></span></div>
    <div>${icon("sunrise")}<span><b>${d.sunrise?hhmm(d.sunrise):"—"}</b><small>Amanecer</small></span></div><div>${icon("sunset")}<span><b>${d.sunset?hhmm(d.sunset):"—"}</b><small>Atardecer</small></span></div></div>
    <ul class="sol">${d.periods.map(p => `<li class="${p.kind}"><b>${hhmm(p.start)} – ${hhmm(p.end)}</b><span>${p.kind==="mayor"?"Mayor":"Menor"}, ${p.ev.charAt(0).toLowerCase()+p.ev.slice(1)}</span></li>`).join("")}</ul>`;
}

/* ---------- Qué pescar ---------- */
function lureCard(l, rank, colors){
  return `<article class="card lure"><header><span class="lure-ico">${LURE_ICONS[l.ico]}</span><h3>${esc(l.n)}</h3>${rank?`<span class="rk">${rank}</span>`:""}</header>
    <div class="reel"><div class="reel__surf"></div><div class="reel__floor"></div><span class="reel__tech">${esc(l.label)}</span><span class="bait b-${l.bait} a-${l.anim}"></span></div>
    <p>${esc(l.tech)}</p>${colors?`<div class="colors">${colors.map(c=>`<span><b style="background:${c[1]}"></b>${esc(c[0])}</span>`).join("")}</div>`:""}
    <a class="link" target="_blank" rel="noopener" href="https://www.youtube.com/results?search_query=${encodeURIComponent(l.vid)}">Ver la técnica en video ${icon("ext")}</a></article>`;
}
function tabPesca(){
  const best = F.windows.find(w => w.best), opts = [[F.idxNow,"Ahora"], ...F.windows.map(w => [w.peak.i, `${relDay(w.start,F.now)} ${hhmm(w.start)}`+(w.best?" (mejor)":"")])];
  if(CTXI == null) CTXI = best ? best.peak.i : F.idxNow;
  const c = contextAt(F, CTXI);
  return `<section><label class="f inline">Prepárame para<select id="ctxSel">${opts.map(([i,n]) => `<option value="${i}" ${i===CTXI?"selected":""}>${n}</option>`).join("")}</select></label>
    <div class="why"><span>${icon("drop")}Agua ${c.clarity.label.toLowerCase()}</span><span>${icon("sun")}${c.lowLight?"Luz baja":"Luz plena"}</span><span>${icon("waves")}Corriente ${c.flowStrength>.6?"fuerte":c.flowStrength>.3?"media":"floja"}</span><span>${icon(c.rising?"up":"downa")}Marea ${c.rising?"subiendo":"bajando"}</span></div>
    <p class="mini">${esc(F.region.note)}</p></section>
  <section><div class="sh"><h2>Qué puedes encontrar</h2></div><div class="species">${c.species.map(spRow).join("")}</div></section>
  <section><div class="sh"><h2>Señuelos, en orden</h2></div><div class="cards">${c.lures.map(l => lureCard(l, l.rank, l.colors)).join("")}</div></section>
  <section><div class="sh"><h2>Bajos de línea que debes llevar</h2></div><div class="cards">${c.leaders.map(g => `<article class="card"><header><h3>${esc(g.n)}</h3>${g.toothy?`<span class="cut">Corta línea</span>`:""}</header><p>${esc(g.why)}</p><p class="mini">Para ${esc(g.species.join(", "))}</p></article>`).join("")}
    <article class="card"><header><h3>Cómo montarlos</h3></header><p>Lleva 3 o 4 bajos ya montados de 30 a 40 cm en el chaleco, unidos al multifilamento con nudo FG o con una microswivel de calidad. Así cambias de configuración en 30 segundos cuando entra pez con dientes.</p>
    <p class="mini">El fluorocarbono grueso resiste roce y dientes ocasionales sin espantar como el alambre. El cable de acero es innegociable con sierra grande, wahoo, macarela rey y picúa.</p></article></div></section>`;
}
const spRow = sp => `<button class="sp" data-sp="${sp.key}">${fishSVG(SPECIES[sp.key].fig)}<span><b>${esc(sp.n)}</b><small>${esc(sp.sci)}</small></span>${(r => r ? `<em class="cut">${r.keep ? "Máx. 1" : "Liberar"}</em>` : sp.toothy?`<em class="cut">Corta línea</em>`:"")(ruleFor({sp:sp.key}))}${icon("right")}</button>`;
function speciesDlg(k){
  const s = SPECIES[k], t = LEADER_TIERS[s.tier], n = CATCHES.filter(c => c.sp === k).length;
  openDlg(s.n, `<div class="sp-hero">${fishSVG(s.fig)}</div><p class="sci">${esc(s.sci)}</p><p>${esc(s.note)}</p>
    <dl class="dl"><dt>Dónde anda</dt><dd>${esc(cap(s.layer.replace("-"," y ")))}</dd><dt>Vertiente</dt><dd>${{pac:"Pacífico",car:"Caribe",ambas:"Pacífico y Caribe"}[s.coast]}</dd><dt>Bajo de línea</dt><dd><b>${esc(t.n)}</b><br>${esc(t.why)}</dd><dt>Norma</dt><dd>${(r => !r ? "Cuenta para el límite de 25 por bote y día (15 en salida turística)." : r.keep ? "Se pesca y se libera. Puedes retener 1 por bote y día, sin venderlo." : "<b>Liberación obligatoria.</b> Si muere, se devuelve al mar y se reporta.")(ruleFor({sp:k}))}${k==="cubera"?" La cubera del Caribe es de liberación obligatoria.":""}</dd><dt>En tu bitácora</dt><dd>${n ? n+(n===1?" captura":" capturas") : "Todavía ninguna"}</dd></dl>
    <div class="fa"><button class="btn solid" data-newcatch="${k}">${icon("plus")} Anotar captura</button></div>`);
}

/* ---------- Normativa ---------- */
function tabZona(){
  const rule = (lv,h,p) => `<article class="rule ${lv}">${icon({stop:"stop",warn:"warn",ok:"ok",info:"info"}[lv])}<div><h3>${esc(h)}</h3><p>${p}</p></div></article>`;
  return `<section><div class="sh"><h2>En este punto</h2></div>${F.zones.length ? F.zones.map(z => rule(z.level,z.name,esc(z.text))).join("")
    : rule("ok","Sin zona restringida conocida","No cae dentro de las áreas protegidas ni zonas de exclusión cargadas en la app. Eso no garantiza que puedas pescar: pueden existir reglas municipales, propiedad privada o restricciones portuarias.")}</section>
  <section><div class="sh"><h2>Reglas nacionales</h2></div>${NATIONAL_RULES.map(r => rule(r.level,r.h,r.p)).join("")}<button class="lnk" data-drules>${icon("id")} Qué carné necesitas y cuánto cuesta</button></section>
  <p class="fine">Los límites del mapa son aproximados. No son cartografía oficial ni asesoría legal. Verifica con ARAP, MiAmbiente y la AMP.</p>`;
}

/* ---------- Eventos del panel ---------- */
panel.addEventListener("click", e => {
  const t = e.target.closest("[data-tab],[data-day],[data-dsel],[data-plan],[data-gear],[data-sp],[data-go],[data-pt],[data-retry],[data-tides]"); if(!t) return; const d = t.dataset;
  if(d.tab) setTab(d.tab);
  else if(d.tides != null) tidesDlg();
  else if(d.day){ DAY = +d.day; setTab("pronostico"); }
  else if(d.dsel){ DAY = +d.dsel; $$("[data-dsel]").forEach(b => b.setAttribute("aria-pressed", b === t)); drawDay(); }
  else if(d.plan) planDlg(F.windows[+d.plan]);
  else if(d.gear){ CTXI = F.windows[+d.gear].peak.i; setTab("pesca"); }
  else if(d.sp) speciesDlg(d.sp); else if(d.go) go(d.go);
  else if(d.pt) pickRank(d.pt);
  else if(d.retry === "home") renderHome(); else if(d.retry === "point") selectPoint(...selectPoint.last);
});
panel.addEventListener("change", e => { if(e.target.id === "ctxSel"){ CTXI = +e.target.value; renderTab(); } });
panel.addEventListener("keydown", e => {
  if(e.target.getAttribute("role") !== "tab" || !/^Arrow(Left|Right)$/.test(e.key)) return;
  const i = (TABS.findIndex(t => t[0] === TAB)+(e.key === "ArrowRight" ? 1 : TABS.length-1))%TABS.length; setTab(TABS[i][0]); $("#t-"+TAB).focus();
});

/* ============================================================
   Plan de salida: texto para WhatsApp, calendario y lista
   ============================================================ */
function shareText(){
  const v = verdict(F), s = F.scores[F.idxNow];
  return `${titleOf(F)} en Marea PA\n${v.w ? `Mejor ventana: ${relDay(v.w.start,F.now).toLowerCase()} ${hhmm(v.w.start)} a ${hhmm(v.w.end)} (${Math.round(v.w.mean)}/100)` : v.h}\nViento ${U.wind(s.wind)}, olas ${U.wave(s.wave)}`;
}
function planText(w, o){
  const h = w.items[Math.floor(w.items.length/2)], ex = F.tide.extremes.filter(e => Math.abs(e.time-w.peak.time) < 7*HOUR).map(e => `${e.type==="alta"?"pleamar":"bajamar"} ${hhmm(e.time)}`).join(", ");
  return [`Plan de salida: ${titleOf(F)}`, `${cap(DOWL[w.start.getDay()])} ${w.start.getDate()} ${MES[w.start.getMonth()]}, ${hhmm(w.start)} a ${hhmm(w.end)}`,
    o.ret && `Regreso previsto: ${o.ret}`, o.who && `Vamos: ${o.who}`, o.boat && `Embarcación: ${o.boat}`,
    `Condiciones: ${w.safety.label.toLowerCase()}, viento ${U.wind(h.wind)}, olas ${U.wave(h.wave)}`, ex && `Marea: ${ex}`,
    `Ubicación: https://maps.google.com/?q=${F.lat.toFixed(5)},${F.lon.toFixed(5)}`, o.ret && "Si no aviso a esa hora, llámame."].filter(Boolean).join("\n");
}
function icsFor(w){
  const z = d => new Date(paToUTC(d)).toISOString().replace(/[-:]|\.\d{3}/g,""), q = s => s.replace(/([\\;,])/g,"\\$1").replace(/\n/g,"\\n");
  const fold = l => { const o = []; let b = ""; for(const ch of l){ if(new TextEncoder().encode(b+ch).length > 73){ o.push(b); b = " "; } b += ch; } o.push(b); return o.join("\r\n"); };
  return ["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//Marea PA//ES","BEGIN:VEVENT",`UID:${paToUTC(w.start)}-${F.lat}-${F.lon}@marea-pa`,`DTSTAMP:${z(nowPA())}`,`DTSTART:${z(w.start)}`,`DTEND:${z(w.end)}`,
    `SUMMARY:${q("Pesca en "+titleOf(F))}`,`DESCRIPTION:${q(planText(w,{})+"\n"+pointURL(F.lat,F.lon,F.name))}`,`GEO:${F.lat.toFixed(5)};${F.lon.toFixed(5)}`,
    "BEGIN:VALARM","ACTION:DISPLAY","DESCRIPTION:Tu ventana de pesca empieza en 90 minutos","TRIGGER:-PT90M","END:VALARM","END:VEVENT","END:VCALENDAR"].map(fold).join("\r\n");
}
function planDlg(w){
  const c = contextAt(F, w.peak.i), last = LS.get("plan", {});
  openDlg("Planear salida", `<div class="plan-h"><b>${esc(titleOf(F))}</b><span>${relDay(w.start,F.now)}, ${hhmm(w.start)} – ${hhmm(w.end)}</span>${safeTag(w.safety)}</div>
    <form id="fP"><div class="g2"><label class="f">Quiénes van<input name="who" maxlength="120" value="${esc(last.who||"")}" placeholder="Ana, Luis"></label><label class="f">Hora de regreso<input name="ret" type="time" value="${hhmm(new Date(+w.end+HOUR))}"></label></div>
    <label class="f">Embarcación o acceso<input name="boat" maxlength="120" value="${esc(last.boat||"")}" placeholder="Panga blanca 23 pies, o desde la roca"></label></form>
    <pre id="pTxt"></pre>
    <div class="fa"><a class="btn solid" id="pWa" target="_blank" rel="noopener">${icon("msg")} Enviar por WhatsApp</a><button class="btn" id="pIcs">${icon("cal")} Al calendario</button><button class="btn" id="pCp">Copiar</button></div>
    <h3 class="mt">Lleva contigo</h3><ul class="dots-l"><li>Carné de pesca deportiva e identificación original. <button class="lnk in" data-mydocs>Mis documentos</button></li></ul><h3 class="mt">Lleva montado</h3><ul class="dots-l">${c.lures.slice(0,3).map(l => `<li>${esc(l.n)}, en ${esc(l.colors[0][0].toLowerCase())} o ${esc(l.colors[1][0].toLowerCase())}</li>`).join("")}${c.leaders.slice(0,3).map(l => `<li>${esc(l.n)}</li>`).join("")}</ul>
    <button class="link" data-chk>Abrir la lista de salida ${icon("right")}</button>`);
  const upd = () => { const f = $("#fP"), o = {who:f.who.value.trim(), ret:f.ret.value, boat:f.boat.value.trim()}, t = planText(w,o); LS.set("plan", {who:o.who, boat:o.boat}); $("#pTxt").textContent = t; $("#pWa").href = "https://wa.me/?text="+encodeURIComponent(t); return t; };
  upd(); $("#fP").oninput = upd; $("#fP").onsubmit = e => e.preventDefault(); $("#pCp").onclick = () => copy(upd());
  $("#pIcs").onclick = () => { download("salida-marea-pa.ics","text/calendar",icsFor(w)); toast("Ábrelo para añadirlo a tu calendario, con aviso 90 min antes"); };
  $("[data-chk]",dlg).onclick = () => { dlg.close(); GT = "lista"; go("guide"); };
}

/* ============================================================
   Comparar spots
   ============================================================ */
let CDAY = 0, CREG = "todo", RANK = [];
async function rankSpots(di){
  const sp = allSpots(), fs = await loadPoints(sp), key = dayKey(addDays(nowPA(), di));
  RANK = fs.map((f,i) => { if(!f) return null; f.name = sp[i].n; const b = bestBlock(f,key), d = f.days.find(d => d.key === key); return b && d ? {f, b, d, saved:sp[i].saved} : null; }).filter(Boolean).sort((a,b) => b.b.mean-a.b.mean);
  return RANK;
}
function pickRank(id){ const x = RANK.find(r => r.f.lat+","+r.f.lon === id); if(x) selectPoint(x.f.lat, x.f.lon, x.f.name, {open:true}); }
function rankRow(x, i, full){
  return `<li><button data-pt="${x.f.lat},${x.f.lon}"><span class="pos">${i+1}</span><span class="nm"><b>${esc(x.f.name)}${x.saved?icon("star","fill"):""}</b><small>${hhmm(x.b.start)} – ${hhmm(x.b.end)}</small></span>
    ${full ? `<span class="cx">${icon("wind")}${U.wind(x.b.peak.wind)}</span><span class="cx">${icon("waves")}${U.wave(x.b.peak.wave)}</span>` : ""}<span class="cs">${safeTag(x.b.safety)}</span><span class="badge n${rating(x.b.mean).n}">${Math.round(x.b.mean)}</span></button></li>`;
}
async function renderCompare(){
  const el = $("#v-spots"), now = nowPA();
  el.innerHTML = `<div class="wrap"><header class="vh"><h1>¿A dónde voy?</h1><p>Tus spots y los clásicos de la costa, ordenados por su mejor tramo de tres horas.</p></header>
    <div class="days" role="group" aria-label="Día">${[...Array(DAYS)].map((_,i) => { const d = addDays(now,i); return `<button data-cd="${i}" aria-pressed="${i===CDAY}"><b>${relDay(d,now)}</b></button>`; }).join("")}</div>
    <div class="seg" role="group" aria-label="Filtrar">${[["todo","Todos"],["pacifico","Pacífico"],["caribe","Caribe"],["mios","Mis spots"]].map(([k,n]) => `<button data-cr="${k}" aria-pressed="${k===CREG}">${n}</button>`).join("")}</div>
    <div id="cmp">${skeleton(8)}</div></div>`;
  const my = renderCompare.id = (renderCompare.id||0)+1;
  try{ const r = await rankSpots(CDAY); if(my !== renderCompare.id) return;
    const l = r.filter(x => CREG === "todo" || (CREG === "mios" ? x.saved : x.f.region.coast === CREG));
    $("#cmp").innerHTML = l.length ? `<ol class="rank full">${l.map((x,i) => rankRow(x,i,true)).join("")}</ol>` : emptyMsg(CREG === "mios" ? "Aún no guardas spots. Toca un punto del mapa y pulsa Guardar." : CDAY === 0 ? "Hoy ya no quedan tres horas por delante. Mira mañana." : "Sin datos para ese día.");
  }catch(e){ if(my === renderCompare.id) $("#cmp").innerHTML = errBox(e,"cmp"); }
}
$("#v-spots").addEventListener("click", e => { const t = e.target.closest("[data-cd],[data-cr],[data-pt],[data-retry]"); if(!t) return; const d = t.dataset;
  if(d.cd){ CDAY = +d.cd; renderCompare(); } else if(d.cr){ CREG = d.cr; renderCompare(); } else if(d.pt) pickRank(d.pt); else renderCompare(); });

/* ============================================================
   Bitácora
   ============================================================ */
const spName = c => c.sp && SPECIES[c.sp] ? SPECIES[c.sp].n : (c.spOther || "Otra especie");
async function loadCatches(){ CATCHES = (await DB.all("catches")).sort((a,b) => b.when < a.when ? -1 : 1); drawCatches(CATCHES.map(c => ({...c, spName:spName(c)})), catchDlg); }
const fmtWhen = iso => { const d = parseLocal(iso); return `${DOW[d.getDay()]} ${d.getDate()} ${MES[d.getMonth()]} ${d.getFullYear()}, ${hhmm(d)}`; };
const sizeOf = c => [c.len && c.len+" cm", c.kg && c.kg+" kg"].filter(Boolean).join(", ");
function tally(fn){ const m = new Map(); for(const c of CATCHES){ const k = fn(c); if(k) m.set(k,(m.get(k)||0)+1); } return [...m].sort((a,b) => b[1]-a[1]); }
function renderLog(){
  const n = CATCHES.length, N = CATCHES.reduce((a,c) => a+qtyOf(c), 0), today = dayKey(nowPA()), kept = keptOn(CATCHES, today), max = dayLimit(PREFS.trip), el = $("#v-log"), big = CATCHES.filter(c => c.kg).sort((a,b) => b.kg-a.kg)[0];
  const phase = tally(c => c.cond && (c.cond.rising ? "Marea subiendo" : "Marea bajando")), lures = tally(c => c.lure && LURES[c.lure] && LURES[c.lure].n), hours = tally(c => { const h = parseLocal(c.when).getHours(); return h < 5 || h >= 20 ? "Noche" : h < 9 ? "Amanecer (5 a 9)" : h < 16 ? "Pleno día (9 a 16)" : "Atardecer (16 a 20)"; });
  el.innerHTML = `<div class="wrap"><header class="vh row"><div><h1>Bitácora</h1><p>Cada captura guarda sola la marea, la luna y el viento de ese momento.</p></div><button class="btn solid" data-new>${icon("plus")} Anotar captura</button></header>
  ${n ? `<div class="stats four"><div class="stat"><span class="k">Capturas</span><b>${N}</b></div><div class="stat"><span class="k">Especies</span><b>${tally(spName).length}</b></div><div class="stat"><span class="k">Liberadas</span><b>${Math.round(CATCHES.filter(c=>c.rel).reduce((a,c) => a+qtyOf(c), 0)/N*100)}%</b></div><div class="stat"><span class="k">Mayor</span><b>${big?big.kg+" kg":"—"}</b><small>${big?esc(spName(big)):"Anota el peso"}</small></div></div>
    ${CATCHES.some(c => dayOf(c) === today) ? `<div class="lim ${kept > max ? "stop" : kept >= max-5 ? "warn" : ""}"><span>Retenidos hoy</span><b>${kept} de ${max}</b><i><u style="width:${Math.min(100,kept/max*100)}%"></u></i><small>Límite por bote y día. Suma lo que retengan los demás a bordo.</small></div>` : ""}
    <section class="pat"><h2>Tu patrón</h2>${n < 5 ? `<p class="mini">Con ${5-n} ${5-n===1?"captura más":"capturas más"} empiezo a mostrarte a qué hora, con qué marea y con qué señuelo te funciona.</p>` : `<div class="g3"><div><h3>Hora</h3>${hbars(hours,"capturas")}</div><div><h3>Marea</h3>${phase.length?hbars(phase,"capturas"):emptyMsg("Sin datos de marea.")}</div><div><h3>Señuelo</h3>${lures.length?hbars(lures.slice(0,5),"capturas"):emptyMsg("Anota el señuelo.")}</div></div>`}</section>
    <div class="catches">${CATCHES.map(c => `<button class="catch" data-c="${esc(c.id)}"><span class="ph-img">${c.photo?`<img src="${esc(c.photo)}" alt="" loading="lazy">`:c.sp&&SPECIES[c.sp]?fishSVG(SPECIES[c.sp].fig):icon("fish")}</span><span class="ci"><b>${esc(spName(c))}${qtyOf(c) > 1 ? " ×"+qtyOf(c) : ""}</b><small>${esc([sizeOf(c), c.place].filter(Boolean).join(" · "))}</small><small>${fmtWhen(c.when)}</small></span>${c.dead?`<em>Devuelto</em>`:c.rel?`<em>Liberado</em>`:""}</button>`).join("")}</div>
    <div class="fa"><button class="btn solid" data-rep>${icon("checks")} Reporte para ARAP</button><button class="btn" data-csv>${icon("download")} Exportar a Excel (CSV)</button></div>`
  : `<div class="zero">${fishSVG("rooster")}<h2>Tu primera captura va aquí</h2><p>Anota especie, talla, señuelo y foto. Se queda en tu teléfono: tus spots no los ve nadie.</p><button class="btn solid" data-new>${icon("plus")} Anotar captura</button></div>`}</div>`;
}
$("#v-log").addEventListener("click", e => { const t = e.target.closest("[data-new],[data-c],[data-csv],[data-rep]"); if(!t) return;
  if(t.dataset.c) catchDlg(t.dataset.c); else if("new" in t.dataset) catchForm(); else if("rep" in t.dataset) reportDlg(); else exportCSV(); });
document.addEventListener("click", e => { const t = e.target.closest("[data-newcatch]"); if(t) catchForm(null, t.dataset.newcatch); });

function catchDlg(id){
  const c = CATCHES.find(x => x.id === id); if(!c) return; const k = c.cond;
  openDlg(spName(c), `${c.photo?`<img class="full" src="${esc(c.photo)}" alt="Foto de la captura">`:c.sp&&SPECIES[c.sp]?`<div class="sp-hero">${fishSVG(SPECIES[c.sp].fig)}</div>`:""}
    <dl class="dl"><dt>Cuándo</dt><dd>${fmtWhen(c.when)}</dd>${c.place?`<dt>Dónde</dt><dd>${esc(c.place)}</dd>`:""}${sizeOf(c)?`<dt>Talla</dt><dd>${esc(sizeOf(c))}</dd>`:""}${c.lure&&LURES[c.lure]?`<dt>Señuelo</dt><dd>${esc(LURES[c.lure].n)}</dd>`:""}
    ${qtyOf(c) > 1?`<dt>Cantidad</dt><dd>${qtyOf(c)}</dd>`:""}<dt>Destino</dt><dd>${fateOf(c)}</dd>${k?`<dt>Condiciones</dt><dd>Marea ${U.tide(k.tide)}, ${k.rising?"subiendo":"bajando"}. Viento ${U.wind(k.wind)}, olas ${U.wave(k.wave)}. Actividad ${k.score}/100.</dd>`:""}<dt>Luna</dt><dd>${moonInfo(parseLocal(c.when)).name}</dd>${c.notes?`<dt>Notas</dt><dd>${esc(c.notes)}</dd>`:""}</dl>${noticeHTML(catchNotices(c, CATCHES, PREFS.trip).filter(x => x.lv !== "info"))}
    <div class="fa">${Number.isFinite(c.lat)?`<button class="btn" id="cSee">${icon("map")} Ver el punto</button>`:""}<button class="btn" id="cEd">${icon("edit")} Editar</button><button class="btn danger" id="cDel">${icon("trash")} Eliminar</button></div>`);
  if($("#cSee")) $("#cSee").onclick = () => { dlg.close(); selectPoint(c.lat,c.lon,c.place||null,{open:true}); };
  $("#cEd").onclick = () => catchForm(c);
  $("#cDel").onclick = async () => { dlg.close(); await DB.del("catches",c.id); await loadCatches(); if(VIEW==="log") renderLog(); toast("Captura eliminada", {label:"Deshacer", fn:async () => { await DB.put("catches",c); await loadCatches(); if(VIEW==="log") renderLog(); }}); };
}
/* ---------- Tabla de mareas: cualquier mes, sin internet ---------- */
function tidesDlg(off = 0){
  const [lat, lon, name] = selectPoint.last, now = nowPA(), m0 = new Date(now.getFullYear(), now.getMonth()+off, 1), n = new Date(m0.getFullYear(), m0.getMonth()+1, 0).getDate();
  const T = tideTable(lat, lon, m0, n); if(!T) return toast("No hay estación de marea cerca de este punto");
  const mx = Math.max(...T.days.map(d => d.range)), ml = new Intl.DateTimeFormat("es", {month:"long", year:"numeric"}).format(m0), today = dayKey(now), cols = Math.max(...T.days.map(d => d.ex.length));
  openDlg("Tabla de mareas", `<div class="tt-h"><button class="ib" id="tPrev" aria-label="Mes anterior">${icon("left")}</button><b>${cap(ml)}</b><button class="ib" id="tNext" aria-label="Mes siguiente">${icon("right")}</button></div>
    <p class="mini">${esc(name || lat.toFixed(3)+", "+lon.toFixed(3))}. Estación más cercana: ${esc(T.station.name)}, a ${Math.round(T.station.km)} km. Alturas en ${U.hU()==="ft"?"pies":"metros"} sobre el nivel medio.</p>
    <div class="tt-w"><table class="tt"><thead><tr><th scope="col">Día</th><th scope="col" colspan="${cols}">Pleamar <i class="up"></i> y bajamar <i class="dn"></i></th><th scope="col">Amplitud</th></tr></thead><tbody>${T.days.map(d => { const mi = moonInfo(new Date(+d.date+12*HOUR)), key = /llena|nueva/i.test(mi.name);
      return `<tr class="${dayKey(d.date)===today?"now":""} ${dayKey(d.date)<today?"past":""}"><th scope="row">${DOW[d.date.getDay()]} ${d.date.getDate()}${key?`<small>${esc(mi.name)}</small>`:""}</th>${[...Array(cols)].map((_,i) => { const e = d.ex[i]; return e ? `<td class="${e.type==="alta"?"hi":"lo"}"><b>${hhmm(e.time)}</b><small>${U.tide(e.height).replace(/ .*/,"")}</small></td>` : "<td></td>"; }).join("")}<td class="rg"><i style="width:${Math.round(d.range/mx*100)}%"></i><small>${U.hV(d.range).toFixed(1)}</small></td></tr>`; }).join("")}</tbody></table></div>
    <p class="mini">Calculada en tu teléfono con constantes de NOAA${T.station.refs.armuelles?" y TICON-4":""}. El viento y la presión la cambian. No la uses para navegar.</p>`, "wide");
  $("#tPrev").onclick = () => tidesDlg(off-1); $("#tNext").onclick = () => tidesDlg(off+1);
  const r = $(".tt .now"); if(r) r.scrollIntoView({block:"center"});
}
async function shrink(file){
  const b = await createImageBitmap(file), k = Math.min(1, 1280/Math.max(b.width,b.height)), c = document.createElement("canvas"); c.width = b.width*k; c.height = b.height*k;
  c.getContext("2d").drawImage(b,0,0,c.width,c.height); return c.toDataURL("image/jpeg",.82);
}
function catchForm(c, spKey, pre = {}){
  const e = c || {}, spots = allSpots(), here = F && {n:titleOf(F), lat:F.lat, lon:F.lon};
  const places = [...(c && Number.isFinite(c.lat) ? [{n:c.place||"Punto original", lat:c.lat, lon:c.lon}] : []), ...(here ? [here] : []), ...spots.filter(s => !(here && sameSpot(s,here.lat,here.lon)))];
  const sel = e.sp || spKey || "", order = Object.keys(SPECIES).sort((a,b) => SPECIES[a].n.localeCompare(SPECIES[b].n,"es"));
  let photo = e.photo || pre.photo || null; const oName = e.spOther||pre.other||"", oth = c ? !e.sp : !!pre.other, other0 = oth && !REG_EXTRA.some(r => r.n===oName);
  openDlg(c ? "Editar captura" : "Anotar captura", `<form id="fC">
    <label class="f">Especie<select name="sp" required><option value="">Elige una</option>${order.map(k => `<option value="${k}" ${k===sel?"selected":""}>${esc(SPECIES[k].n)}</option>`).join("")}<optgroup label="Liberación obligatoria">${REG_EXTRA.map(r => `<option ${oth&&oName===r.n?"selected":""}>${r.n}</option>`).join("")}</optgroup><option value="_" ${oth&&!REG_EXTRA.some(r => r.n===oName)?"selected":""}>Otra</option></select></label>
    <label class="f" id="oth" ${other0?"":"hidden"}>Nombre de la especie<input name="spOther" maxlength="60" value="${esc(oName)}"></label>
    <div id="fN" aria-live="polite"></div>
    <div class="g2"><label class="f">Destino<select name="fate">${[["keep","Lo retuve"],["rel","Lo liberé vivo"],["dead","Lo devolví muerto"]].map(([k,n]) => `<option value="${k}" ${k===(e.dead?"dead":e.rel?"rel":"keep")?"selected":""}>${n}</option>`).join("")}</select></label><label class="f">Cantidad<input name="qty" type="number" inputmode="numeric" min="1" max="99" step="1" value="${qtyOf(e)}"></label></div>
    <div class="g2"><label class="f">Largo (cm)<input name="len" type="number" inputmode="decimal" min="0" max="600" step="any" value="${e.len||""}"></label><label class="f">Peso (kg)<input name="kg" type="number" inputmode="decimal" min="0" max="900" step="any" value="${e.kg||""}"></label></div>
    <div class="g2"><label class="f">Fecha y hora<input name="when" type="datetime-local" required value="${e.when||fmtIso(nowPA())}" max="${fmtIso(nowPA())}"></label>
    <label class="f">Señuelo<select name="lure"><option value="">Sin anotar</option>${Object.keys(LURES).map(k => `<option value="${k}" ${k===e.lure?"selected":""}>${esc(LURES[k].n)}</option>`).join("")}</select></label></div>
    <label class="f">Lugar<select name="pl">${places.map((p,i) => `<option value="${i}">${esc(p.n)}</option>`).join("")}<option value="gps">Mi ubicación (GPS)</option><option value="no" ${c&&!Number.isFinite(c.lat)?"selected":""}>No guardar lugar</option></select></label>
    <label class="photo"><input type="file" name="photo" accept="image/*"><span id="phP">${photo?`<img src="${esc(photo)}" alt="Foto actual">`:`${icon("camera")} Añadir foto`}</span></label><div id="fId" class="idbox"></div>
    <label class="f">Notas<textarea name="notes" rows="2" maxlength="600" placeholder="Profundidad, color, qué hizo…">${esc(e.notes||"")}</textarea></label>
    <div class="fa"><button class="btn solid">Guardar captura</button></div></form>`);
  const f = $("#fC");
  const isKey = v => Object.hasOwn(SPECIES, v), who = () => isKey(f.sp.value) ? {sp:f.sp.value, spOther:null} : {sp:null, spOther:f.sp.value === "_" ? f.spOther.value.trim() : f.sp.value||null};
  let fateSet = !!c;                                                 // si el usuario ya eligió destino, no se lo cambio
  const at = () => { const p = places[+f.pl.value]; return p ? {lat:p.lat, lon:p.lon} : {}; };
  const notice = () => { const x = {...who(), ...at(), id:e.id, when:f.when.value, qty:f.qty.value}, r = ruleFor(x);
    if(!fateSet) f.fate.value = r && r.keep === 0 ? "rel" : "keep";
    $("#fN").innerHTML = x.sp || x.spOther ? noticeHTML(catchNotices({...x, rel:f.fate.value !== "keep", dead:f.fate.value === "dead"}, CATCHES, PREFS.trip)) : ""; };
  f.fate.onchange = () => { fateSet = true; notice(); }; f.spOther.oninput = f.qty.oninput = f.when.onchange = f.pl.onchange = notice;
  f.sp.onchange = () => { $("#oth").hidden = f.sp.value !== "_"; notice(); };
  const askId = () => photo ? fishBox($("#fId"), {getPhoto:() => photo, pickLabel:"Toca el que coincida y relleno la especie.",
    coast:() => { const p = places[+f.pl.value]; return p ? (coastOf(p.lat,p.lon) === "caribe" ? "c" : "p") : null; },
    onPick:x => { const r = REG_EXTRA.find(r => r.re.test(x.es)); f.sp.value = r ? (r.n === x.es ? r.n : "_") : x.key || "_"; if(f.sp.value === "_") f.spOther.value = x.es; f.sp.onchange(); }}) : $("#fId").replaceChildren();
  if(!pre.photo) askId();
  notice();
  f.photo.onchange = async () => { const x = f.photo.files[0]; if(!x) return; try{ photo = await shrink(x); $("#phP").innerHTML = `<img src="${photo}" alt="Foto elegida">`; askId(); }catch(err){ toast("No pude leer esa imagen"); } };
  f.onsubmit = async ev => {
    ev.preventDefault(); const b = $("button.solid",f); b.disabled = true; b.textContent = "Guardando…";
    let p = null; const v = f.pl.value;
    if(v === "gps"){ try{ const g = await locate(); p = {lat:g.lat, lon:g.lon, n:"Mi ubicación"}; }catch(err){ toast(err.message); b.disabled = false; b.textContent = "Guardar captura"; return; } }
    else if(v !== "no") p = places[+v];
    const r = {id:e.id || "c"+Date.now().toString(36)+Math.random().toString(36).slice(2,6), ...who(), qty:clamp(Math.round(+f.qty.value)||1,1,99), len:+f.len.value||null, kg:+f.kg.value||null,
      when:f.when.value.slice(0,16), lure:f.lure.value||null, place:p?p.n:null, lat:p?p.lat:null, lon:p?p.lon:null, photo, notes:f.notes.value.trim(), rel:f.fate.value !== "keep", dead:f.fate.value === "dead", cond:null};
    const same = c && c.when === r.when && c.lat === r.lat && c.lon === r.lon; r.cond = same ? c.cond : p ? await conditionsAt(p, r.when) : null;
    const ok = await DB.put("catches", r); await loadCatches(); dlg.close(); if(VIEW === "log") renderLog();
    toast(ok ? "Captura guardada" : "Guardada sólo hasta cerrar: el navegador bloquea el almacenamiento", VIEW !== "log" ? {label:"Ver bitácora", fn:() => go("log")} : null);
  };
}
async function conditionsAt(p, when){
  const t = parseLocal(when); if(nowPA()-t > 48*HOUR) return null;       // hay datos desde ayer a las 00:00
  try{ const [f] = await loadPoints([p]); const i = f ? Math.round((t-f.tide.t[0])/HOUR) : -1; if(i < 0 || i >= f.scores.length) return null; const s = f.scores[i];
    return {tide:+s.height.toFixed(2), rising:s.rising, wind:s.wind, wave:s.wave, score:Math.round(s.total)}; }catch(e){ return null; }
}
function toCSV(rows){ const q = v => { v = v == null ? "" : String(v); if(/^[=+\-@\t\r]/.test(v) && isNaN(v)) v = "'"+v; return `"${v.replace(/"/g,'""')}"`; }; return "\ufeff"+rows.map(r => r.map(q).join(",")).join("\r\n"); }
function exportCSV(){
  const rows = [["Fecha","Especie","Cantidad","Largo cm","Peso kg","Señuelo","Lugar","Lat","Lon","Destino","Marea m","Fase","Viento km/h","Olas m","Actividad","Luna","Notas"], ...CATCHES.map(c => [c.when.replace("T"," "),spName(c),qtyOf(c),c.len,c.kg,c.lure&&LURES[c.lure]?LURES[c.lure].n:"",c.place,c.lat,c.lon,fateOf(c),c.cond?c.cond.tide:"",c.cond?(c.cond.rising?"Subiendo":"Bajando"):"",c.cond?c.cond.wind:"",c.cond?c.cond.wave:"",c.cond?c.cond.score:"",moonInfo(parseLocal(c.when)).name,c.notes])];
  download("bitacora-marea-pa.csv","text/csv;charset=utf-8",toCSV(rows));
}

/* ============================================================
   Guía
   ============================================================ */
let GT = "especies", GC = "todo";
const CHECK = [["Seguridad",["Chalecos para todos","Alguien en tierra sabe dónde voy y cuándo vuelvo","Teléfono cargado en bolsa estanca","Silbato, luz y bengalas","Botiquín y agua para el doble de tiempo","Combustible: un tercio ida, un tercio vuelta, un tercio de reserva"]],
  ["Papeles",["Licencia que me aplica, confirmada con ARAP","Documentos de la embarcación","Permiso del área protegida, si voy a una"]],
  ["Equipo",["Bajos ya montados, incluido uno de acero","Señuelos para superficie, media agua y fondo","Alicate, cortador y guantes","Anzuelos y anillas de repuesto","Báscula y cinta","Hielo o plan para liberar"]]];
function renderGuide(){
  const el = $("#v-guide"), done = LS.get("check", {});
  const body = GT === "especies" ? `<div class="seg" role="group" aria-label="Vertiente">${[["todo","Todas"],["pac","Pacífico"],["car","Caribe"],["cut","Cortan línea"]].map(([k,n]) => `<button data-gc="${k}" aria-pressed="${k===GC}">${n}</button>`).join("")}</div>
      <div class="sp-grid">${Object.entries(SPECIES).filter(([,s]) => GC === "todo" || (GC === "cut" ? s.toothy : s.coast === GC || s.coast === "ambas")).map(([k,s]) => `<button data-sp="${k}">${(r => r ? `<em class="cut">${r.keep ? "Máx. 1" : "Liberar"}</em>` : "")(ruleFor({sp:k}))}${fishSVG(s.fig)}<b>${esc(s.n)}</b><small>${esc(LEADER_TIERS[s.tier].n)}</small></button>`).join("")}</div>`
    : GT === "senuelos" ? `<div class="cards two">${Object.values(LURES).map(l => lureCard(l)).join("")}</div>`
    : `<div class="chk">${CHECK.map(([h,l],i) => `<section><h2>${h}</h2>${l.map((t,j) => `<label class="ck"><input type="checkbox" data-ck="${i}.${j}" ${done[i+"."+j]?"checked":""}><span>${t}</span></label>`).join("")}</section>`).join("")}</div><div class="fa"><button class="btn" data-ckr>${icon("undo")} Empezar de cero</button></div>`;
  el.innerHTML = `<div class="wrap"><header class="vh"><h1>Guía</h1><p>Lo que hay en estas aguas, cómo moverle el señuelo y qué revisar antes de zarpar.</p>${FISHID.ok ? `<button class="btn solid" data-ident>${icon("scan")} Identificar un pez por foto</button>` : ""}</header>
    <div class="tabs plain" role="tablist">${[["especies","Especies"],["senuelos","Señuelos"],["lista","Lista de salida"]].map(([k,n]) => `<button role="tab" data-gt="${k}" aria-selected="${k===GT}">${n}</button>`).join("")}</div>${body}</div>`;
}
$("#v-guide").addEventListener("click", e => { const t = e.target.closest("[data-gt],[data-gc],[data-sp],[data-ckr],[data-ident]"); if(!t) return; const d = t.dataset;
  if(d.ident != null) identifyDlg(); else if(d.gt){ GT = d.gt; renderGuide(); } else if(d.gc){ GC = d.gc; renderGuide(); } else if(d.sp) speciesDlg(d.sp); else { LS.set("check",{}); renderGuide(); } });
$("#v-guide").addEventListener("change", e => { const k = e.target.dataset.ck; if(k){ const d = LS.get("check",{}); d[k] = e.target.checked; LS.set("check",d); } });

/* ============================================================
   Ajustes
   ============================================================ */
let installEv = null;
addEventListener("beforeinstallprompt", e => { e.preventDefault(); installEv = e; if(VIEW === "more") renderMore(); });
function renderMore(){
  const seg = (k, o) => `<div class="seg" role="group">${o.map(([v,n]) => `<button data-pref="${k}" data-v="${v}" aria-pressed="${PREFS[k]===v}">${n}</button>`).join("")}</div>`;
  $("#v-more").innerHTML = `<div class="wrap narrow"><header class="vh"><h1>Perfil</h1></header>
  <section class="set docs" id="docs"></section>
  <section class="set"><h2>Unidades</h2><div><span>Viento</span>${seg("wind",[["kmh","km/h"],["kn","Nudos"],["mph","mph"]])}</div><div><span>Alturas</span>${seg("height",[["m","Metros"],["ft","Pies"]])}</div><div><span>Temperatura</span>${seg("temp",[["c","°C"],["f","°F"]])}</div>
    <div><span>Tipo de salida</span>${seg("trip",[["dep","Deportiva"],["tur","Turística"]])}</div>
    <div><label for="boat">Velocidad de tu embarcación</label><span class="num"><input id="boat" type="number" min="1" max="60" value="${PREFS.boat}"> nudos</span></div></section>
  ${installEv ? `<section class="set"><h2>Instalar</h2><p>Ponla en tu pantalla de inicio y consulta el último pronóstico aunque no tengas señal.</p><button class="btn solid" id="inst">${icon("download")} Instalar Marea PA</button></section>` : ""}
  <section class="set"><h2>Tus datos</h2><p>Spots, capturas y fotos viven sólo en este dispositivo. La copia no incluye tus documentos. Haz una copia antes de cambiar de teléfono o borrar datos del navegador.</p><div class="fa"><button class="btn" id="bk">${icon("download")} Descargar copia</button><label class="btn">${icon("upload")} Restaurar copia<input type="file" id="rs" accept="application/json,.json" hidden></label></div></section>
  <section class="set"><h2>Cómo leer el pronóstico</h2><p>El puntaje de 0 a 100 combina movimiento de agua, luz, amplitud, luna, período solunar y clima. Es una guía basada en reglas, no una garantía de picada. Si el viento, la ola o una tormenta hacen peligroso salir, el puntaje se limita a 30.</p>
    <p>La marea se calcula en tu teléfono con las constantes de las estaciones de Panamá, sobre el nivel medio del mar. En esteros y bahías cerradas puede desviarse. Viento, lluvia y olas vienen de un modelo de unos 25 km: no ve brisas ni chubascos muy locales. <b>Contrasta con la tabla oficial y no lo uses para navegar.</b></p></section>
  <section class="set"><h2>Fuentes</h2><p>Viento, lluvia, olas y agua: modelos GFS y GFS-Wave de <a href="https://www.noaa.gov" target="_blank" rel="noopener">NOAA</a>${NOAA.D ? `, corrida del ${fmtIso(utcToPA(NOAA.D.run)).replace("T"," a las ")}` : ""}. ${OPEN_METEO ? `Corriente y respaldo: <a href="https://open-meteo.com" target="_blank" rel="noopener">Open-Meteo</a>. ` : ""}Marea: constantes de NOAA CO-OPS y <a href="https://doi.org/10.17882/109129" target="_blank" rel="noopener">TICON-4</a> (CC BY 4.0), motor <a href="https://openwaters.io/tides/slackwater/" target="_blank" rel="noopener">Slackwater</a>. Identificador: <a href="https://huggingface.co/imageomics/bioclip" target="_blank" rel="noopener">BioCLIP</a>, ajustado con fotos abiertas de iNaturalist. Poblados: <a href="https://www.geonames.org" target="_blank" rel="noopener">GeoNames</a> (CC BY 4.0). Mapas: OpenStreetMap, Esri y OpenSeaMap. Costa: Natural Earth. Iconos: Lucide.</p></section></div>`;
  renderDocs();
  $("#boat").onchange = e => { PREFS.boat = clamp(+e.target.value||15,1,60); e.target.value = PREFS.boat; savePrefs(); renderMeasureBox(); };
  $("#bk").onclick = () => download("marea-pa-copia.json","application/json",JSON.stringify({app:"marea-pa", v:1, spots:savedSpots, catches:CATCHES}));
  $("#rs").onchange = e => restore(e.target.files[0]);
  if($("#inst")) $("#inst").onclick = async () => { installEv.prompt(); await installEv.userChoice; installEv = null; renderMore(); };
}
$("#v-more").addEventListener("click", e => { const t = e.target.closest("[data-pref]"); if(!t) return; PREFS[t.dataset.pref] = t.dataset.v; savePrefs(); renderMore(); if(F) renderPanel(); else renderHome(); renderTimebar(); });
async function restore(file){
  try{
    const j = JSON.parse(await file.text()); if(j.app !== "marea-pa") throw 0;
    const num = v => v == null || v === "" || !Number.isFinite(+v) ? null : +v, str = (v,n) => v == null ? null : String(v).slice(0,n);
    let ns = 0, nc = 0;
    for(const s of j.spots||[]){ const lat = num(s.lat), lon = num(s.lon); if(lat == null || lon == null || savedIndex(lat,lon) >= 0) continue; savedSpots.push({n:str(s.n,60)||"Spot", lat, lon}); ns++; }
    for(const c of j.catches||[]){ if(!c.id || !/^\d{4}-\d\d-\d\dT\d\d:\d\d/.test(c.when)) continue; const k = c.cond;
      await DB.put("catches", {id:str(c.id,40), sp:Object.hasOwn(SPECIES,c.sp)?c.sp:null, spOther:str(c.spOther,60), len:num(c.len), kg:num(c.kg), when:c.when.slice(0,16), lure:Object.hasOwn(LURES,c.lure)?c.lure:null, place:str(c.place,60), lat:num(c.lat), lon:num(c.lon),
        photo:/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(c.photo||"")?c.photo:null, notes:str(c.notes,600), qty:clamp(Math.round(num(c.qty))||1,1,99), rel:!!c.rel, dead:!!(c.rel&&c.dead), cond:k&&num(k.tide)!=null?{tide:num(k.tide), rising:!!k.rising, wind:num(k.wind), wave:num(k.wave), score:num(k.score)}:null}); nc++; }
    persistSaved(); await loadCatches(); drawSpots(selectPoint); toast(`Copia restaurada. Spots nuevos: ${ns}. Capturas: ${nc}.`);
  }catch(e){ toast("Ese archivo no es una copia de Marea PA"); }
}

/* ============================================================
   Mapa: buscador, capas, tiempo, medir
   ============================================================ */
$("#sIc").innerHTML = icon("search"); $("#btnGeo").innerHTML = icon("locate");
$("#chips").innerHTML = Object.entries(LAYERS).map(([k,l]) => `<button data-layer="${k}" aria-pressed="false">${icon(l.ic)}${l.label}</button>`).join("");
$("#tools").innerHTML = `<button class="ib" id="tLay" aria-label="Mapa base y elementos" title="Mapa base">${icon("layers")}</button><button class="ib" id="tMea" aria-label="Medir distancia" title="Medir distancia" aria-pressed="false">${icon("ruler")}</button>`;
$("#chips").addEventListener("click", async e => {
  const b = e.target.closest("[data-layer]"); if(!b || !WXMAP.ok) return; const k = b.getAttribute("aria-pressed") === "true" ? null : b.dataset.layer;
  $$("#chips button").forEach(x => { x.setAttribute("aria-pressed", x.dataset.layer === k); x.classList.toggle("busy", x.dataset.layer === k); });
  if(isMobile() && k) setSnap("low");
  try{ await setLayer(k); }catch(err){ toast(err.message); $$("#chips button").forEach(x => x.setAttribute("aria-pressed", false)); WXMAP.layer = null; }
  $$("#chips button").forEach(x => x.classList.remove("busy")); renderTimebar();
});
function renderTimebar(){
  const el = $("#timebar"), k = WXMAP.layer; el.hidden = !k; $(".mapbox").classList.toggle("has-time", !!k); if(!k) return;
  const d = LAYERS[k], n = WXMAP.g.time.length-1, a = d.ramp[0][0], z = d.ramp[d.ramp.length-1][0];
  el.innerHTML = `<button class="ib" id="tPlay" aria-label="Reproducir">${icon("play")}</button><div class="tb-m"><div class="tb-h"><b id="tLab"></b><span id="tVal"></span></div><input id="tR" type="range" min="0" max="${n}" step="1" value="${Math.round(WXMAP.t)}" aria-label="Hora del pronóstico"></div>
    <div class="lg"><i style="background:linear-gradient(90deg,${d.ramp.map(r => `rgb(${r.slice(1)}) ${((r[0]-a)/(z-a)*100).toFixed(0)}%`).join(",")})"></i><div>${d.ticks.map(t => `<span style="left:${(clamp((t-a)/(z-a),0,1)*100).toFixed(0)}%">${d.fmt(t).toString().replace(/\.0$/,"")}</span>`).join("")}</div><small>${d.unit()}</small></div>`;
  $("#tR").oninput = e => { stopPlay(); setTime(+e.target.value); timeLabel(); };
  $("#tPlay").onclick = () => { if(WXMAP.playing) stopPlay(); else WXMAP.playing = setInterval(() => { setTime(WXMAP.t+1 > n ? 0 : Math.floor(WXMAP.t)+1); timeLabel(); }, 650); timeLabel(); };
  timeLabel();
}
function timeLabel(){
  if(!WXMAP.layer) return; const d = LAYERS[WXMAP.layer], t = layerTime(); $("#tLab").textContent = relDay(t,nowPA())+" "+hhmm(t); $("#tR").value = WXMAP.t; $("#tR").setAttribute("aria-valuetext", $("#tLab").textContent);
  $("#tPlay").innerHTML = icon(WXMAP.playing ? "pause" : "play"); $("#tPlay").setAttribute("aria-label", WXMAP.playing ? "Pausar" : "Reproducir");
  const v = F ? sample(WXMAP.fr.val, F.lat, F.lon) : NaN; $("#tVal").textContent = Number.isNaN(v) ? d.label : `${titleOf(F)}: ${d.fmt(v)} ${d.unit()}`;
}
$("#tLay").onclick = () => {
  openDlg("Mapa", `<div class="bases">${[["oscuro","Marea","El mapa de siempre, en oscuro"],["nautico","Relieve marino","Bajos, cañones y profundidad"],["satelite","Satélite","Playas, rocas y accesos"]].map(([k,n,p]) => `<label><input type="radio" name="base" value="${k}" ${PREFS.base===k?"checked":""}><span><b>${n}</b><small>${p}</small></span></label>`).join("")}</div>
    ${[["zones","Zonas reguladas"],["marks","Balizas y boyas"],["catches","Mis capturas"]].map(([k,n]) => `<label class="ck sw-r"><span>${n}</span><input type="checkbox" data-ov="${k}" ${PREFS[k]?"checked":""}></label>`).join("")}`, "sm");
  dlg.onchange = e => { if(e.target.name === "base") setBase(e.target.value); const k = e.target.dataset.ov; if(k){ PREFS[k] = e.target.checked; savePrefs(); syncOverlays(); } };
};
$("#tMea").onclick = () => { if(!WXMAP.ok) return; const on = !WXMAP.measure; startMeasure(on); $("#tMea").setAttribute("aria-pressed", on); if(on && isMobile()) setSnap("low"); };
document.addEventListener("measure", renderMeasureBox);
function renderMeasureBox(){
  const el = $("#measure"); el.hidden = !WXMAP.measure; if(!WXMAP.measure) return; const m = measureStats();
  el.innerHTML = m.n < 2 ? `<span>${m.n ? "Marca el siguiente punto" : "Toca el punto de partida"}</span><button class="btn" data-mx>Salir</button>`
    : `<div><b>${m.nm.toFixed(1)} mn</b><small>${m.km.toFixed(1)} km</small></div><div><b>${Math.round(m.brg)}° ${windDir(m.brg)}</b><small>Último tramo</small></div><div><b>${fmtDur(m.eta)}</b><small>A ${PREFS.boat} nudos</small></div><button class="btn" data-mu aria-label="Deshacer último punto">${icon("undo")}</button><button class="btn" data-mx>Salir</button>`;
  if($("[data-mu]",el)) $("[data-mu]",el).onclick = () => { WXMAP.measure.pop(); renderMeasure(); };
  $("[data-mx]",el).onclick = () => $("#tMea").click();
}

const qEl = $("#q"), resEl = $("#geoResults"); let qT = null, qN = 0;
const norm = s => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"");
function showRes(list){
  resEl.innerHTML = list.map(r => `<button role="option" data-lat="${r.lat}" data-lon="${r.lon}" data-n="${esc(r.n)}">${icon(r.saved?"star":"pin")}<span>${esc(r.n)}<small>${esc(r.sub)}</small></span></button>`).join("");
  resEl.hidden = !list.length; qEl.setAttribute("aria-expanded", !!list.length);
}
qEl.addEventListener("input", () => {
  clearTimeout(qT); const v = qEl.value.trim(), my = ++qN; if(v.length < 2) return showRes([]);
  const m = /^\s*(-?\d{1,2}(?:\.\d+)?)\s*[, ]\s*(-?\d{1,3}(?:\.\d+)?)\s*$/.exec(v);
  if(m) return showRes([{n:v, lat:+m[1], lon:+m[2], sub:"Ir a estas coordenadas"}]);
  const local = allSpots().filter(s => norm(s.n).includes(norm(v))).slice(0,5).map(s => ({...s, sub:s.saved?"Tu spot":"Spot clásico"}));
  const nv = norm(v), towns = LUGARES.filter(l => norm(l[0]).includes(nv)).sort((a,b) => norm(b[0]).startsWith(nv)-norm(a[0]).startsWith(nv)).slice(0,8-local.length).map(([n,pr,lat,lon]) => ({n, lat, lon, sub:pr+", Panamá"}));
  local.push(...towns.filter(t => !local.some(s => norm(s.n) === norm(t.n) && haversine(s.lat,s.lon,t.lat,t.lon) < 8))); showRes(local);
  if(!local.length && v.length > 2 && !OPEN_METEO) resEl.innerHTML = emptyMsg("Nada con ese nombre en Panamá."), resEl.hidden = false;
  if(OPEN_METEO && !local.length && v.length > 2) qT = setTimeout(async () => { try{ const j = await geocode(v); if(my !== qN) return;
    const far = (j.results||[]).filter(r => r.country_code === "PA").map(r => ({n:r.name, lat:r.latitude, lon:r.longitude, sub:[r.admin1,"Panamá"].filter(Boolean).join(", ")}));
    const all = [...local, ...far].slice(0,8); all.length ? showRes(all) : (resEl.innerHTML = emptyMsg("Nada con ese nombre en Panamá."), resEl.hidden = false); }catch(e){} }, 350);
});
const pickRes = b => { showRes([]); qEl.value = ""; qEl.blur(); selectPoint(+b.dataset.lat, +b.dataset.lon, /^-?\d/.test(b.dataset.n) ? null : b.dataset.n, {open:true}); };
resEl.addEventListener("click", e => { const b = e.target.closest("[data-lat]"); if(b) pickRes(b); });
qEl.addEventListener("keydown", e => { if(e.key === "Enter"){ const b = $("[data-lat]",resEl); if(b) pickRes(b); } if(e.key === "Escape") showRes([]); if(e.key === "ArrowDown"){ const b = $("button",resEl); if(b){ e.preventDefault(); b.focus(); } } });
document.addEventListener("click", e => { if(!e.target.closest(".search")) showRes([]); });
const locate = () => new Promise((ok,no) => { if(!navigator.geolocation) return no(new Error("Tu navegador no permite geolocalización."));
  navigator.geolocation.getCurrentPosition(p => ok({lat:p.coords.latitude, lon:p.coords.longitude}), () => no(new Error("No pude obtener tu ubicación. Toca el mapa o busca el lugar.")), {enableHighAccuracy:true, timeout:10000}); });
$("#btnGeo").addEventListener("click", async () => { try{ const p = await locate(); selectPoint(p.lat,p.lon,"Mi ubicación",{open:true}); }catch(e){ toast(e.message); } });

/* ============================================================
   Arranque
   ============================================================ */
let rz = null;
addEventListener("resize", () => { clearTimeout(rz); rz = setTimeout(() => { setSnap(snap); if(WXMAP.ok) WXMAP.map.invalidateSize(); if(F && TAB === "pronostico" && VIEW === "map") drawDay(); }, 180); });
function openDocs(){ if(dlg.open) dlg.close(); go("more"); $("#v-more").scrollTop = 0; }
document.addEventListener("click", e => { if(e.target.closest("[data-mydocs]")) openDocs(); });
function fromHash(){
  if(location.hash === "#docs"){ frameCountry(); renderHome(); openDocs(); return true; }
  const h = new URLSearchParams(location.hash.slice(1)), p = (h.get("p")||"").split(",").map(Number);
  if(p.length === 2 && p.every(Number.isFinite) && Math.abs(p[0]) <= 90 && Math.abs(p[1]) <= 180){ selectPoint(p[0],p[1],(h.get("n")||"").slice(0,60)||null); return true; }
}
addEventListener("hashchange", fromHash);
// Al volver a la app después de un rato, refrescar
document.addEventListener("visibilitychange", () => { if(!document.hidden && F && Date.now()-F.at > FRESH && !dlg.open) selectPoint(F.lat,F.lon,F.name,{keepTab:true}); });

(async () => {
  await loadSaved(); go("map"); setSnap("mid"); initMap(selectPoint); drawSpots(selectPoint); loadCatches(); pruneCache(); vaultScan().then(() => { if(VIEW === "more") renderDocs(); });
  if(!fromHash()){ frameCountry(); renderHome(); }
  if("serviceWorker" in navigator && location.protocol.startsWith("http")) navigator.serviceWorker.register("sw.js").catch(() => {});
})();
