"use strict";
/* ============================================================
   MAREA PA · cuenta opcional y sincronización (Supabase)
   La app funciona igual sin cuenta. Con cuenta, spots, capturas y fotos se copian entre teléfonos.
   Los documentos (js/docs.js) NO pasan por aquí: nunca salen del teléfono.
   La clave es pública a propósito: lo que protege los datos son las reglas por usuario de la base de datos.
   ============================================================ */
const CLOUD = {url:"https://cxggptcmvdplpnjgbrnt.supabase.co", key:"sb_publishable_JurQ8VL9TDCvSC1GUzODxA_vBO7i06H", ok:location.protocol.startsWith("http")};
const ACC = {sb:null, user:null, state:"", at:0, busy:false, again:false, hold:false, t:null, miss:new Set()};

/* ---------- Limpieza de lo que llega de fuera (copias y nube) ---------- */
const numOr = v => v == null || v === "" || !Number.isFinite(+v) ? null : +v;
const strOr = (v, n) => { if(v == null) return null; v = String(v).replace(/\0/g, "").slice(0, n); return /[\ud800-\udfff]/.test(v) ? new TextDecoder().decode(new TextEncoder().encode(v)) : v; };
function cleanCatch(c){
  if(!c || !c.id || !/^\d{4}-\d\d-\d\dT\d\d:\d\d/.test(c.when)) return null; const k = c.cond, num = numOr, str = strOr;
  return {id:str(c.id,40), sp:Object.hasOwn(SPECIES,c.sp)?c.sp:null, spOther:str(c.spOther,60), len:num(c.len), kg:num(c.kg), when:c.when.slice(0,16), lure:Object.hasOwn(LURES,c.lure)?c.lure:null, place:str(c.place,60), lat:num(c.lat), lon:num(c.lon),
    photo:/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(c.photo||"")?c.photo:null, notes:str(c.notes,600), qty:clamp(Math.round(num(c.qty))||1,1,99), rel:!!c.rel, dead:!!(c.rel&&c.dead), cond:k&&num(k.tide)!=null?{tide:num(k.tide), rising:!!k.rising, wind:num(k.wind), wave:num(k.wave), score:num(k.score)}:null,
    u:num(c.u)||0, ph:/^[0-9a-f]{32}$/.test(c.ph||"")?c.ph:null};
}
function cleanSpot(s){ const lat = numOr(s && s.lat), lon = numOr(s && s.lon); return lat == null || lon == null || Math.abs(lat) > 90 || Math.abs(lon) > 180 ? null : {n:strOr(s.n,60)||"Spot", lat, lon, u:numOr(s.u)||0}; }

/* ---------- Reglas de sincronización (sin red: probadas en tests/account.test.js) ---------- */
const spotKey = s => "spot:"+s.lat.toFixed(5)+","+s.lon.toFixed(5);
const packOf = (kind, x) => { if(kind === "spot") return cleanSpot(x); const c = cleanCatch(x); if(c) delete c.photo; return c; };   // la foto viaja aparte
const sigOf = d => { const s = JSON.stringify(d); let a = 0xdeadbeef, b = 0x41c6ce57; for(let i = 0; i < s.length; i++){ const c = s.charCodeAt(i); a = Math.imul(a^c, 2654435761); b = Math.imul(b^c, 1597334677); } return (a>>>0).toString(36)+(b>>>0).toString(36)+s.length.toString(36); };
/* base[k] = firma de lo último que teléfono y nube tuvieron igual. Si lo local difiere de base, hay un cambio sin subir. */
function mergeRemote(local, base, row){
  const k = row.kind+":"+row.id, L = local.get(k) || null, d = row.deleted ? null : packOf(row.kind, row.data);
  if(!row.deleted && !d) return {k, act:"nada"};                                     // fila ilegible: no tocar
  const ls = L ? sigOf(L) : null, rs = d ? sigOf(d) : null;
  if(ls === rs) return {k, act:"igual", sig:rs};
  if(rs && rs === base[k]) return {k, act:"local", sig:rs};                            // la nube no cambió (eco de lo que subí): el cambio es de aquí
  const clean = ls === (base[k] || null), newer = L && (L.u||0) > (numOr(row.data && row.data.u)||0);
  return !clean && newer ? {k, act:"local", sig:rs} : {k, act:d ? "poner" : "quitar", data:d, sig:rs};      // ante la duda gana lo más reciente; un borrado local no pisa una edición remota
}
function pendingPush(local, base, now){
  const out = [];
  for(const [k, d] of local){ const s = sigOf(d); if(s !== base[k]) out.push({k, sig:s, row:{kind:k.split(":",1)[0], id:k.slice(k.indexOf(":")+1), data:d, deleted:false}}); }
  for(const k in base) if(!local.has(k)) out.push({k, sig:null, row:{kind:k.split(":",1)[0], id:k.slice(k.indexOf(":")+1), data:{u:now}, deleted:true}});
  return out;
}

/* ---------- Cliente: se descarga sólo si hay sesión o se abre el formulario ---------- */
function sbLoad(){
  return sbLoad.p || (sbLoad.p = (async () => {
    if(!globalThis.supabase) await new Promise((ok, no) => { const s = document.createElement("script"); s.src = "vendor/supabase/supabase.js"; s.onload = ok; s.onerror = () => no(new Error("red")); document.head.append(s); });
    const sb = supabase.createClient(CLOUD.url, CLOUD.key, {auth:{storageKey:"marea.sesion", detectSessionInUrl:false}});
    sb.auth.onAuthStateChange((ev, ses) => setTimeout(() => onAuth(ev, ses), 0));      // fuera del candado interno de la librería
    ACC.sb = sb; return sb;
  })().catch(e => { sbLoad.p = null; throw e; }));
}
async function onAuth(ev, ses){
  const was = ACC.user; ACC.user = ses ? {id:ses.user.id, name:strOr((ses.user.user_metadata||{}).usuario, 20) || ses.user.email || ""} : null;
  if(ACC.user) LS.set("cuenta", ACC.user.name); else if(ev === "SIGNED_OUT") LS.set("cuenta", null);
  if(ACC.user && (!was || was.id !== ACC.user.id)) await claimLocal();
  if(!ACC.user && ev === "SIGNED_OUT" && was && !ACC.leaving) toast("Tu sesión se cerró. Vuelve a entrar para sincronizar.");
  renderAccount();
}
/* Lo que ya había en el teléfono se suma a la cuenta, salvo que sea de otra cuenta: entonces se pregunta */
async function claimLocal(){
  const owner = LS.get("duenio", null), have = savedSpots.length+(await DB.all("catches")).length;
  if(owner && owner !== ACC.user.id && have){
    ACC.hold = true;
    openDlg("Datos de otra cuenta", `<p>Este teléfono tiene spots o capturas de otra cuenta. ¿Qué hacemos con ellos?</p><div class="fa"><button class="btn solid" id="oWipe">Quitarlos de este teléfono</button><button class="btn" id="oAdd">Sumarlos a mi cuenta</button></div><p class="fine">Si los quitas, sigue existiendo lo que la otra cuenta ya había sincronizado.</p>`);
    const go2 = async wipe => { ACC.hold = false; if(wipe) await wipeLocal(); LS.set("duenio", ACC.user.id); dlg.close(); syncNow(); };
    $("#oWipe").onclick = () => go2(true); $("#oAdd").onclick = () => go2(false);
    const shut = () => { if(dlg.open) return; dlg.removeEventListener("close", shut); if(ACC.hold){ ACC.hold = false; signOut(false); } }; dlg.addEventListener("close", shut);   // cerrar sin elegir: no se mezcla nada
    return;
  }
  LS.set("duenio", ACC.user.id); syncNow();
}
async function wipeLocal(){ savedSpots = []; LS.set("spots", savedSpots); await DB.clear("catches"); await DB.del("cache", "sync"); LS.set("duenio", null); await loadCatches(); drawSpots(selectPoint); if(VIEW === "log") renderLog(); }

/* ---------- Sincronizar ---------- */
const syncSoon = () => { if(!ACC.user) return; if(ACC.applying){ ACC.again = true; return; } clearTimeout(ACC.t); ACC.t = setTimeout(syncNow, 2500); };
async function syncNow(){
  if(!ACC.user || ACC.hold) return; if(ACC.busy){ ACC.again = true; return; }
  ACC.busy = true; clearTimeout(ACC.t); ACC.t = null; ACC.state = "Sincronizando…"; paintSync();
  try{
    const run = () => syncRun(ACC.user.id); await (navigator.locks ? navigator.locks.request("marea-sync", run) : run());
    ACC.at = Date.now(); LS.set("syncAt", ACC.at); ACC.state = "";
  }catch(e){ ACC.state = !navigator.onLine || /fetch|network|red|load failed/i.test(e.message||"") ? "Sin conexión. Se sincroniza al volver la señal." : e.message === "almacen" ? "Tu navegador bloquea el almacenamiento." : /limite_items/.test(e.message||"") ? "Llegaste al máximo de registros de la cuenta." : "No se pudo sincronizar. Se reintenta más tarde."; }
  ACC.busy = false; paintSync(); if(ACC.again){ ACC.again = false; syncSoon(); }
}
const must = r => { if(r.error) throw Object.assign(new Error(r.error.message||"error"), {code:r.error.code}); return r.data; };
const phOf = async url => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(url)))].slice(0,16).map(b => b.toString(16).padStart(2,"0")).join("");
async function syncRun(uid){
  const sb = ACC.sb, all = await DB.all("catches"); if(!DB.persistent) throw new Error("almacen");
  let B = await DB.get("cache", "sync"); if(!B || B.uid !== uid || LS.get("syncDe", null) !== uid) B = {id:"sync", uid, cursor:0, sig:{}, up:{}};
  const mine = () => { if(!ACC.user || ACC.user.id !== uid) throw new Error("sesion"); };
  const local = new Map(), photos = new Map();
  for(const s of savedSpots){ const d = cleanSpot(s); if(d) local.set(spotKey(d), d); }
  for(const c of all){ if(c.photo && !c.ph){ c.ph = await phOf(c.photo); const cur = await DB.get("catches", c.id); if(cur && cur.photo === c.photo) await DB.put("catches", {...cur, ph:c.ph}); } const d = packOf("catch", c); if(d){ local.set("catch:"+d.id, d); if(c.ph && c.photo) photos.set(c.ph, c.photo); } }
  // 1. Bajar lo nuevo
  let changed = false; ACC.applying = true;
  try{
    for(;;){
      const rows = must(await sb.from("items").select("kind,id,data,deleted,rev").gt("rev", B.cursor).order("rev").limit(500)); mine();
      for(const row of rows){
        const m = mergeRemote(local, B.sig, row);
        if(m.act === "poner"){
          if(row.kind === "catch"){ const cur = await DB.get("catches", m.data.id), was = local.get(m.k); if(cur && was && (cur.u||0) > (was.u||0)){ B.cursor = row.rev; ACC.again = true; continue; }   // la acaban de editar aquí
            await DB.put("catches", {...m.data, photo:cur && cur.ph === m.data.ph ? cur.photo : null}); }
          else{ savedSpots = savedSpots.filter(s => spotKey(s) !== m.k); savedSpots.push(m.data); }
          local.set(m.k, m.data); changed = true;
        }else if(m.act === "quitar"){ if(row.kind === "catch") await DB.del("catches", row.id); else savedSpots = savedSpots.filter(s => spotKey(s) !== m.k); local.delete(m.k); changed = true; }
        if(m.act !== "nada"){ if(m.sig) B.sig[m.k] = m.sig; else delete B.sig[m.k]; }
        B.cursor = row.rev;
      }
      if(rows.length < 500) break;
    }
    if(changed) LS.set("spots", savedSpots);
    LS.set("syncDe", uid); await DB.put("cache", B);
    // 2. Subir fotos y cambios
    const push = pendingPush(local, B.sig, Date.now());
    for(const p of push){ const ph = p.row.data.ph; if(!ph || B.up[ph] || !photos.has(ph)) continue;
      const r = await sb.storage.from("fotos").upload(uid+"/"+ph, await (await fetch(photos.get(ph))).blob(), {contentType:photos.get(ph).slice(5, photos.get(ph).indexOf(";"))}); mine();
      if(!r.error || /exist|duplicate/i.test(r.error.message)) B.up[ph] = 1; else if(/fetch|network/i.test(r.error.message)) throw r.error; }
    const send = l => sb.from("items").upsert(l.map(p => p.row), {onConflict:"user_id,kind,id"}), done = l => l.forEach(p => { if(p.sig) B.sig[p.k] = p.sig; else delete B.sig[p.k]; });
    for(let i = 0; i < push.length; i += 100){ const l = push.slice(i, i+100), r = await send(l); mine();
      if(!r.error) done(l); else if(/^(22|23)/.test(r.error.code||"")){ for(const p of l) if(!(await send([p])).error) done([p]); } else must(r);
      await DB.put("cache", B); }
    // 3. Quitar fotos que ya no usa ninguna captura
    const used = new Set([...local.values()].map(d => d.ph).filter(Boolean)), old = Object.keys(B.up).filter(h => !used.has(h));
    if(old.length && !(await sb.storage.from("fotos").remove(old.map(h => uid+"/"+h))).error) old.forEach(h => delete B.up[h]);
    // 4. Bajar fotos que faltan
    for(const [k, d] of local){ if(!d.ph || photos.has(d.ph) || !k.startsWith("catch:") || ACC.miss.has(d.ph)) continue;
      const r = await sb.storage.from("fotos").download(uid+"/"+d.ph); mine(); if(r.error){ ACC.miss.add(d.ph); continue; }
      const url = await new Promise((ok, no) => { const f = new FileReader(); f.onload = () => ok(f.result); f.onerror = no; f.readAsDataURL(r.data); }), cur = await DB.get("catches", d.id);
      B.up[d.ph] = 1; if(cur && cur.ph === d.ph && cleanCatch({...cur, photo:url}).photo){ await DB.put("catches", {...cur, photo:url}); changed = true; } }
    await DB.put("cache", B);
    if(changed){ await loadCatches(); drawSpots(selectPoint); if(VIEW === "log") renderLog(); }
  }finally{ ACC.applying = false; }
}

/* ---------- Pantallas ---------- */
const agoTxt = t => { const m = Math.round((Date.now()-t)/6e4); return m < 1 ? "hace un momento" : m < 60 ? `hace ${m} min` : m < 1440 ? `hace ${Math.round(m/60)} h` : `hace ${Math.round(m/1440)} d`; };
const syncTxt = () => ACC.state || (ACC.at || LS.get("syncAt", 0) ? "Sincronizado "+agoTxt(ACC.at || LS.get("syncAt", 0)) : "Pendiente de sincronizar");
const paintSync = () => { const e = $("#accS"); if(e) e.textContent = syncTxt(); };
function renderAccount(){
  const el = $("#cuenta"), d = $("#datosTx"), mail = ACC.user ? ACC.user.name : LS.get("cuenta", null); if(!el) return;
  if(d) d.textContent = (mail ? "Tus spots, capturas y fotos están en este dispositivo y en tu cuenta." : "Spots, capturas y fotos viven sólo en este dispositivo.")+" La copia no incluye tus documentos. Haz una copia antes de cambiar de teléfono o borrar datos del navegador.";
  if(!CLOUD.ok){ el.hidden = true; return; }
  el.innerHTML = mail ? `<h2>Tu cuenta</h2><p class="acc-m"><b>${esc(mail)}</b><span id="accS" role="status">${esc(syncTxt())}</span></p><div class="fa"><button class="btn" data-acc="sync">${icon("undo")} Sincronizar</button><button class="btn" data-acc="out">Cerrar sesión</button></div><div class="lnks"><button class="lnk" data-acc="pass">Cambiar contraseña</button><button class="lnk" data-acc="del">Borrar mi cuenta</button></div>`
    : `<h2>Tu cuenta</h2><p>Es opcional. Guarda tus spots y tu bitácora para no perderlos y verlos en otro teléfono.</p><div class="fa"><button class="btn solid" data-acc="up">Crear cuenta</button><button class="btn" data-acc="in">Entrar</button></div>`;
}
document.addEventListener("click", e => { const t = e.target.closest("[data-acc]"); if(!t) return; ({sync:async () => { try{ const {data, error} = await (await sbLoad()).auth.getSession(); if(ACC.user && data.session) syncNow(); else if(error || !navigator.onLine) toast("Sin conexión"); else authDlg("in", LS.get("cuenta", "")); }catch(err){ toast("Sin conexión"); } }, out:outDlg, del:delDlg, pass:() => ACC.user ? newPassDlg() : toast("Sin conexión"), up:() => authDlg("up"), in:() => authDlg("in")})[t.dataset.acc](); });
/* Crear y entrar pasan por la función "acceso" (supabase/functions/acceso): el usuario se traduce a correo en el servidor, sin revelarlo */
const AUTH_MSG = {credenciales:"Usuario o contraseña incorrectos.", invalid_credentials:"Correo o contraseña incorrectos.", usuario:"El usuario lleva de 3 a 20 letras sin acento o números, y empieza por letra.", usuario_ocupado:"Ese usuario ya existe. Prueba otro.", correo:"Revisa el correo.", correo_ocupado:"Ese correo ya tiene cuenta. Entra con tu contraseña.", clave:"Usa una contraseña de 8 caracteres o más.", weak_password:"Esa contraseña es muy débil. Prueba otra.", same_password:"Usa una contraseña distinta de la anterior.", espera:"Demasiados intentos. Espera unos minutos.", over_request_rate_limit:"Demasiados intentos. Espera unos minutos."};
const authMsg = e => AUTH_MSG[e.code] || (!navigator.onLine || /fetch|network|^red$|load failed/i.test(e.message||"") ? "Sin conexión. Inténtalo con señal." : "No se pudo completar. Inténtalo de nuevo.");
async function acceso(body){
  const r = await fetch(CLOUD.url+"/functions/v1/acceso", {method:"POST", headers:{apikey:CLOUD.key, "Content-Type":"application/json"}, body:JSON.stringify(body)}), j = await r.json().catch(() => ({error:"servidor"}));
  if(j.error || !r.ok) throw Object.assign(new Error("acceso"), {code:j.error}); return j;
}
async function enter(who, clave){
  if(who.includes("@")) return must(await ACC.sb.auth.signInWithPassword({email:who, password:clave}));
  return must(await ACC.sb.auth.setSession(await acceso({accion:"entrar", usuario:who.toLowerCase(), clave})));
}
function authForm(title, html, btn, act){
  openDlg(title, `<form id="fA" class="auth">${html}<p class="pin-e" role="alert"></p><div class="fa"><button class="btn solid">${btn}</button></div></form><div id="aX"></div>`); const f = $("#fA");
  f.onsubmit = async ev => { ev.preventDefault(); const b = $("button.solid", f), er = $(".pin-e", f); if(b.disabled) return; b.disabled = true; er.textContent = ""; b.textContent = "Un momento…";
    try{ await sbLoad(); await act(f); }catch(e){ if(f.isConnected) er.textContent = authMsg(e); } if(f.isConnected){ b.disabled = false; b.textContent = btn; } };
  return f;
}
const fPass = n => `<label class="f">Contraseña${n === 2 ? " nueva" : ""}<input name="pass" type="password" autocomplete="${n ? "new" : "current"}-password" ${n ? 'minlength="8"' : ""} maxlength="72" required></label>${n ? `<p class="mini">Mínimo 8 caracteres.</p>` : ""}`;
const fUser = (label, v, extra) => `<label class="f">${label}<input name="user" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" required ${extra} value="${esc(v||"")}"></label>`;
function authDlg(mode, who = ""){
  if(mode === "up"){
    authForm("Crear cuenta", fUser("Usuario", "", 'minlength="3" maxlength="20" pattern="[A-Za-z][A-Za-z0-9_.]{2,19}" title="De 3 a 20 letras sin acento o números. Empieza por letra."')+`<p class="mini">Con este nombre entrarás después.</p><label class="f">Correo<input name="email" type="email" autocomplete="email" inputmode="email" maxlength="120" required></label>`+fPass(1), "Crear cuenta", async f => {
      const u = f.user.value.trim(), clave = f.pass.value; await acceso({accion:"crear", usuario:u, correo:f.email.value.trim(), clave});
      try{ await enter(u, clave); }catch(e){ authDlg("in", u); toast("Cuenta creada. Entra con tu usuario."); return; } dlg.close(); toast("Cuenta creada"); });
    $("#aX").innerHTML = `<p class="nt warn">${icon("warn")}<span>Anota tu contraseña. Todavía no enviamos correos para recuperarla.</span></p><button class="lnk" id="aSw">Ya tengo cuenta</button>
      <details class="fine"><summary>Qué se guarda y quién lo ve</summary><p>Tu usuario, correo, spots, capturas y fotos, en un servidor de Supabase en Estados Unidos. Otros usuarios no pueden verlos. Quien administra la app tiene acceso técnico a la base de datos. Puedes borrar todo cuando quieras desde Perfil. El carné, la cédula y el pasaporte no se suben: siguen cifrados sólo en tu teléfono.</p></details>`;
    $("#aSw").onclick = () => authDlg("in"); return;
  }
  authForm("Entrar", fUser("Usuario o correo", who, 'maxlength="120"')+fPass(), "Entrar", async f => { await enter(f.user.value.trim(), f.pass.value); dlg.close(); toast("Ya estás dentro"); });
  $("#aX").innerHTML = `<div class="lnks"><button class="lnk" id="aSw">Crear una cuenta</button><button class="lnk" id="aFo">Olvidé mi contraseña</button></div>`;
  $("#aSw").onclick = () => authDlg("up");
  $("#aFo").onclick = () => { openDlg("Olvidé mi contraseña", `<p>Todavía no enviamos correos para recuperarla. Si tu sesión sigue abierta en otro teléfono, cámbiala allí: Perfil, Cambiar contraseña.</p><p style="margin-top:10px">Los spots y capturas de este teléfono siguen aquí aunque no entres.</p><div class="fa"><button class="btn solid" id="aBk">Volver</button></div>`); $("#aBk").onclick = () => authDlg("in"); };
}
const newPassDlg = () => authForm("Cambiar contraseña", fPass(2), "Guardar", async f => { must(await ACC.sb.auth.updateUser({password:f.pass.value})); dlg.close(); toast("Contraseña cambiada"); });
function outDlg(){
  openDlg("Cerrar sesión", `<p>¿Qué hacemos con los spots y capturas de este teléfono?</p><div class="fa"><button class="btn solid" id="oKeep">Dejarlos aquí</button><button class="btn" id="oDel">Quitarlos de este teléfono</button></div><p class="pin-e" role="alert"></p><p class="fine">En tu cuenta siguen guardados. Si el teléfono es prestado, quítalos.</p>`);
  $("#oKeep").onclick = () => { dlg.close(); signOut(false); };
  $("#oDel").onclick = async ev => { const b = ev.currentTarget; b.disabled = true; try{ await sbLoad(); }catch(e){} while(ACC.busy) await new Promise(r => setTimeout(r, 200)); await syncNow();
    if(ACC.state || !ACC.user){ $(".pin-e", dlg).textContent = "No pude guardar los últimos cambios en tu cuenta. Inténtalo con señal para no perderlos."; b.disabled = false; return; } dlg.close(); await signOut(true); };
}
async function signOut(wipe){ ACC.leaving = true; clearTimeout(ACC.t); try{ await sbLoad(); await ACC.sb.auth.signOut({scope:"local"}); }catch(e){} ACC.user = null; LS.set("cuenta", null); LS.set("syncAt", 0); ACC.at = 0; ACC.state = ""; if(wipe) await wipeLocal(); ACC.leaving = false; renderAccount(); toast("Sesión cerrada"); }
function delDlg(){
  openDlg("Borrar mi cuenta", `<p>Se borran de la nube tu correo, tus spots, tus capturas y tus fotos. No se puede deshacer.</p><p>Lo que hay en este teléfono se queda aquí.</p><p class="pin-e" role="alert"></p><div class="fa"><button class="btn danger" id="xDel">${icon("trash")} Borrar mi cuenta</button></div>`);
  $("#xDel").onclick = async ev => { const b = ev.currentTarget; if(!b.dataset.sure){ b.dataset.sure = 1; b.innerHTML = `${icon("trash")} Toca otra vez para borrar`; return; } b.disabled = true;
    try{ await sbLoad(); ACC.hold = true; while(ACC.busy) await new Promise(r => setTimeout(r, 200)); must(await ACC.sb.functions.invoke("borrar-cuenta", {method:"POST"})); await DB.del("cache", "sync"); LS.set("duenio", null); dlg.close(); await signOut(false); toast("Cuenta borrada"); }
    catch(e){ $(".pin-e", dlg).textContent = "No se pudo borrar. Revisa tu conexión, vuelve a entrar e inténtalo otra vez."; b.disabled = false; } ACC.hold = false; };
}
/* Al abrir: retomar la sesión guardada */
async function accountStart(){
  if(!CLOUD.ok || !LS.get("cuenta", null)) return;
  try{ await (await sbLoad()).auth.getSession(); }catch(e){ ACC.state = "Sin conexión. Se sincroniza al volver la señal."; renderAccount(); }
}
addEventListener("online", async () => { if(LS.get("cuenta", null)){ try{ await sbLoad(); syncNow(); }catch(e){} } });
document.addEventListener("visibilitychange", () => { if(document.hidden){ if(ACC.t){ clearTimeout(ACC.t); ACC.t = null; syncNow(); } } else if(Date.now()-ACC.at > 6e4) syncNow(); });
