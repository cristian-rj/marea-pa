"use strict";
/* ============================================================
   MAREA PA · mis documentos
   Carné de pesca e identidad, cifrados en el teléfono. Nada sale del dispositivo.
   Una llave aleatoria (AES-GCM) cifra cada documento; esa llave se guarda envuelta
   con otra derivada del PIN (PBKDF2). Sin el PIN no se pueden leer ni recuperar.
   ============================================================ */
const DOC_KINDS = {
  carne:{n:"Carné de pesca deportiva", s:"Carné", id:false}, cedula:{n:"Cédula", id:true}, residente:{n:"Carné de residente", s:"Residencia", id:true}, pasaporte:{n:"Pasaporte", id:true},
  buque:{n:"Licencia de pesca del bote", s:"Licencia", id:false}, patente:{n:"Patente de navegación", s:"Patente", id:false}, otro:{n:"Otro documento", id:false}
};
const PIN_ITER = 600000, PIN_RE = /^\d{6,12}$/;

/* ---------- Cifrado ---------- */
const b64 = u => { let s = ""; for(let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i+32768)); return btoa(s); };
async function pinKey(pin, salt, iter){
  const m = await crypto.subtle.importKey("raw", new TextEncoder().encode(pin), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({name:"PBKDF2", hash:"SHA-256", salt, iterations:iter}, m, {name:"AES-GCM", length:256}, false, ["encrypt","decrypt"]);
}
async function seal(key, bytes, tag){ const iv = crypto.getRandomValues(new Uint8Array(12)); return {iv, ct:new Uint8Array(await crypto.subtle.encrypt({name:"AES-GCM", iv, additionalData:new TextEncoder().encode(tag)}, key, bytes))}; }
const unseal = (key, box, tag) => crypto.subtle.decrypt({name:"AES-GCM", iv:box.iv, additionalData:new TextEncoder().encode(tag)}, key, box.ct);
async function wrapNew(pin, raw){ const salt = crypto.getRandomValues(new Uint8Array(16)); return {id:"meta", v:1, salt, iter:PIN_ITER, box:await seal(await pinKey(pin, salt, PIN_ITER), raw, "llave"), bad:0, until:0}; }
const rawToKey = raw => crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt","decrypt"]);
/* Espera tras varios PIN errados: 5 intentos libres y luego 30 s, 1 min, 2 min… hasta 1 hora */
const pinWait = bad => bad < 5 ? 0 : Math.min(3600, 30*2**(bad-5))*1000;

/* ---------- Almacén propio: no se mezcla con la copia de seguridad ---------- */
const VDB = (() => {
  let p = null;
  const open = () => p || (p = new Promise((ok, no) => { const r = indexedDB.open("marea-pa-docs", 1); r.onupgradeneeded = () => r.result.createObjectStore("kv", {keyPath:"id"}); r.onsuccess = () => ok(r.result); r.onerror = () => { p = null; no(r.error); }; }));
  const run = async (mode, fn) => { const db = await open(); return new Promise((ok, no) => { const tx = db.transaction("kv", mode), rq = fn(tx.objectStore("kv")); tx.oncomplete = () => ok(rq && rq.result); tx.onerror = tx.onabort = () => no(tx.error); }); };
  return {all:() => run("readonly", o => o.getAll()), get:id => run("readonly", o => o.get(id)), put:v => run("readwrite", o => o.put(v)), del:id => run("readwrite", o => o.delete(id)), clear:() => run("readwrite", o => o.clear())};
})();

/* ---------- Cartera ---------- */
const VAULT = {key:null, docs:[], list:[], has:false, ok:true, t:0, busy:false};   // list = lo visible sin PIN: tipo y vencimiento
async function vaultScan(){
  try{ const a = await VDB.all(); VAULT.has = a.some(r => r.id === "meta"); VAULT.list = a.filter(r => r.id !== "meta").map(r => ({id:r.id, kind:r.kind, exp:r.exp})); VAULT.ok = !!(globalThis.crypto && crypto.subtle); }
  catch(e){ VAULT.ok = false; }
  vaultBadge();
}
async function vaultCreate(pin){
  const raw = crypto.getRandomValues(new Uint8Array(32)); await VDB.put(await wrapNew(pin, raw)); VAULT.key = await rawToKey(raw); raw.fill(0); VAULT.docs = []; VAULT.has = true; vaultTouch();
  if(navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
}
/* Devuelve null si abrió, o el mensaje de error */
async function vaultOpen(pin){
  const m = await VDB.get("meta"); if(!m) return "No hay documentos guardados";
  const left = m.until-Date.now(); if(left > 0) return `Demasiados intentos. Espera ${left > 60000 ? Math.ceil(left/60000)+" min" : Math.ceil(left/1000)+" s"}.`;
  let raw; try{ raw = new Uint8Array(await unseal(await pinKey(pin, m.salt, m.iter), m.box, "llave")); }
  catch(e){ m.bad++; m.until = Date.now()+pinWait(m.bad); await VDB.put(m); return m.until > Date.now() ? "PIN incorrecto. Espera un momento antes de volver a probar." : "PIN incorrecto"; }
  if(m.bad){ m.bad = 0; m.until = 0; await VDB.put(m); }
  VAULT.key = await rawToKey(raw); raw.fill(0); await vaultLoad(); vaultTouch(); return null;
}
async function vaultLoad(){
  const out = []; for(const r of await VDB.all()){ if(r.id === "meta") continue; try{ out.push({...JSON.parse(new TextDecoder().decode(await unseal(VAULT.key, r.box, r.id))), id:r.id, kind:r.kind, exp:r.exp}); }catch(e){ out.push({id:r.id, kind:r.kind, exp:r.exp, broken:true}); } }
  const o = Object.keys(DOC_KINDS); VAULT.docs = out.sort((a,b) => o.indexOf(a.kind)-o.indexOf(b.kind)); VAULT.list = VAULT.docs.map(d => ({id:d.id, kind:d.kind, exp:d.exp})); vaultBadge();
}
async function vaultPut(d){ const {id, kind, exp, ...rest} = d; await VDB.put({id, kind, exp, box:await seal(VAULT.key, new TextEncoder().encode(JSON.stringify(rest)), id)}); await vaultLoad(); }
async function vaultRepin(old, pin){ const err = await vaultOpen(old); if(err) return err; const m = await VDB.get("meta"), raw = new Uint8Array(await unseal(await pinKey(old, m.salt, m.iter), m.box, "llave")); await VDB.put(await wrapNew(pin, raw)); raw.fill(0); return null; }
function vaultLock(){ VAULT.key = null; VAULT.docs = []; const f = $("#fDoc"); if(f && dlg.open) dlg.close(); if(VIEW === "more") renderDocs(); }
/* Se bloquea sola tras 5 minutos sin uso, también si la app estuvo en segundo plano */
const LOCK_MS = 5*60000;
function vaultTouch(){ VAULT.t = Date.now(); }
function vaultIdle(){ if(VAULT.key && !VAULT.busy && Date.now()-VAULT.t > LOCK_MS) vaultLock(); }
["pointerdown","keydown"].forEach(e => addEventListener(e, () => { if(VAULT.key){ vaultIdle(); if(VAULT.key) vaultTouch(); } }, true));
setInterval(vaultIdle, 15000); document.addEventListener("visibilitychange", vaultIdle);

/* ---------- Vencimientos ---------- */
const today0 = () => { const n = nowPA(); return new Date(n.getFullYear(), n.getMonth(), n.getDate()); };
const isoDate = s => { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(s||""); return m ? new Date(+m[1], m[2]-1, +m[3]) : null; };
function expiry(exp, now = today0()){
  const d = isoDate(exp); if(!d) return null; const n = Math.round((d-now)/864e5);
  return {n, lv:n < 0 ? "stop" : n <= 30 ? "warn" : "ok", txt:n < 0 ? "Vencido" : n === 0 ? "Vence hoy" : n <= 60 ? `Vence en ${n} ${n === 1 ? "día" : "días"}` : `Vence el ${d.toLocaleDateString("es-PA", {day:"numeric", month:"short", year:"numeric"})}`};
}
function vaultBadge(){ const b = $('#nav [data-view="more"]'); if(b) b.classList.toggle("dot", VAULT.list.some(d => { const e = expiry(d.exp); return e && e.lv !== "ok"; })); }

/* ---------- Pantalla ---------- */
function renderDocs(){
  const el = $("#docs"); if(!el) return;
  const head = `<div class="doc-t"><h2>${icon("id")} Mis documentos</h2>${VAULT.key ? `<button class="btn" data-dlock>${icon("lock")} Bloquear</button>` : ""}</div>`;
  const rules = `<button class="lnk" data-drules>${icon("info")} Qué carné necesitas y cuánto cuesta</button>`;
  if(!VAULT.ok){ el.innerHTML = head+`<p>Tu navegador no permite guardar documentos cifrados. Prueba fuera del modo privado.</p>${rules}`; return; }
  if(!VAULT.has){
    el.innerHTML = head+`<p>Ten a mano el carné de pesca y tu identificación, también sin señal. Se guardan cifrados sólo en este teléfono, con un PIN que tú eliges.</p>
      <div class="fa"><button class="btn solid" data-dnew>${icon("plus")} Crear PIN y añadir</button></div>${rules}`; return; }
  if(!VAULT.key){
    const al = VAULT.list.map(d => [d, expiry(d.exp)]).filter(x => x[1] && x[1].lv !== "ok");
    el.innerHTML = head+al.map(([d,e]) => `<p class="doc-al ${e.lv}">${icon("warn")} ${esc((DOC_KINDS[d.kind]||DOC_KINDS.otro).n)}: ${esc(e.txt.toLowerCase())}</p>`).join("")+
      `<form id="fPin" class="pin"><label class="f">PIN<input name="pin" type="password" inputmode="numeric" autocomplete="off" maxlength="12" required></label><button class="btn solid">${icon("lock")} Abrir</button><p class="pin-e" role="alert"></p></form><button class="lnk" data-dforgot>Olvidé mi PIN</button>${rules}`;
    const f = $("#fPin"); f.onsubmit = async ev => { ev.preventDefault(); const b = $("button",f); if(b.disabled) return; b.disabled = true; $(".pin-e",f).textContent = "";
      let err; try{ err = await vaultOpen(f.pin.value.trim()); }catch(e){ err = "No pude abrir los documentos"; } if(!err){ renderDocs(); return; } b.disabled = false; $(".pin-e",f).textContent = err; f.pin.value = ""; f.pin.focus(); };
    return; }
  const D = VAULT.docs, c = D.find(d => d.kind === "carne" && !d.broken), i = D.find(d => (DOC_KINDS[d.kind]||{}).id && !d.broken);
  el.innerHTML = head+(D.length ? `${c && i ? `<button class="btn solid wide" data-dshow="${esc(c.id)},${esc(i.id)}">${icon("shield")} Mostrar carné e identificación</button>` : ""}
    <div class="doc-l">${D.map(d => { const k = DOC_KINDS[d.kind]||DOC_KINDS.otro, e = expiry(d.exp); return `<article class="doc">${d.broken ? `<span class="doc-i">${icon("warn")}</span>` : `<img src="${esc(d.front)}" alt="">`}<div><b>${esc(d.name||k.n)}</b>${d.num ? `<small>${esc(d.num)}</small>` : ""}${d.broken ? `<small class="stop">No se puede leer. Bórralo y vuelve a guardarlo.</small>` : e ? `<small class="${e.lv}">${esc(e.txt)}</small>` : ""}</div>
      <span class="doc-a">${d.broken ? "" : `<button class="btn" data-dshow="${esc(d.id)}">Mostrar</button>`}<button class="ib" data-dedit="${esc(d.id)}" aria-label="Editar ${esc(d.name||k.n)}">${icon("edit")}</button></span></article>`; }).join("")}</div>`
    : `<p>Aún no hay documentos. Empieza por tu carné de pesca.</p>`)+
    `<div class="fa"><button class="btn ${D.length ? "" : "solid"}" data-dadd>${icon("plus")} Añadir documento</button><button class="btn" data-dpin>Cambiar PIN</button></div>
    <p class="fine">No entran en la copia de seguridad ni se envían a ningún sitio. Si pierdes el teléfono, borras los datos del navegador u olvidas el PIN, no se recuperan. Lleva siempre los originales.</p>${rules}`;
}
document.addEventListener("click", e => {
  const t = e.target.closest("[data-dlock],[data-dnew],[data-dadd],[data-dedit],[data-dshow],[data-dpin],[data-dforgot],[data-drules]"); if(!t) return; const d = t.dataset;
  if("dlock" in d) vaultLock(); else if("dnew" in d) pinDlg(false); else if("dadd" in d) docForm(); else if(d.dedit) docForm(VAULT.docs.find(x => x.id === d.dedit));
  else if(d.dshow) docShow(d.dshow.split(",")); else if("dpin" in d) pinDlg(true); else if("dforgot" in d) forgotDlg(); else rulesDlg();
});
function pinDlg(change){
  const inp = (n,l,h="") => `<label class="f">${l}<input name="${n}" type="password" inputmode="numeric" autocomplete="off" minlength="6" maxlength="12" required>${h}</label>`;
  openDlg(change ? "Cambiar PIN" : "Crea tu PIN", `<form id="fNp">${change ? inp("old","PIN actual") : `<p class="lead">De 6 a 12 números. Evita fechas y secuencias. No se guarda en ningún servidor: si lo olvidas, nadie puede recuperarlo.</p>`}
    ${inp("a","PIN nuevo")}${inp("b","Repite el PIN")}<p class="pin-e" role="alert"></p><div class="fa"><button class="btn solid">${change ? "Cambiar PIN" : "Crear PIN"}</button></div></form>`, "sm");
  const f = $("#fNp"); f.onsubmit = async ev => {
    ev.preventDefault(); const a = f.a.value.trim(), say = m => $(".pin-e",f).textContent = m; say("");
    if(!PIN_RE.test(a)) return say("Usa de 6 a 12 números"); if(/^(\d)\1+$/.test(a) || "01234567890123".includes(a) || "98765432109876".includes(a)) return say("Ese PIN es muy fácil de adivinar"); if(a !== f.b.value.trim()) return say("Los PIN no coinciden");
    const b = $("button.solid",f); b.disabled = true;
    try{ const err = change ? await vaultRepin(f.old.value.trim(), a) : await vaultCreate(a); if(err){ b.disabled = false; return say(err); } }catch(e){ b.disabled = false; return say("El navegador no permitió guardar. Prueba fuera del modo privado."); }
    renderDocs(); if(change){ dlg.close(); toast("PIN cambiado"); } else docForm();
  };
}
function forgotDlg(){
  openDlg("Olvidé mi PIN", `<p>Los documentos están cifrados con tu PIN y no hay forma de recuperarlos sin él. Puedes borrarlos de este teléfono y empezar de nuevo.</p><p>Tus spots y capturas no se tocan.</p><div class="fa"><button class="btn" data-close>Volver</button><button class="btn danger" id="dWipe">${icon("trash")} Borrar mis documentos</button></div>`, "sm");
  $("#dWipe").onclick = async () => { await VDB.clear(); VAULT.key = null; VAULT.docs = []; await vaultScan(); dlg.close(); renderDocs(); toast("Documentos borrados"); };
}
async function docImg(file){                                      // más resolución que una foto de captura: el QR y los números deben leerse
  const b = await createImageBitmap(file), k = Math.min(1, 2000/Math.max(b.width,b.height)), c = document.createElement("canvas"); c.width = Math.round(b.width*k); c.height = Math.round(b.height*k);
  const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0,0,c.width,c.height); x.drawImage(b,0,0,c.width,c.height); return c.toDataURL("image/jpeg",.9);
}
function docForm(d){
  const e = d || {}, img = {front:e.front||null, back:e.back||null}, kind = e.kind || (VAULT.docs.some(x => x.kind === "carne") ? "cedula" : "carne");
  const ph = (k, l) => `<label class="photo"><input type="file" name="${k}" accept="image/*"><span id="dp-${k}">${img[k] ? `<img src="${esc(img[k])}" alt="${l}">` : `${icon("camera")} ${l}`}</span></label>`;
  openDlg(d ? "Editar documento" : "Añadir documento", `<form id="fDoc"><label class="f">Documento<select name="kind">${Object.entries(DOC_KINDS).map(([k,v]) => `<option value="${k}" ${k === kind ? "selected" : ""}>${v.n}</option>`).join("")}</select></label>
    <label class="f" id="dName" ${kind === "otro" ? "" : "hidden"}>Nombre<input name="name" maxlength="50" value="${esc(e.name||"")}"></label>
    ${ph("front","Foto del frente o captura con el QR")}${ph("back","Foto del reverso (opcional)")}
    <div class="g2"><label class="f">Número (opcional)<input name="num" maxlength="40" autocomplete="off" value="${esc(e.num||"")}"></label><label class="f">Vence (opcional)<input name="exp" type="date" value="${esc(e.exp||"")}"></label></div>
    <p class="pin-e" role="alert"></p><div class="fa"><button class="btn solid">Guardar</button>${d ? `<button type="button" class="btn danger" id="dDel">${icon("trash")} Borrar</button>` : ""}</div>
    <p class="fine">La app avisa 30 días antes del vencimiento. Para eso, el tipo de documento y la fecha se guardan sin cifrar; las fotos y el número, siempre cifrados.</p></form>`);
  const f = $("#fDoc"); f.kind.onchange = () => $("#dName").hidden = f.kind.value !== "otro";
  for(const k of ["front","back"]){
    f[k].onclick = () => { VAULT.busy = true; clearTimeout(docForm.t); docForm.t = setTimeout(() => { VAULT.busy = false; }, 10*60000); };   // la cámara deja la app en segundo plano
    f[k].onchange = async () => { VAULT.busy = false; vaultTouch(); const x = f[k].files[0]; if(!x) return; try{ img[k] = await docImg(x); $(".pin-e",f).textContent = ""; $("#dp-"+k).innerHTML = `<img src="${img[k]}" alt="Foto elegida">`; }catch(err){ toast("No pude leer esa imagen. Si es un PDF, haz una captura de pantalla."); } };
  }
  dlg.addEventListener("close", () => { VAULT.busy = false; vaultTouch(); dlg.replaceChildren(); }, {once:true});      // no deja las fotos en la página
  f.onsubmit = async ev => {
    ev.preventDefault(); const say = m => $(".pin-e",f).textContent = m; if(!img.front) return say("Falta la foto del frente"); if(!VAULT.key) return say("Se bloqueó la cartera. Vuelve a abrirla con tu PIN.");
    const b = $("button.solid",f); b.disabled = true;
    try{ await vaultPut({id:e.id || "d"+Array.from(crypto.getRandomValues(new Uint8Array(8)), x => x.toString(16).padStart(2,"0")).join(""), kind:f.kind.value, exp:isoDate(f.exp.value) ? f.exp.value : null, name:f.kind.value === "otro" ? f.name.value.trim() : "", num:f.num.value.trim(), front:img.front, back:img.back}); }
    catch(err){ b.disabled = false; return say("No hay espacio o el navegador no permitió guardar"); }
    dlg.close(); renderDocs(); toast("Documento guardado");
  };
  if(d) $("#dDel").onclick = async ev => { const b = ev.currentTarget; if(!b.dataset.sure){ b.dataset.sure = 1; b.innerHTML = `${icon("trash")} Toca otra vez para borrar`; return; } await VDB.del(d.id); await vaultLoad(); dlg.close(); renderDocs(); toast("Documento borrado"); };
}

/* ---------- Mostrar a la autoridad: sólo lo elegido; al cerrar, la cartera queda bloqueada ---------- */
function docShow(ids){
  const L = ids.map(id => VAULT.docs.find(d => d.id === id)).filter(d => d && !d.broken); if(!L.length) return;
  const pages = L.flatMap(d => { const n = d.name || (DOC_KINDS[d.kind]||DOC_KINDS.otro).n; return [{d, n, s:d.front, l:d.back ? n+", frente" : n}, ...(d.back ? [{d, n, s:d.back, l:n+", reverso"}] : [])]; });
  let i = 0, rot = 0, wake = null; const S = document.createElement("dialog"); S.className = "show"; S.setAttribute("aria-label","Documento a pantalla completa"); document.body.append(S);
  const draw = () => { const p = pages[i], e = expiry(p.d.exp);
    S.innerHTML = `<header><div><b>${esc(p.n)}</b><small>${[p.d.num && esc(p.d.num), e && esc(e.txt)].filter(Boolean).join(" · ")}</small></div><button class="ib" data-sx aria-label="Cerrar y bloquear">${icon("x")}</button></header>
      <div class="show-i ${rot%2 ? "r" : ""}"><img src="${esc(p.s)}" alt="${esc(p.l)}" style="transform:translate(-50%,-50%) rotate(${rot*90}deg)"></div>
      <footer>${pages.length > 1 ? pages.map((q,j) => `<button class="btn" data-pg="${j}" aria-pressed="${j === i}">${esc((q.d.name || (DOC_KINDS[q.d.kind]||DOC_KINDS.otro).s || q.n)+(q.d.back ? (q.s === q.d.front ? ", frente" : ", reverso") : ""))}</button>`).join("") : ""}<button class="btn" data-sr>${icon("rotate")} Girar</button></footer>`; };
  const lock = async () => { try{ if(navigator.wakeLock && !document.hidden) wake = await navigator.wakeLock.request("screen"); }catch(e){} };
  S.addEventListener("click", e => { const t = e.target.closest("[data-sx],[data-pg],[data-sr]"); if(!t) return; if("sx" in t.dataset) return S.close(); if("sr" in t.dataset) rot++; else { i = +t.dataset.pg; rot = 0; } draw(); });
  document.addEventListener("visibilitychange", lock);
  S.addEventListener("close", () => { document.removeEventListener("visibilitychange", lock); if(wake) wake.release().catch(() => {}); S.remove(); vaultLock(); });
  draw(); S.showModal(); lock();
}

/* ---------- Qué carné toca: Decreto Ejecutivo 9 de 2026, artículos 5 a 16 y 32, y Anexo IV ---------- */
function rulesDlg(){
  const tb = (h, r) => `<table class="fees"><caption>${h}</caption><tbody>${r.map(x => `<tr><th scope="row">${x[0]}</th><td>B/. ${x[1]}</td></tr>`).join("")}</tbody></table>`;
  openDlg("Carné de pesca deportiva", `<p>Desde el <b>10 de diciembre de 2026</b>, toda persona mayor de 12 años necesita carné para pescar por deporte, también desde la orilla. Puede ser físico o digital, con código QR.</p>
    ${tb("Nacionales y residentes",[["Menores de 18, por 2 años","0"],["Adultos, por 2 años","30"],["Adultos, por 5 años","65"]])}${tb("Extranjeros no residentes",[["7 días","20"],["30 días","60"],["180 días","150"]])}
    <h3 class="mt">No lo necesitas si</h3><ul class="dots-l"><li>Vas de pasajero en un servicio turístico autorizado: te cubre el carné del capitán.</li><li>Acompañas y participas sólo de forma ocasional.</li></ul>
    <h3 class="mt">Si vas en bote propio</h3><ul class="dots-l"><li>El bote necesita su propia licencia de pesca deportiva y un sistema de localización (AIS o VMS). Los kayaks, no.</li></ul>
    <h3 class="mt">Multas</h3><ul class="dots-l"><li>Sin carné o vencido: B/. 50 desde la orilla y B/. 100 en bote.</li><li>Bote sin licencia: B/. 125.</li></ul>
    <h3 class="mt">Cuánto puedes retener</h3><ul class="dots-l"><li>25 peces por bote y día, o 15 en salida turística.</li><li>Picudos, pez gallo, cubera del Caribe, tiburones y rayas: ninguno, se liberan.</li><li>Sábalo real: 1 por bote y día.</li></ul>
    <h3 class="mt">Para tramitarlo</h3><p>Formulario de ARAP, cédula, carné de residente o pasaporte vigente, y el pago. Se hace en la Ventanilla Única o en las sedes regionales de <a href="https://arap.gob.pa/" target="_blank" rel="noopener">ARAP</a>, teléfono 511-6000. También prevé trámite digital.</p>
    <h3 class="mt">¿Sirve la foto del teléfono?</h3><p>El carné digital que emite ARAP es válido por decreto. Una <b>foto</b> de tu cédula, pasaporte o carné físico ayuda a mostrar tus datos, pero no encontramos una norma que obligue a la policía a aceptarla. Lleva el original.</p>
    <p class="fine">Resumen de los <a href="${DECREE_PDF}#page=10" target="_blank" rel="noopener">Decretos Ejecutivos 9 y 10 de 2026</a>, Gaceta Oficial 30543-E. ARAP puede cambiar límites, tallas y vedas por resolución. No es asesoría legal: confirma con ARAP.</p>`);
}
