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
    const sb = supabase.createClient(CLOUD.url, CLOUD.key, {auth:{storageKey:"marea.sesion", flowType:"pkce", detectSessionInUrl:true}});
    sb.auth.onAuthStateChange((ev, ses) => setTimeout(() => onAuth(ev, ses), 0));      // fuera del candado interno de la librería
    ACC.sb = sb; return sb;
  })().catch(e => { sbLoad.p = null; throw e; }));
}
async function onAuth(ev, ses){
  const was = ACC.user; ACC.user = ses ? {id:ses.user.id, email:ses.user.email||""} : null;
  if(ACC.user) LS.set("cuenta", ACC.user.email); else if(ev === "SIGNED_OUT") LS.set("cuenta", null);
  if(ev === "PASSWORD_RECOVERY") return newPassDlg();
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
  const el = $("#cuenta"), d = $("#datosTx"), mail = ACC.user ? ACC.user.email : LS.get("cuenta", null); if(!el) return;
  if(d) d.textContent = (mail ? "Tus spots, capturas y fotos están en este dispositivo y en tu cuenta." : "Spots, capturas y fotos viven sólo en este dispositivo.")+" La copia no incluye tus documentos. Haz una copia antes de cambiar de teléfono o borrar datos del navegador.";
  if(!CLOUD.ok){ el.hidden = true; return; }
  el.innerHTML = mail ? `<h2>Tu cuenta</h2><p class="acc-m"><b>${esc(mail)}</b><span id="accS" role="status">${esc(syncTxt())}</span></p><div class="fa"><button class="btn" data-acc="sync">${icon("undo")} Sincronizar</button><button class="btn" data-acc="out">Cerrar sesión</button></div><button class="lnk" data-acc="del">Borrar mi cuenta</button>`
    : `<h2>Tu cuenta</h2><p>Es opcional. Guarda tus spots y tu bitácora para no perderlos y verlos en otro teléfono.</p><div class="fa"><button class="btn solid" data-acc="up">Crear cuenta</button><button class="btn" data-acc="in">Entrar</button></div>`;
}
document.addEventListener("click", e => { const t = e.target.closest("[data-acc]"); if(!t) return; ({sync:async () => { try{ const {data, error} = await (await sbLoad()).auth.getSession(); if(ACC.user && data.session) syncNow(); else if(error || !navigator.onLine) toast("Sin conexión"); else authDlg("in", LS.get("cuenta", "")); }catch(err){ toast("Sin conexión"); } }, out:outDlg, del:delDlg, up:() => authDlg("up"), in:() => authDlg("in")})[t.dataset.acc](); });
const authMsg = e => { const c = e.code||"", m = e.message||""; return c === "invalid_credentials" ? "Correo o contraseña incorrectos." : c === "email_not_confirmed" ? "Falta confirmar tu correo. Busca el mensaje que te enviamos." : c === "email_address_not_authorized" ? "El registro aún no está abierto para ese correo." : c === "weak_password" ? "Esa contraseña es muy débil o se ha filtrado antes. Prueba otra." : /rate_limit/.test(c) ? "Demasiados intentos. Espera unos minutos." : c === "otp_expired" ? "El código no es correcto o ya venció." : c === "same_password" ? "Usa una contraseña distinta de la anterior." : c === "email_address_invalid" || c === "validation_failed" ? "Revisa el correo." : c === "signup_disabled" ? "El registro está cerrado por ahora." : /fetch|network|^red$/i.test(m) ? "Sin conexión. Inténtalo con señal." : "No se pudo completar. Inténtalo de nuevo."; };
function authForm(title, html, btn, act){
  openDlg(title, `<form id="fA" class="auth">${html}<p class="pin-e" role="alert"></p><div class="fa"><button class="btn solid">${btn}</button></div></form><div id="aX"></div>`); const f = $("#fA");
  f.onsubmit = async ev => { ev.preventDefault(); const b = $("button.solid", f), er = $(".pin-e", f); if(b.disabled) return; b.disabled = true; er.textContent = ""; b.textContent = "Un momento…";
    try{ await sbLoad(); await act(f); }catch(e){ if(f.isConnected) er.textContent = authMsg(e); } if(f.isConnected){ b.disabled = false; b.textContent = btn; } };
  return f;
}
const fMail = v => `<label class="f">Correo<input name="email" type="email" autocomplete="username" inputmode="email" maxlength="120" required value="${esc(v||"")}"></label>`, fPass = n => `<label class="f">Contraseña<input name="pass" type="password" autocomplete="${n ? "new" : "current"}-password" ${n ? 'minlength="8"' : ""} maxlength="72" required></label>`;
const backTo = () => location.origin+location.pathname;
function authDlg(mode, mail){
  const up = mode === "up";
  const f = authForm(up ? "Crear cuenta" : "Entrar", fMail(mail)+(up ? fPass(1)+`<p class="mini">Mínimo 8 caracteres.</p>` : fPass()), up ? "Crear cuenta" : "Entrar", async f => {
    const email = f.email.value.trim(), password = f.pass.value;
    if(up){ const d = must(await ACC.sb.auth.signUp({email, password, options:{emailRedirectTo:backTo()}})); if(d.session) dlg.close(); else codeDlg(email, "signup"); }
    else{ const r = await ACC.sb.auth.signInWithPassword({email, password}); if(r.error && r.error.code === "email_not_confirmed") return codeDlg(email, "signup"); must(r); dlg.close(); toast("Ya estás dentro"); }
  });
  $("#aX").innerHTML = `<div id="aG"></div><div class="lnks"><button class="lnk" id="aSw">${up ? "Ya tengo cuenta" : "Crear una cuenta"}</button>${up ? "" : `<button class="lnk" id="aFo">Olvidé mi contraseña</button>`}</div>
    ${up ? `<details class="fine"><summary>Qué se guarda y quién lo ve</summary><p>Tu correo, tus spots, capturas y fotos, en un servidor de Supabase en Estados Unidos. Otros usuarios no pueden verlos. Quien administra la app tiene acceso técnico a la base de datos. Puedes borrar todo cuando quieras desde Perfil. El carné, la cédula y el pasaporte no se suben: siguen cifrados sólo en tu teléfono.</p></details>` : ""}`;
  $("#aSw").onclick = () => authDlg(up ? "in" : "up", f.email.value); if($("#aFo")) $("#aFo").onclick = () => resetDlg(f.email.value);
  // El botón de Google aparece sólo si está activado en Supabase
  const g = $("#aG"); fetch(CLOUD.url+"/auth/v1/settings", {headers:{apikey:CLOUD.key}}).then(r => r.json()).then(s => { if(!g.isConnected || !s.external || !s.external.google) return;
    g.innerHTML = `<button class="btn wide">Continuar con Google</button>`; g.firstChild.onclick = async () => { try{ must(await (await sbLoad()).auth.signInWithOAuth({provider:"google", options:{redirectTo:backTo()}})); }catch(e){ toast(authMsg(e)); } }; }).catch(() => {});
}
function codeDlg(email, type){
  authForm("Revisa tu correo", `<p>Escribimos a <b>${esc(email)}</b>. Abre el enlace en este mismo navegador o escribe aquí el código, si el mensaje trae uno.</p><label class="f">Código<input name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9 ]{6,12}" maxlength="12" required></label>`, "Confirmar", async f => {
    must(await ACC.sb.auth.verifyOtp({email, token:f.code.value.replace(/\D/g,""), type})); if(type === "recovery") newPassDlg(); else{ dlg.close(); toast("Cuenta lista"); } });
  $("#aX").innerHTML = `<div class="lnks"><button class="lnk" id="aRe">Enviar otra vez</button><button class="lnk" id="aIn">Ya confirmé, entrar</button></div><p class="fine">¿No llega? Mira en correo no deseado. Si ya tenías cuenta con ese correo, no enviamos nada: entra o recupera la contraseña.</p>`;
  $("#aIn").onclick = () => authDlg("in", email);
  $("#aRe").onclick = async () => { try{ await sbLoad(); must(type === "recovery" ? await ACC.sb.auth.resetPasswordForEmail(email, {redirectTo:backTo()}) : await ACC.sb.auth.resend({type:"signup", email, options:{emailRedirectTo:backTo()}})); toast("Correo enviado"); }catch(e){ toast(authMsg(e)); } };
}
const resetDlg = mail => authForm("Recuperar contraseña", `<p>Te enviaremos un correo para elegir otra.</p>${fMail(mail)}`, "Enviar correo", async f => { const email = f.email.value.trim(); must(await ACC.sb.auth.resetPasswordForEmail(email, {redirectTo:backTo()})); codeDlg(email, "recovery"); });
const newPassDlg = () => authForm("Nueva contraseña", fPass(1)+`<p class="mini">Mínimo 8 caracteres.</p>`, "Guardar", async f => { must(await ACC.sb.auth.updateUser({password:f.pass.value})); dlg.close(); toast("Contraseña cambiada"); });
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
/* Al abrir: volver de Google o de un correo, o retomar la sesión guardada */
async function accountStart(){
  if(!CLOUD.ok) return; const q = new URLSearchParams(location.search), h = new URLSearchParams(location.hash.slice(1));
  if(q.get("error") || h.get("error_code")){ const c = q.get("error_code")||h.get("error_code"); history.replaceState(null, "", location.pathname); toast(c === "otp_expired" ? "Ese enlace ya venció. Pide otro." : "No se pudo entrar. Inténtalo de nuevo."); }
  const back = q.has("code"); if(!back && !LS.get("cuenta", null)) return;
  try{ const sb = await sbLoad(), {data} = await sb.auth.getSession(); if(back && !data.session){ history.replaceState(null, "", location.pathname); toast("Correo confirmado. Entra con tu contraseña."); authDlg("in"); } }catch(e){ ACC.state = "Sin conexión. Se sincroniza al volver la señal."; renderAccount(); }
}
addEventListener("online", async () => { if(LS.get("cuenta", null)){ try{ await sbLoad(); syncNow(); }catch(e){} } });
document.addEventListener("visibilitychange", () => { if(document.hidden){ if(ACC.t){ clearTimeout(ACC.t); ACC.t = null; syncNow(); } } else if(Date.now()-ACC.at > 6e4) syncNow(); });
