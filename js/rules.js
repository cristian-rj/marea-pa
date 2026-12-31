"use strict";
/* ============================================================
   MAREA PA · reglas de captura y reporte
   Fuente: Decretos Ejecutivos 9 y 10 de 2026 (Gaceta Oficial 30543-E).
   D9 art. 18: liberación obligatoria · art. 19: tiburones y rayas · art. 21: 25 por bote y día (15 en turística)
   D9 art. 32 y D10 art. 24: multas · D9 art. 21 y D10 art. 19: datos del registro
   ============================================================ */
const DECREE_PDF = "https://s3-legispan.asamblea.gob.pa/legispan/GACETAS/2020/2026/30543-E_2026.pdf";
/* keep: cuántos se pueden retener por bote y día. El pez espada figura con 1 en el D9 y como liberación obligatoria en el D10, que es el que manda para picudos. */
const REGULATED = [
  {n:"Marlín", sci:"Makaira, Istiompax y Kajikia spp.", re:/marl[ií]n/i, keep:0, bill:true},
  {n:"Pez vela", sci:"Istiophorus platypterus", re:/\bvela\b/i, keep:0, bill:true},
  {n:"Pez espada", sci:"Xiphias gladius", re:/\bespada\b/i, keep:0, bill:true},
  {n:"Pez lanceta", sci:"Tetrapturus spp.", re:/lanceta|pez lanza/i, keep:0, bill:true},
  {n:"Tiburón o raya", sci:"Elasmobranchii", re:/tibur[oó]n|cornuda|caz[oó]n|\braya\b|\bmanta\b|mantarraya/i, keep:0, shark:true},
  {n:"Cubera del Caribe", sci:"Lutjanus cyanopterus", re:/cubera del (caribe|atl[aá]ntico)|cyanopterus/i, keep:0},
  {n:"Pez gallo", sci:"Nematistius pectoralis", sp:"gallo", re:/pez gallo|roosterfish/i, keep:0},
  {n:"Sábalo real", sci:"Megalops atlanticus", sp:"tarpon", re:/s[aá]balo real|tarpon/i, keep:1}
];
const REG_EXTRA = REGULATED.filter(r => !r.sp);                                    // las que no tienen ficha propia en la guía
const qtyOf = c => Math.max(1, Math.round(+c.qty) || 1), dayOf = c => String(c.when||"").slice(0,10);
const dayLimit = trip => trip === "tur" ? 15 : 25;
function ruleFor(c){
  const caribe = Number.isFinite(c.lat) && Number.isFinite(c.lon) && coastOf(c.lat, c.lon) === "caribe";
  if((c.sp === "cubera" || (!c.sp && /cubera/i.test(c.spOther||""))) && caribe) return REGULATED.find(r => r.sci === "Lutjanus cyanopterus");
  return REGULATED.find(r => c.sp ? r.sp === c.sp : r.re.test(c.spOther||"")) || null;
}
const keptOn = (list, day, skip) => list.filter(c => !c.rel && dayOf(c) === day && c.id !== skip).reduce((a,c) => a+qtyOf(c), 0);

/* Avisos para una captura: [{lv, t}]. Informa, no impide anotar lo que de verdad pasó. */
function catchNotices(c, list, trip){
  const r = ruleFor(c), out = [], q = qtyOf(c), day = dayOf(c), add = (lv, t) => out.push({lv, t}), keep = !c.rel, name = r && r.n;
  if(r && r.keep === 0){
    if(c.dead) add("warn", `${name}: si murió, devuélvelo al mar de inmediato. No lo desembarques y repórtalo a ARAP.`);
    else if(keep) add("stop", `${name}: liberación obligatoria. Retenerlo se multa con ${r.bill ? "B/. 1,000 a 3,000" : "B/. 500"} y decomiso.`);
    else add("info", r.bill ? `${name}: liberación obligatoria. No lo saques del agua para la foto: la multa es de B/. 1,000 a 3,000.` : r.shark ? `${name}: suéltalo enseguida, sin sacarlo del todo del agua.` : `${name}: liberación obligatoria.`);
  }else if(r && r.keep === 1){
    const same = list.filter(x => !x.rel && dayOf(x) === day && x.id !== c.id && ruleFor(x) === r).reduce((a,x) => a+qtyOf(x), 0);
    if(c.dead) add("warn", `${name}: si murió y no lo vas a retener, devuélvelo al mar y repórtalo a ARAP.`);
    else if(keep && same+q > 1) add("stop", `${name}: sólo 1 por bote y día. Con este llevas ${same+q}. Retener más se sanciona con multa y decomiso.`);
    else if(keep) add("warn", `${name}: puedes retener 1 por bote y día, sin venderlo ni cederlo.`);
    else add("info", `${name}: se pesca y se libera. Sólo se puede retener 1 por bote y día.`);
  }
  if(c.sp === "dorado" && keep && /-0[78]-/.test(c.when||"")) add("warn", "Dorado: en 2026 hubo veda del 1 de julio al 31 de agosto, con la posesión y el transporte prohibidos. Confirma con ARAP antes de retenerlo.");
  if(keep && !(r && r.keep === 0)){
    const max = dayLimit(trip), n = keptOn(list, day, c.id)+q;
    if(n > max) add("stop", `Pasas el límite: ${n} de ${max} retenidos ese día. La multa es de B/. ${trip === "tur" ? 500 : 100} y decomiso.`);
    else if(n === max) add("warn", `Llegas al límite de ${max} por bote y día. Desde aquí, sólo captura y liberación.`);
    else if(n >= max-5) add("info", `Llevas ${n} de ${max} retenidos ese día. Suma lo que retengan los demás a bordo.`);
  }
  return out;
}
const noticeHTML = l => l.map(x => `<p class="nt ${x.lv}">${icon({stop:"stop", warn:"warn", info:"info"}[x.lv])}<span>${esc(x.t)}</span></p>`).join("");
const fateOf = c => c.dead ? "Devuelto muerto" : c.rel ? "Liberado vivo" : "Retenido";

/* ---------- Reporte ---------- */
/* Zona general: el pueblo más cercano y coordenadas a 0.1° (unos 11 km), para no revelar el spot */
function areaOf(lat, lon){
  if(!Number.isFinite(lat) || !Number.isFinite(lon)) return "";
  let b = null, m = Infinity; for(const p of LUGARES){ const d = haversine(lat, lon, p[2], p[3]); if(d < m){ m = d; b = p; } }
  return `${b && m < 80 ? `Zona de ${b[0]}, ${b[1]} ` : ""}(${Math.abs(lat).toFixed(1)}° ${lat < 0 ? "S" : "N"}, ${Math.abs(lon).toFixed(1)}° ${lon < 0 ? "O" : "E"})`;
}
const sciOf = c => { const r = ruleFor(c); return r ? r.sci : c.sp && SPECIES[c.sp] ? SPECIES[c.sp].sci : ""; };
function reportRows(list){
  return [...list].sort((a,b) => a.when < b.when ? -1 : 1).map(c => ({id:c.id, day:dayOf(c), time:c.when.slice(11,16), n:c.sp && SPECIES[c.sp] ? SPECIES[c.sp].n : (c.spOther || "Sin especie"), sci:sciOf(c), q:qtyOf(c), len:c.len||null, kg:c.kg||null, area:areaOf(c.lat, c.lon), fate:fateOf(c), gear:c.lure && LURES[c.lure] ? LURES[c.lure].n : "", notes:c.notes||"",
    miss:[!c.len && "talla", !Number.isFinite(c.lat) && "zona", !c.sp && !c.spOther && "especie"].filter(Boolean)}));
}
const REP_SPAN = {mes:["Este mes", n => dayKey(new Date(n.getFullYear(), n.getMonth(), 1))], ano:["Este año", n => n.getFullYear()+"-01-01"], a12:["12 meses", n => dayKey(new Date(n.getFullYear()-1, n.getMonth(), n.getDate()))], todo:["Todo", () => "0000"]};
function reportDlg(span = "a12"){
  const from = REP_SPAN[span][1](nowPA()), R = reportRows(CATCHES.filter(c => dayOf(c) >= from)), miss = R.filter(r => r.miss.length), sum = k => R.filter(r => r.fate === k).reduce((a,r) => a+r.q, 0);
  const old = $("#fRep"), v = old ? {n:old.n.value, c:old.c.value, b:old.b.value} : {n:"", c:((VAULT.docs.find(d => d.kind === "carne")||{}).num)||"", b:""};
  openDlg("Reporte de capturas", `<p>Reúne los datos que pide el Decreto 9 de 2026 para registrar lo que retienes y para renovar el carné.</p>
    <div class="seg" role="group" aria-label="Período">${Object.entries(REP_SPAN).map(([k,x]) => `<button data-rs="${k}" aria-pressed="${k === span}">${x[0]}</button>`).join("")}</div>
    ${R.length ? `<p class="rep-s"><b>${R.reduce((a,r) => a+r.q, 0)}</b> en total. Retenido: ${sum("Retenido")}. Liberado vivo: ${sum("Liberado vivo")}. Devuelto muerto: ${sum("Devuelto muerto")}.</p>
      ${miss.length ? `<div class="miss"><b>${miss.length === 1 ? "A 1 captura le faltan datos" : `A ${miss.length} capturas les faltan datos`}</b>${miss.slice(0,6).map(r => `<button class="lnk" data-rfix="${esc(r.id)}">${esc(r.n)}, ${esc(r.day)}: falta ${esc(r.miss.join(" y "))}</button>`).join("")}${miss.length > 6 ? `<small>y ${miss.length-6} más</small>` : ""}</div>` : `<p class="nt ok">${icon("ok")}<span>Todas tienen especie, talla, zona y hora.</span></p>`}
      <form id="fRep"><div class="g2"><label class="f">Nombre<input name="n" maxlength="80" autocomplete="name" value="${esc(v.n)}"></label><label class="f">N.° de carné<input name="c" maxlength="40" autocomplete="off" value="${esc(v.c)}"></label></div><label class="f">Bote o licencia (opcional)<input name="b" maxlength="60" autocomplete="off" value="${esc(v.b)}"></label>
      <div class="fa"><button class="btn solid">${icon("download")} PDF o imprimir</button><button type="button" class="btn" id="repX">Excel (CSV)</button></div></form>` : emptyMsg("No hay capturas en este período.")}
    <p class="fine">Tu nombre y carné no se guardan. La zona sale aproximada, a unos 11 km, para no revelar tu spot. No encontramos publicado el canal digital donde ARAP recibe estos reportes: pregunta en el 511-6000 cómo entregarlo. Guardarlo aquí no cuenta como haberlo reportado.</p>`);
  $$("[data-rs]", dlg).forEach(b => b.onclick = () => reportDlg(b.dataset.rs));
  $$("[data-rfix]", dlg).forEach(b => b.onclick = () => catchForm(CATCHES.find(c => c.id === b.dataset.rfix)));
  const f = $("#fRep"); if(!f) return;
  f.onsubmit = ev => { ev.preventDefault(); printReport(R, {n:f.n.value.trim(), c:f.c.value.trim(), b:f.b.value.trim(), span:REP_SPAN[span][0]}); };
  $("#repX").onclick = () => download("reporte-capturas.csv", "text/csv;charset=utf-8", toCSV([["Fecha","Hora","Especie","Nombre científico","Cantidad","Talla cm","Peso kg","Zona","Destino","Arte","Observaciones"], ...R.map(r => [r.day,r.time,r.n,r.sci,r.q,r.len,r.kg,r.area,r.fate,r.gear,r.notes])]));
}
function printReport(R, h){
  const old = $("#rep"); if(old) old.remove();
  const e = document.createElement("section"); e.id = "rep";
  e.innerHTML = `<h1>Reporte de capturas de pesca deportiva</h1><p>${[h.n && `Pescador: ${esc(h.n)}`, h.c && `Carné: ${esc(h.c)}`, h.b && `Bote: ${esc(h.b)}`, `Período: ${esc(h.span.toLowerCase())}`, `Emitido: ${dayKey(nowPA())}`].filter(Boolean).join(" · ")}</p>
    <table><thead><tr>${["Fecha","Hora","Especie","Cant.","Talla","Peso","Zona","Destino","Arte","Observaciones"].map(x => `<th>${x}</th>`).join("")}</tr></thead><tbody>${R.map(r => `<tr><td>${r.day}</td><td>${r.time}</td><td>${esc(r.n)}<br><i>${esc(r.sci)}</i></td><td>${r.q}</td><td>${r.len ? r.len+" cm" : "—"}</td><td>${r.kg ? r.kg+" kg" : "—"}</td><td>${esc(r.area||"—")}</td><td>${r.fate}</td><td>${esc(r.gear)}</td><td>${esc(r.notes)}</td></tr>`).join("")}</tbody></table>
    <p>Datos anotados por el pescador en Marea PA. No es un documento oficial de ARAP.</p>`;
  document.body.append(e); const t = document.title; document.title = "reporte-capturas-"+dayKey(nowPA());
  addEventListener("afterprint", () => { document.title = t; e.remove(); }, {once:true}); print();
}
