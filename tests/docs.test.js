"use strict";
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), path = require("path"), vm = require("vm");
const src = fs.readFileSync(path.join(__dirname, "..", "js/docs.js"), "utf8").replace('"use strict";', "");
/* Almacén en memoria y página mínima: se prueba el cifrado, el PIN y los vencimientos */
const D = vm.runInThisContext(`((M,Date_)=>{
  const VIEW = "map", dlg = {open:false}, $ = () => null, nowPA = () => new Date(2026,11,30,18,0), document = {addEventListener(){}}, addEventListener = () => {}, setInterval = () => {}, navigator = {};
  let NOW = 1e12; const Date = class extends Date_ { static now(){ return NOW; } };
  ${src.replace(/const VDB = [\s\S]*?\n\}\)\(\);/, "const VDB = {all:async()=>structuredClone([...M.values()]), get:async i=>structuredClone(M.get(i)), put:async v=>{M.set(v.id,structuredClone(v))}, del:async i=>{M.delete(i)}, clear:async()=>{M.clear()}};")}
  return {VAULT, vaultCreate, vaultOpen, vaultPut, vaultRepin, vaultLock, vaultIdle, expiry, pinWait, pass:ms => { NOW += ms; }};
})`);
const mk = () => { const M = new Map(); return [D(M, Date), M]; };
const doc = {id:"d1", kind:"pasaporte", exp:"2027-01-10", name:"", num:"PA-SECRETO-77", front:"data:image/jpeg;base64,FOTOSECRETA", back:null};

test("el documento se guarda cifrado y sólo abre con el PIN", async () => {
  const [v, M] = mk(); await v.vaultCreate("482915"); await v.vaultPut(doc);
  const raw = Buffer.concat([...M.values()].flatMap(r => [Buffer.from(r.box.ct), Buffer.from(JSON.stringify({...r, box:0}))])).toString("latin1");
  for(const s of ["SECRETO","FOTOSECRETA","482915"]) assert.ok(!raw.includes(s), s);
  v.vaultLock(); assert.equal(v.VAULT.key, null); assert.equal(v.VAULT.docs.length, 0);
  assert.equal(await v.vaultOpen("000001"), "PIN incorrecto"); assert.equal(v.VAULT.key, null);
  assert.equal(await v.vaultOpen("482915"), null); assert.equal(v.VAULT.docs[0].num, doc.num); assert.equal(v.VAULT.docs[0].front, doc.front);
});
test("varios PIN errados obligan a esperar, incluso con el PIN bueno", async () => {
  const [v] = mk(); await v.vaultCreate("482915"); v.vaultLock(); for(let i=0;i<5;i++) await v.vaultOpen("111112");
  assert.match(await v.vaultOpen("482915"), /Espera 30 s/); v.pass(30001); assert.equal(await v.vaultOpen("482915"), null);
  assert.deepEqual([4,5,6,30].map(v.pinWait), [0,30000,60000,3600000]);
});
test("cambiar el PIN conserva los documentos e invalida el anterior", async () => {
  const [v] = mk(); await v.vaultCreate("482915"); await v.vaultPut(doc); assert.equal(await v.vaultRepin("999111","730164"), "PIN incorrecto"); assert.equal(await v.vaultRepin("482915","730164"), null);
  v.vaultLock(); assert.equal(await v.vaultOpen("482915"), "PIN incorrecto"); assert.equal(await v.vaultOpen("730164"), null); assert.equal(v.VAULT.docs[0].num, doc.num);
});
test("se bloquea sola a los 5 minutos sin uso", async () => {
  const [v] = mk(); await v.vaultCreate("482915"); v.pass(4*60000); v.vaultIdle(); assert.ok(v.VAULT.key); v.pass(61000); v.vaultIdle(); assert.equal(v.VAULT.key, null);
});
test("vencimientos", () => {
  const [v] = mk(), n = new Date(2026,11,30); assert.equal(v.expiry("2026-12-29",n).txt, "Vencido"); assert.equal(v.expiry("2026-12-30",n).txt, "Vence hoy"); assert.equal(v.expiry("2026-12-31",n).txt, "Vence en 1 día");
  assert.equal(v.expiry("2027-01-29",n).lv, "warn"); assert.equal(v.expiry("2027-01-30",n).lv, "ok"); assert.equal(v.expiry(null,n), null); assert.equal(v.expiry("mal",n), null);
});
