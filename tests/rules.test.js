"use strict";
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), path = require("path"), vm = require("vm");
const rd = f => fs.readFileSync(path.join(__dirname, "..", f), "utf8").replace('"use strict";', "");
const R = vm.runInThisContext(`(()=>{const icon = () => "";${["js/data.js","js/engine.js","data/lugares.js","js/rules.js"].map(rd).join("\n")}
return {catchNotices, ruleFor, areaOf, reportRows, keptOn, REGULATED};})()`);
const PAC = {lat:7.5, lon:-80.0}, CAR = {lat:9.4, lon:-79.9}, c = o => ({id:"x", when:"2027-01-10T07:30", ...PAC, ...o});
const lv = (o, l=[], t="dep") => R.catchNotices(c(o), l, t).map(x => x.lv), txt = (o, l=[], t="dep") => R.catchNotices(c(o), l, t).map(x => x.t).join(" ");

test("especies de liberación obligatoria (D9 art. 18 y 19, D10 art. 6)", () => {
  for(const n of ["Marlín azul","marlin negro","Pez vela","Pez espada","Pez lanceta","Tiburón martillo (cornuda)","Raya látigo","Cubera del Caribe"]) assert.equal(R.ruleFor({sp:null, spOther:n}).keep, 0, n);
  for(const n of ["Corvina rayada","Pargo rayado","Cubera del Pacífico","Mero cabrilla","Revelación","Agujón bravo"]) assert.equal(R.ruleFor({sp:null, spOther:n}), null, n);
  assert.deepEqual(lv({sp:"gallo"}), ["stop"]); assert.deepEqual(lv({sp:"gallo", rel:true}), ["info"]); assert.match(txt({sp:"gallo", rel:true, dead:true}), /devuélvelo al mar.*repórtalo/);
  assert.match(txt({sp:null, spOther:"Pez vela"}), /1,000 a 3,000/); assert.match(txt({sp:"gallo"}), /B\/\. 500/);
});
test("la cubera se libera en el Caribe y no en el Pacífico", () => { assert.deepEqual(lv({sp:"cubera", ...CAR}), ["stop"]); assert.deepEqual(lv({sp:"cubera"}), []); });
test("sábalo real: uno por bote y día", () => {
  assert.deepEqual(lv({sp:"tarpon"}), ["warn"]); assert.deepEqual(lv({sp:"tarpon"}, [c({id:"a", sp:"tarpon"})]), ["stop"]); assert.deepEqual(lv({sp:"tarpon", qty:2}), ["stop"]);
  assert.deepEqual(lv({sp:"tarpon"}, [c({id:"a", sp:"tarpon", rel:true}), c({id:"b", sp:"tarpon", when:"2027-01-09T07:30"})]), ["warn"]);
});
test("límite diario: 25 en deportiva, 15 en turística; no cuenta liberados, otros días ni la propia captura", () => {
  const L = [c({id:"a", sp:"pargo", qty:14}), c({id:"b", sp:"jurel", qty:30, rel:true}), c({id:"d", sp:"jurel", qty:9, when:"2027-01-09T23:59"}), c({id:"x", sp:"pargo", qty:20})];
  assert.equal(R.keptOn(L, "2027-01-10", "x"), 14); assert.deepEqual(lv({sp:"pargo", qty:1}, L), []); assert.deepEqual(lv({sp:"pargo", qty:6}, L), ["info"]); assert.deepEqual(lv({sp:"pargo", qty:11}, L), ["warn"]);
  assert.match(txt({sp:"pargo", qty:12}, L), /26 de 25.*B\/\. 100/); assert.deepEqual(lv({sp:"pargo", qty:1}, L, "tur"), ["warn"]); assert.match(txt({sp:"pargo", qty:2}, L, "tur"), /16 de 15.*B\/\. 500/);
});
test("dorado: avisa de la veda sólo en julio y agosto", () => { assert.deepEqual(lv({sp:"dorado", when:"2027-07-01T06:00"}), ["warn"]); assert.deepEqual(lv({sp:"dorado"}), []); });
test("reporte: ordena, señala lo que falta y no revela el punto exacto", () => {
  const r = R.reportRows([c({id:"2", sp:"pargo", len:40, lat:7.4567, lon:-80.0123}), c({id:"1", sp:null, spOther:"Pez vela", when:"2027-01-09T06:05", rel:true, lat:null, lon:null})]);
  assert.deepEqual(r.map(x => x.id), ["1","2"]); assert.deepEqual(r[0].miss, ["talla","zona"]); assert.equal(r[0].time, "06:05"); assert.equal(r[0].fate, "Liberado vivo"); assert.deepEqual(r[1].miss, []);
  assert.match(r[1].area, /^Zona de .+ \(7\.5° N, 80\.0° O\)$/); assert.ok(!/7\.45|80\.01/.test(JSON.stringify(r)));
});
