"use strict";
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), path = require("path"), vm = require("vm");
const rd = f => fs.readFileSync(path.join(__dirname, "..", f), "utf8").replace('"use strict";', "");
const src = rd("js/account.js").split("/* ---------- Cliente:")[0];
const A = vm.runInThisContext(`(()=>{const location={protocol:"https:"};${["js/data.js","js/engine.js"].map(rd).join("\n")}\n${src}\nreturn {cleanCatch, cleanSpot, spotKey, packOf, sigOf, mergeRemote, pendingPush};})()`);
const C = o => ({id:"c1", when:"2027-01-10T07:30", sp:"pargo", qty:1, rel:false, u:100, ...o}), S = o => ({n:"La piedra", lat:8.91421, lon:-79.52623, u:100, ...o});
/* Nube de mentira con las mismas reglas que la tabla: rev creciente y borrados marcados */
const cloud = () => { let rev = 0; const rows = new Map(); return {rows, put:l => l.forEach(r => rows.set(r.kind+":"+r.id, JSON.parse(JSON.stringify({...r, data:r.deleted ? {u:r.data.u} : r.data, rev:++rev})))), since:c => [...rows.values()].filter(r => r.rev > c).sort((a,b) => a.rev-b.rev)}; };
const phone = () => ({local:new Map(), base:{}, cur:0, set(kind, x){ const d = A.packOf(kind, x); this.local.set(kind === "spot" ? A.spotKey(d) : "catch:"+d.id, d); }, del(k){ this.local.delete(k); },
  sync(n, now = 1e6){ for(const row of n.since(this.cur)){ const m = A.mergeRemote(this.local, this.base, row); if(m.act === "poner") this.local.set(m.k, m.data); if(m.act === "quitar") this.local.delete(m.k); if(m.act !== "nada"){ if(m.sig) this.base[m.k] = m.sig; else delete this.base[m.k]; } this.cur = row.rev; }
    const p = A.pendingPush(this.local, this.base, now); n.put(p.map(x => x.row)); p.forEach(x => { if(x.sig) this.base[x.k] = x.sig; else delete this.base[x.k]; }); return p.length; }});
const same = (a, b) => assert.deepEqual([...a.local].sort(), [...b.local].sort());

test("dos teléfonos con datos propios terminan iguales y dejan de subir", () => {
  const n = cloud(), a = phone(), b = phone(); a.set("catch", C()); a.set("spot", S()); b.set("catch", C({id:"c2"})); a.sync(n); b.sync(n); a.sync(n);
  assert.equal(a.local.size, 3); same(a, b); assert.equal(a.sync(n)+b.sync(n), 0);
});
test("un borrado llega al otro teléfono y no resucita", () => {
  const n = cloud(), a = phone(), b = phone(); a.set("catch", C()); a.sync(n); b.sync(n); a.del("catch:c1"); a.sync(n, 200); b.sync(n); a.sync(n);
  assert.equal(b.local.size, 0); assert.equal(a.local.size, 0); assert.deepEqual(n.rows.get("catch:c1").data, {u:200});
});
test("conflicto: gana la edición más reciente, sea cual sea el orden", () => {
  for(const first of [0, 1]){ const n = cloud(), a = phone(), b = phone(); a.set("catch", C()); a.sync(n); b.sync(n); a.set("catch", C({len:40, u:300})); b.set("catch", C({len:55, u:400}));
    const [x, y] = first ? [a, b] : [b, a]; x.sync(n); y.sync(n); x.sync(n); same(a, b); assert.equal(a.local.get("catch:c1").len, 55); }
});
test("editar en un teléfono y borrar en otro: no se pierde la edición posterior", () => {
  const n = cloud(), a = phone(), b = phone(); a.set("catch", C()); a.sync(n); b.sync(n); b.set("catch", C({len:55, u:400})); b.sync(n); a.del("catch:c1"); a.sync(n, 500); assert.equal(a.local.get("catch:c1").len, 55); same(a, b);
});
test("deshacer un borrado ya sincronizado lo recupera", () => {
  const n = cloud(), a = phone(), b = phone(); a.set("catch", C()); a.sync(n); a.del("catch:c1"); a.sync(n, 200); a.set("catch", C({u:201})); a.sync(n); b.sync(n); assert.equal(b.local.size, 1);
});
test("lo que llega de la nube se limpia y la firma no depende del orden de los campos", () => {
  const evil = A.cleanCatch({...C(), id:"x".repeat(99), sp:"__proto__", lat:"8.9", photo:"javascript:alert(1)", ph:"../otro", notes:"a\0b\ud83d", extra:1});
  assert.equal(evil.id.length, 40); assert.equal(evil.sp, null); assert.equal(evil.photo, null); assert.equal(evil.ph, null); assert.equal(evil.notes, "ab\ufffd"); assert.ok(!("extra" in evil)); assert.equal(evil.lat, 8.9);
  assert.equal(A.cleanCatch({id:"a", when:"ayer"}), null); assert.equal(A.cleanSpot({lat:200, lon:0}), null);
  const d = A.packOf("catch", C({cond:{tide:1.23, rising:true, wind:10.5}})), rev = Object.fromEntries(Object.entries(d).reverse()); assert.equal(A.sigOf(A.packOf("catch", rev)), A.sigOf(d));
  assert.ok(!("photo" in A.packOf("catch", C({photo:"data:image/jpeg;base64,AAAA"}))));
});
