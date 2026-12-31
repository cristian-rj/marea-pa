"use strict";
/* ============================================================
   MAREA PA · identificar un pez por la foto
   Todo ocurre en el dispositivo (js/fishid.worker.js). El modelo pesa 89 MB y sólo se
   descarga si el usuario lo pide; queda guardado para usarlo sin conexión.
   ============================================================ */
const FISHID = {w:null, n:0, wait:new Map(), MB:104, ok:typeof Worker !== "undefined" && typeof OffscreenCanvas !== "undefined" && location.protocol.startsWith("http")};
function fishIdentify(blob, coast, say){
  if(!FISHID.w){
    FISHID.w = new Worker("js/fishid.worker.js");
    FISHID.w.onmessage = e => { const j = FISHID.wait.get(e.data.id); if(!j) return; const m = e.data;
      if(m.step === "listo"){ FISHID.wait.delete(m.id); LS.set("fishid", true); j.ok(m); } else if(m.step === "error"){ FISHID.wait.delete(m.id); j.no(new Error(m.msg)); } else j.say(m); };
    FISHID.w.onerror = () => { FISHID.wait.forEach(j => j.no(new Error("Este navegador no puede ejecutar el identificador."))); FISHID.wait.clear(); FISHID.w = null; };
  }
  return new Promise((ok, no) => { const id = ++FISHID.n; FISHID.wait.set(id, {ok, no, say}); FISHID.w.postMessage({id, blob, coast}); });
}
const fishSure = p => p >= .7 ? ["ok","Muy probable"] : p >= .45 ? ["mid","Probable"] : ["low","Posible"];
/* Pinta el identificador dentro de `box`. getPhoto: data URL · onPick(resultado): el usuario eligió una opción */
function fishBox(box, {getPhoto, coast, onPick, pickLabel}){
  if(!FISHID.ok){ box.hidden = true; return; }
  const start = () => {
    box.innerHTML = `<button type="button" class="btn" data-idgo>${icon("scan")} ¿Qué pez es?</button><p class="mini">${LS.get("fishid", false) ? "" : `La primera vez descarga ${FISHID.MB} MB: mejor con Wi-Fi. `}La foto se analiza en tu teléfono, no se envía.</p>`;
    $("[data-idgo]", box).onclick = run;
  };
  const run = async () => {
    const src = getPhoto(); if(!src) return;
    box.innerHTML = `<div class="idp" role="status"><b>Preparando…</b><progress max="1"></progress></div>`;
    const b = $("b", box), pr = $("progress", box);
    try{
      const r = await fishIdentify(await (await fetch(src)).blob(), coast(), m => {
        if(m.step === "descarga"){ b.textContent = `Descargando el modelo, ${Math.round(m.f*100)}%`; pr.value = m.f; }
        else{ b.textContent = m.step === "mira" ? "Mirando la foto…" : "Preparando el modelo…"; pr.removeAttribute("value"); } });
      if(!box.isConnected || getPhoto() !== src) return;
      const top = r.list[0], sure = top.p >= .7;
      box.innerHTML = !r.fish ? `<div class="idr"><b>No reconozco un pez aquí</b><p class="mini">Prueba con una foto de lado, con el pez entero y buena luz.</p><button type="button" class="btn" data-idgo>${icon("undo")} Analizar de nuevo</button></div>`
        : `<div class="idr"><b>${sure ? "Parece "+esc(top.es)+"." : top.p >= .45 ? "Podría ser uno de estos." : "No estoy seguro. Compara con estos."}</b>
          <div class="idl">${r.list.filter((x,i) => i === 0 || x.p >= .04).map((x,i) => { const [c,l] = fishSure(x.p); return `<button type="button" data-idk="${i}"><span class="idf">${x.key ? fishSVG(SPECIES[x.key].fig) : icon("fish")}</span><span><b>${esc(x.es)}</b><small><i>${esc(x.sci)}</i></small>${(r => r ? `<small class="law">${r.keep ? "Máximo 1 por bote y día" : "Liberación obligatoria"}</small>` : "")(REG_EXTRA.find(r => r.re.test(x.es)) || ruleFor({sp:x.key, spOther:x.es}))}</span><em class="${c}">${l}</em></button>`; }).join("")}</div>
          <p class="mini">${esc(pickLabel)} Se equivoca, sobre todo entre especies parecidas: no decidas con esto si un pez se puede comer o conservar.</p></div>`;
      const again = $("[data-idgo]", box); if(again) again.onclick = run;
      $$("[data-idk]", box).forEach(q => q.onclick = () => { $$("[data-idk]", box).forEach(z => z.setAttribute("aria-pressed", z === q)); onPick(r.list[+q.dataset.idk]); });
    }catch(e){ if(!box.isConnected) return; box.innerHTML = `<div class="idr"><b>No se pudo identificar</b><p class="mini">${esc(e.message)}</p><button type="button" class="btn" data-idgo>${icon("undo")} Reintentar</button></div>`; $("[data-idgo]", box).onclick = run; }
  };
  start();
}
/* Desde la guía: foto suelta → especie → ficha o captura */
function identifyDlg(){
  let photo = null, pick = null;
  openDlg("Identificar un pez", `<label class="photo big"><input type="file" id="idF" accept="image/*"><span id="idP">${icon("camera")} Elegir o tomar una foto</span></label>
    <label class="f">¿Dónde lo viste?<select id="idC"><option value="p">Pacífico</option><option value="c">Caribe</option><option value="">No lo sé</option></select></label><div id="idBox" class="idbox"></div><div class="fa" id="idA"></div>`);
  if(F && F.region.coast === "caribe") $("#idC").value = "c";
  const box = $("#idBox"), draw = () => { pick = null; $("#idA").innerHTML = ""; if(photo) fishBox(box, {getPhoto:() => photo, coast:() => $("#idC").value || null, pickLabel:"Toca el que coincida.", onPick:x => {
    pick = x; $("#idA").innerHTML = `${x.key ? `<button class="btn" id="idS">Ver su ficha</button>` : ""}<button class="btn solid" id="idN">${icon("plus")} Anotar captura</button>`;
    if(x.key) $("#idS").onclick = () => speciesDlg(x.key); const own = x.key && !REG_EXTRA.some(r => r.re.test(x.es)); $("#idN").onclick = () => catchForm(null, own ? x.key : null, {photo, other:own ? null : x.es}); }}); };
  $("#idC").onchange = draw;
  $("#idF").onchange = async e => { const f = e.target.files[0]; if(!f) return; try{ photo = await shrink(f); $("#idP").innerHTML = `<img src="${photo}" alt="Foto elegida">`; draw(); }catch(err){ toast("No pude leer esa imagen"); } };
}
