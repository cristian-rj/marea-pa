"use strict";
/* ============================================================
   MAREA PA · datos y conocimiento local
   Zonas, normativa, spots, especies, señuelos y bajos de línea.
   ============================================================ */
/* ============================================================
   1 · GEOGRAFÍA: vertiente Pacífico / Caribe
   Línea divisoria aproximada del istmo (lon -> lat).
   ============================================================ */
const DIVIDE = [
  [-83.10, 8.90], [-82.40, 8.80], [-82.00, 8.76], [-81.20, 8.66],
  [-80.60, 8.68], [-80.00, 8.90], [-79.60, 9.20], [-79.20, 9.25],
  [-78.60, 9.02], [-77.90, 8.86], [-77.10, 8.68]
];
function divideLatAt(lon){
  if(lon <= DIVIDE[0][0]) return DIVIDE[0][1];
  if(lon >= DIVIDE[DIVIDE.length-1][0]) return DIVIDE[DIVIDE.length-1][1];
  for(let i=0;i<DIVIDE.length-1;i++){
    const [x1,y1] = DIVIDE[i], [x2,y2] = DIVIDE[i+1];
    if(lon >= x1 && lon <= x2){
      const t = (lon-x1)/(x2-x1);
      return y1 + t*(y2-y1);
    }
  }
  return 9;
}
function coastOf(lat, lon){ return lat > divideLatAt(lon) ? "caribe" : "pacifico"; }

function pointInPoly(lat, lon, poly){
  let inside = false;
  for(let i=0, j=poly.length-1; i<poly.length; j=i++){
    const yi=poly[i][0], xi=poly[i][1], yj=poly[j][0], xj=poly[j][1];
    if(((yi>lat)!==(yj>lat)) && (lon < (xj-xi)*(lat-yi)/(yj-yi)+xi)) inside=!inside;
  }
  return inside;
}
function haversine(a1,o1,a2,o2){
  const R=6371, rad=Math.PI/180;
  const dLat=(a2-a1)*rad, dLon=(o2-o1)*rad;
  const s=Math.sin(dLat/2)**2 + Math.cos(a1*rad)*Math.cos(a2*rad)*Math.sin(dLon/2)**2;
  return 2*R*Math.asin(Math.sqrt(s));
}

/* ============================================================
   2 · ZONAS REGULADAS (límites APROXIMADOS, sólo orientativos)
   ============================================================ */
const ZONES = [
  {
    id:"canal-pac", level:"stop", name:"Canal de Panamá · canal de navegación (entrada Pacífico)",
    poly:[[8.998,-79.604],[9.002,-79.574],[8.958,-79.556],[8.928,-79.542],[8.892,-79.528],[8.856,-79.516],
          [8.844,-79.534],[8.882,-79.550],[8.918,-79.564],[8.952,-79.580],[8.986,-79.616]],
    text:"Aguas del Canal. La Ley 204 de pesca excluye expresamente las aguas del Canal de su ámbito: aquí manda la ACP y la AMP. Tránsito de buques, prácticos y remolcadores; no es lugar para pescar ni fondear."
  },
  {
    id:"cables-amador", level:"warn", name:"Zona de cables submarinos · Calzada de Amador",
    circle:[8.9210,-79.5175], radius_km:2.6,
    text:"Al este de la Calzada hay cables submarinos con amarre en tierra. En la carta náutica (Admiralty 1401 / PA5CP005) existe zona de exclusión que prohíbe fondear y la pesca de arrastre. Pescar con caña desde la roca no es la actividad prohibida, pero no ancles ni arrastres aquí."
  },
  {
    id:"humedal-bahia", level:"warn", name:"RVS Humedal Bahía de Panamá (sitio Ramsar)",
    poly:[[9.012,-79.478],[9.022,-79.398],[8.992,-79.298],[8.932,-79.178],[8.852,-79.048],[8.762,-78.948],
          [8.698,-78.928],[8.678,-79.002],[8.762,-79.122],[8.842,-79.252],[8.902,-79.362],[8.932,-79.452],[8.952,-79.492]],
    text:"Refugio de Vida Silvestre y humedal Ramsar. La extracción de vida marina está en general restringida, con excepciones para pesca recreativa muy limitada y poco intrusiva. Consulta a MiAmbiente antes de pescar aquí."
  },
  { id:"coiba", level:"warn", name:"PN Coiba / AMP Cordillera de Coiba", circle:[7.45,-81.72], radius_km:58,
    text:"Área protegida con zonificación. La pesca deportiva se permite sólo en las zonas habilitadas y con artes autorizadas (caña y línea). Requiere coordinación con MiAmbiente/ARAP y pago de entrada al parque." },
  { id:"iguana", level:"warn", name:"RVS Isla Iguana", circle:[7.633,-79.995], radius_km:4,
    text:"Refugio de Vida Silvestre. Restricciones de uso y extracción; consulta a MiAmbiente en Pedasí." },
  { id:"taboga", level:"warn", name:"RVS Taboga y Urabá", circle:[8.797,-79.556], radius_km:6.5,
    text:"Refugio de Vida Silvestre con colonia de aves marinas. Hay restricciones de uso; evita zonas de anidación y consulta reglas locales." },
  { id:"portobelo", level:"warn", name:"PN Portobelo", circle:[9.553,-79.657], radius_km:16,
    text:"Parque Nacional marino-costero. Uso regulado por MiAmbiente; verifica zonificación y tarifas." },
  { id:"bastimentos", level:"warn", name:"PN Marino Isla Bastimentos", circle:[9.302,-82.135], radius_km:13,
    text:"Parque Nacional Marino. Extracción restringida en zonas núcleo (Cayos Zapatilla). Consulta a MiAmbiente Bocas." },
  { id:"gchiriqui", level:"warn", name:"PN Marino Golfo de Chiriquí", circle:[7.80,-82.20], radius_km:28,
    text:"Parque Nacional Marino. Zonificación y reglas de uso; verifica con MiAmbiente antes de pescar." }
];

function zonesAt(lat, lon){
  const hits = [];
  for(const z of ZONES){
    if(z.poly && pointInPoly(lat, lon, z.poly)) hits.push(z);
    else if(z.circle && haversine(lat, lon, z.circle[0], z.circle[1]) <= z.radius_km) hits.push(z);
  }
  return hits;
}

/* Reglas nacionales vigentes / próximas */
const NATIONAL_RULES = [
  { level:"warn", h:"Carné obligatorio, también desde la orilla",
    p:"Desde el <b>10 de diciembre de 2026</b>, los mayores de 12 años necesitan carné de pesca deportiva (Decreto Ejecutivo 9 de 2026). Pescar sin él, o vencido, se multa con B/. 50 desde la orilla y B/. 100 en bote. El bote necesita además su propia licencia." },
  { level:"stop", h:"Picudos: captura y liberación obligatoria",
    p:"Marlín, pez vela, pez lanceta y pez espada. <b>Libéralos sin sacarlos del agua</b>: retenerlos, o sacarlos para una foto, se multa con B/. 1,000 a 3,000. Con carnada natural usa anzuelo circular." },
  { level:"stop", h:"Pez gallo y cubera del Caribe: siempre se liberan",
    p:"Retenerlos se multa con B/. 500. Si uno muere, se devuelve al mar y se reporta a ARAP. Del <b>sábalo real</b> sólo puedes retener 1 por bote y día." },
  { level:"stop", h:"Tiburones y rayas: prohibido pescarlos",
    p:"Si cae uno, suéltalo de inmediato, sin sacarlo del todo del agua. Retenerlo se multa con B/. 500." },
  { level:"stop", h:"Tortugas marinas: totalmente protegidas",
    p:"Prohibido capturar, cebar o poner en peligro tortugas. Si engancha una accidentalmente, corta lo más cerca posible del anzuelo y libérala." },
  { level:"info", h:"Vedas de camarón y langosta",
    p:"Panamá aplica vedas reproductivas para camarón y langosta. No afectan la pesca con señuelo, pero sí la recolección; verifica fechas vigentes con ARAP." },
  { level:"warn", h:"Límites diarios y prohibición de venta",
    p:"Puedes retener hasta <b>25 peces por bote y día</b>, o 15 en salida turística. Pasarte se multa con B/. 100 (500 en turística) y decomiso. Vender lo pescado está prohibido: B/. 30 por libra. Conserva los filetes con piel, para que se reconozca la especie." }
];

/* ============================================================
   3 · SPOTS PRE-CARGADOS
   ============================================================ */
const PRESETS = [
  {n:"Calzada de Amador", lat:8.9142, lon:-79.5262},
  {n:"Veracruz", lat:8.8836, lon:-79.6300},
  {n:"Isla Taboga", lat:8.7960, lon:-79.5540},
  {n:"Punta Chame", lat:8.6400, lon:-79.7000},
  {n:"Costa del Este", lat:9.0060, lon:-79.4600},
  {n:"Contadora (Las Perlas)", lat:8.6280, lon:-79.0330},
  {n:"Portobelo", lat:9.5530, lon:-79.6560},
  {n:"Isla Grande", lat:9.6280, lon:-79.5700},
  {n:"Pedasí / Isla Iguana", lat:7.5300, lon:-80.0100},
  {n:"Boca Chica", lat:8.2100, lon:-82.2200},
  {n:"Bocas del Toro", lat:9.3400, lon:-82.2400},
  {n:"Isla Coiba", lat:7.4500, lon:-81.7200}
];

/* ============================================================
   9 · BASE DE CONOCIMIENTO: ESPECIES
   ============================================================ */
const SPECIES = {
  jurel:      {fig:"jack", coast:"pac", n:"Jurel / jurel toro", sci:"Caranx spp.", toothy:false, layer:"media-superficie", tier:"fluoro_h", note:"Caza en manchas; ataca rápido y pelea duro. Busca aguas revueltas y corriente."},
  sierra:     {fig:"mackerel", coast:"pac", n:"Sierra", sci:"Scomberomorus sierra", toothy:true, layer:"media-superficie", tier:"acero", note:"Dientes de tijera. Persigue metal brillante recuperado rápido."},
  picua:      {fig:"barracuda", coast:"ambas", n:"Picúa / barracuda", sci:"Sphyraena spp.", toothy:true, layer:"media-superficie", tier:"acero", note:"Corta monofilamento sin esfuerzo. Ataca señuelos largos y veloces."},
  robalo:     {fig:"snook", coast:"pac", n:"Róbalo", sci:"Centropomus spp.", toothy:false, layer:"estructura-fondo", tier:"fluoro_m", note:"Pegado a piedra, pilotes y desembocaduras. Boca abrasiva."},
  corvina:    {fig:"croaker", coast:"pac", n:"Corvina", sci:"Cynoscion spp.", toothy:false, layer:"fondo", tier:"fluoro_l", note:"Boca blanda y desconfiada: bajo fino y clavada suave."},
  pargo:      {fig:"snapper", coast:"ambas", n:"Pargo / pargo manglero", sci:"Lutjanus spp.", toothy:false, layer:"estructura-fondo", tier:"fluoro_h", note:"Se mete en la piedra al primer tirón. Necesitas abrasión, no finura."},
  cubera:     {fig:"cubera", coast:"pac", n:"Cubera", sci:"Lutjanus novemfasciatus", toothy:false, layer:"estructura-fondo", tier:"fluoro_xh", note:"Bruto y rompedor. Bajo grueso y freno duro desde el primer segundo."},
  macarela:   {fig:"chub", coast:"pac", n:"Macarela / caballa", sci:"Scomber japonicus", toothy:false, layer:"media", tier:"fluoro_l", note:"Excelente carnada viva si la sacas primero."},
  machete:    {fig:"ladyfish", coast:"pac", n:"Machete / chaparra", sci:"Elops affinis", toothy:false, layer:"superficie-media", tier:"fluoro_m", note:"Salta mucho, boca dura; clavadas firmes."},
  aguja:      {fig:"needle", coast:"ambas", n:"Aguja / agujón (marao)", sci:"Strongylura exilis · Tylosurus spp.", toothy:false, layer:"superficie", tier:"fluoro_l", note:"Pico óseo con dientes finos: escupe el anzuelo una y otra vez. El truco es la madeja de nylon deshilachado, que se le enreda en los dientes sin necesidad de clavar. Ojo al manipularlo, el pico hiere."},
  gallo:      {fig:"rooster", coast:"pac", n:"Gallo (roosterfish)", sci:"Nematistius pectoralis", toothy:false, layer:"superficie", tier:"fluoro_h", note:"Caza en la rompiente. Liberación obligatoria."},
  mero:       {fig:"grouper", coast:"ambas", n:"Mero", sci:"Epinephelus spp.", toothy:false, layer:"fondo", tier:"fluoro_xh", note:"Fondo duro y cuevas. Levántalo rápido o lo pierdes."},
  atun:       {fig:"tuna", coast:"pac", n:"Atún aleta amarilla", sci:"Thunnus albacares", toothy:false, layer:"media-superficie", tier:"fluoro_h", note:"Sigue manchas de carnada y aves. Requiere lance largo."},
  bonito:     {fig:"skipjack", coast:"pac", n:"Bonito / barrilete", sci:"Katsuwonus / Euthynnus", toothy:false, layer:"media-superficie", tier:"fluoro_m", note:"Velocísimo, gran carnada para pargo grande."},
  wahoo:      {fig:"wahoo", coast:"pac", n:"Wahoo / peto", sci:"Acanthocybium solandri", toothy:true, layer:"media", tier:"acero", note:"El cortador más eficaz del Pacífico. Sin acero, lo pierdes."},
  dorado:     {fig:"mahi", coast:"pac", n:"Dorado", sci:"Coryphaena hippurus", toothy:false, layer:"superficie", tier:"fluoro_h", note:"Cerca de objetos flotantes y líneas de basura."},
  kingfish:   {fig:"king", coast:"car", n:"Macarela rey (kingfish)", sci:"Scomberomorus cavalla", toothy:true, layer:"media", tier:"acero", note:"Caribe. Corta limpio; siempre con acero."},
  tarpon:     {fig:"tarpon", coast:"car", n:"Sábalo real (tarpon)", sci:"Megalops atlanticus", toothy:false, layer:"superficie-media", tier:"fluoro_h", note:"Caribe y desembocaduras. Boca de lija; salta y desengancha."},
  palometa:   {fig:"permit", coast:"car", n:"Palometa (permit)", sci:"Trachinotus falcatus", toothy:false, layer:"fondo-media", tier:"fluoro_l", note:"Desconfiadísima en agua clara: bajo fino y presentación limpia."},
  jack:       {fig:"jack", coast:"car", n:"Jack crevalle", sci:"Caranx hippos", toothy:false, layer:"superficie-media", tier:"fluoro_h", note:"Caribe. Cacería visible en superficie."},
  snook_car:  {fig:"snook", coast:"car", n:"Róbalo del Caribe", sci:"Centropomus undecimalis", toothy:false, layer:"estructura-fondo", tier:"fluoro_m", note:"Manglar, bocas de río y muelles."}
};

const REGIONS = {
  pac_ciudad: {
    label:"Pacífico · Bahía de Panamá (ciudad)",
    core:["jurel","sierra","corvina","pargo","robalo","macarela","picua","machete","aguja"],
    bonus:["gallo"],
    note:"Agua con carga de sedimento y plancton, marea enorme y corriente fuerte por la boca del Canal. Domina el pez de fondo y estructura, con caza de superficie al amanecer."
  },
  pac_islas: {
    label:"Pacífico · islas y bajos",
    core:["pargo","cubera","jurel","atun","bonito","sierra","gallo","mero","aguja"],
    bonus:["dorado","wahoo"],
    note:"Agua más limpia sobre bajos rocosos y puntas de isla. Pez más grande y más rápido: sube el bajo de línea."
  },
  pac_oeste: {
    label:"Pacífico occidental (Chiriquí / Veraguas)",
    core:["pargo","cubera","gallo","jurel","mero","sierra","atun","aguja"],
    bonus:["dorado","wahoo"],
    note:"Estructura rocosa, manglar y bajos productivos. Zona de pez trofeo."
  },
  caribe: {
    label:"Caribe",
    core:["picua","jack","pargo","kingfish","tarpon","snook_car","mero","aguja"],
    bonus:["palometa"],
    note:"Marea mucho menor (decímetros, no metros): aquí manda el viento, el oleaje y la luz, no el cambio de marea."
  }
};

function regionOf(lat, lon){
  const coast = coastOf(lat, lon);
  if(coast === "caribe") return {key:"caribe", ...REGIONS.caribe, coast};
  if(lon < -80.8) return {key:"pac_oeste", ...REGIONS.pac_oeste, coast};
  // Bahía de Panamá / ciudad: cerca de la costa continental entre -80.4 y -78.6
  const nearCity = haversine(lat, lon, 8.95, -79.52) < 55;
  if(nearCity) return {key:"pac_ciudad", ...REGIONS.pac_ciudad, coast};
  return {key:"pac_islas", ...REGIONS.pac_islas, coast};
}

/* ============================================================
   10 · BASE DE CONOCIMIENTO: SEÑUELOS
   ============================================================ */
const LURE_ICONS = {
  jig:`<svg viewBox="0 0 120 44"><path d="M18 22 Q60 8 100 22 Q60 36 18 22Z" fill="#bfe6f5"/><path d="M18 22 Q60 36 100 22 Q70 26 18 22Z" fill="#2a9d8f" opacity=".8"/><circle cx="30" cy="21" r="4" fill="#fff"/><circle cx="30" cy="21" r="2" fill="#062"/><path d="M100 22l14-6m-14 6l14 6" stroke="#cdd7df" stroke-width="3" fill="none"/></svg>`,
  spoon:`<svg viewBox="0 0 120 44"><ellipse cx="55" cy="22" rx="36" ry="12" fill="#ffd35a" stroke="#b8860b" stroke-width="2"/><ellipse cx="44" cy="18" rx="13" ry="5" fill="#fff" opacity=".45"/><circle cx="21" cy="22" r="3.5" fill="none" stroke="#8a6508" stroke-width="2"/><path d="M92 22q10-2 16-8-2 8-9 12 8-1 15 5" fill="none" stroke="#cdd7df" stroke-width="3"/></svg>`,
  minnow:`<svg viewBox="0 0 120 44"><path d="M26 22 12 19l4 8z" fill="#cfe8f5"/><ellipse cx="66" cy="22" rx="42" ry="10" fill="#dfeefb"/><path d="M24 22a42 10 0 0 1 84 0z" fill="#2f7fb8"/><circle cx="36" cy="21" r="4" fill="#ffd35a"/><circle cx="36" cy="21" r="2" fill="#111"/><path d="M108 22l10-5m-10 5l10 5" stroke="#cdd7df" stroke-width="2.5" fill="none"/></svg>`,
  crank:`<svg viewBox="0 0 120 44"><path d="M30 23 8 14l10 14z" fill="#cfe8f5"/><ellipse cx="66" cy="22" rx="36" ry="14" fill="#8be34a"/><path d="M30 22a36 14 0 0 0 72 0z" fill="#39b34a" opacity=".75"/><circle cx="40" cy="20" r="4.5" fill="#fff"/><circle cx="40" cy="20" r="2.2" fill="#111"/><g stroke="#f2ecdd" stroke-width="1.5"><path d="M102 22l14-5M102 22h15M102 22l14 5"/></g></svg>`,
  popper:`<svg viewBox="0 0 120 44"><path d="M22 12h10l-2 20H22z" fill="#cfe8f5"/><ellipse cx="66" cy="22" rx="38" ry="12" fill="#f2ecdd"/><path d="M28 22a38 12 0 0 1 76 0z" fill="#e0453c"/><circle cx="40" cy="20" r="4" fill="#fff"/><circle cx="40" cy="20" r="2" fill="#111"/><path d="M104 22l12-5m-12 5l12 5" stroke="#cdd7df" stroke-width="2.5" fill="none"/><path d="M24 8q6-4 12-2" stroke="#9fd0ff" stroke-width="2" fill="none"/></svg>`,
  stick:`<svg viewBox="0 0 120 44"><ellipse cx="62" cy="22" rx="46" ry="8" fill="#e8f3fb"/><path d="M16 22a46 8 0 0 1 92 0z" fill="#3f7fbf"/><circle cx="30" cy="21" r="3.5" fill="#ffd35a"/><circle cx="30" cy="21" r="1.8" fill="#111"/><path d="M108 22l10-4m-10 4l10 4" stroke="#cdd7df" stroke-width="2.5" fill="none"/></svg>`,
  paddle:`<svg viewBox="0 0 120 44"><circle cx="24" cy="22" r="9" fill="#8fa6b5"/><circle cx="21" cy="19" r="2.5" fill="#052"/><path d="M32 22Q66 8 96 17q12 3 12 11-16 5-42 5-26 0-34-8z" fill="#2b56b8"/><path d="M32 22Q66 10 96 17q-24 6-64 5z" fill="#7fb4e6" opacity=".7"/><path d="M108 17q10 5 8 14-8-2-11-8z" fill="#3f6fd6"/></svg>`,
  shad:`<svg viewBox="0 0 120 44"><circle cx="22" cy="22" r="7" fill="#8fa6b5"/><path d="M28 22q34-11 62-4 14 4 16 4-14 6-40 7-26 1-38-7z" fill="#c9dbe6" opacity=".92"/><path d="M106 22q8 4 8 10-6-2-9-6z" fill="#b3c9d6"/></svg>`,
  rope:`<svg viewBox="0 0 120 44"><circle cx="26" cy="22" r="6" fill="#8fa6b5"/><g stroke="#f2ecdd" stroke-width="1.6" opacity=".95"><path d="M34 22q22-6 44-9M34 22q24-2 46-1M34 22q22 4 44 9M34 22q20 8 40 15M34 22q20-10 38-16"/></g><g stroke="#cfe0e8" stroke-width="1.2" opacity=".7"><path d="M60 14q16-3 30-6M60 26q16 4 30 8"/></g></svg>`,
  bucktail:`<svg viewBox="0 0 120 44"><circle cx="30" cy="22" r="11" fill="#f2ecdd"/><circle cx="26" cy="18" r="3" fill="#111"/><g stroke="#f2ecdd" stroke-width="2.4" opacity=".9"><path d="M40 20q26 2 46-6M40 22q28 2 50 0M40 24q26 4 46 8"/></g><path d="M34 32l-4 8" stroke="#c0392b" stroke-width="2.5" fill="none"/></svg>`
};

const LURES = {
  jig:{ n:"Jig metálico 20–60 g", ico:"jig", anim:"jig", bait:"jig", label:"Tirón seco + caída en flutter",
    tech:"Lanza lejos, cuenta segundos de hundida para fijar profundidad, tirón seco hacia arriba y déjalo caer en flutter. La picada casi siempre llega en la caída.",
    vid:"shore jigging desde orilla tecnica pesca metal jig" },
  spoon:{ n:"Cuchara oscilante", ico:"spoon", anim:"flutter", bait:"spoon", label:"Cae aleteando + recupera",
    tech:"Lánzala lejos, déjala bajar aleteando y recupera rápido y constante. Tirones de caña para que coletee.",
    vid:"cuchara oscilante spoon pesca tecnica sierra jurel" },
  popper:{ n:"Popper", ico:"popper", anim:"pop", bait:"popper", label:"Pops secos + pausa",
    tech:"Tirones secos de caña con la puntera abajo para que 'escupa' agua; dos o tres pops y pausa. Ataque explosivo.",
    vid:"popper pesca superficie tecnica popping desde orilla" },
  stick:{ n:"Stickbait de superficie", ico:"stick", anim:"walk", bait:"stick", label:"Walk the dog (zigzag)",
    tech:"Recuperación en zigzag (walk the dog) con la caña baja y ritmo constante. Ideal con mar plano y pez cazando arriba.",
    vid:"stickbait walk the dog pesca superficie tecnica" },
  minnow:{ n:"Minnow / jerkbait somero", ico:"minnow", anim:"jerkpause", bait:"minnow", label:"Jerk & pause",
    tech:"2–3 tirones cortos y pausa de 1–2 s. Si suspende, alarga la pausa: ahí golpean.",
    vid:"jerkbait minnow jerk and pause tecnica pesca" },
  crank:{ n:"Crank profundo (labio largo)", ico:"crank", anim:"deepcrank", bait:"crank", label:"Bucea + rebota en el fondo",
    tech:"Recupera constante para que baje y hazlo rebotar contra fondo o piedra: la desviación dispara el ataque.",
    vid:"crankbait deep diving deflection bottom contact tecnica" },
  paddle:{ n:"Vinilo paddle + cabeza plomada", ico:"paddle", anim:"swim", bait:"paddle", label:"Lineal al fondo · cola paleando",
    tech:"Recuperación lineal cerca del fondo para que la cola palee, alternando con lift & drop. Sube el plomo si la corriente te levanta el señuelo.",
    vid:"paddle tail swimbait jighead lift and drop pesca" },
  shad:{ n:"Jerk shad (vinilo sin acción propia)", ico:"shad", anim:"erratic", bait:"shad", label:"Tirones irregulares + pausa larga",
    tech:"Tú le das la vida: tirones irregulares con pausas largas. Imbatible en agua clara y pez desconfiado.",
    vid:"soft jerkbait fluke twitch tecnica pesca agua clara" },
  rope:{ n:"Madeja de nylon (rope lure)", ico:"rope", anim:"skitter", bait:"rope", label:"Superficie rápida · sin clavada",
    tech:"Un manojo de nylon deshilachado de 4–5 cm, sin anzuelo, arrastrado rápido por superficie. Los dientes del agujón se enredan en las fibras y queda sujeto solo. Es la forma fiable de sacarlos: con anzuelo convencional fallas nueve de cada diez.",
    vid:"rope lure needlefish agujon pesca sin anzuelo madeja nylon" },
  bucktail:{ n:"Bucktail / jig de pluma", ico:"bucktail", anim:"hop", bait:"bucktail", label:"Saltos cortos por el fondo",
    tech:"Saltos cortos por el fondo o recuperación lenta a media agua. El pelo respira en la pausa y provoca al pez apático.",
    vid:"bucktail jig tecnica pesca fondo saltos" }
};

const COLOR_SETS = {
  turbia:[["Chartreuse","#c8f000"],["Naranja fuego","#ff6a1e"],["Blanco perla","#f4f1e8"],["Negro sólido","#1b1b1b"]],
  semiclara:[["Chartreuse-blanco","#d9f36b"],["Dorado","#e8b93c"],["Sardina azul-plata","#8fc4e8"],["Rosado UV","#ff7fb0"]],
  clara:[["Sardina azul-plata","#8fc4e8"],["Verde oliva","#6d8c4a"],["Translúcido ahumado","#b9c6cd"],["Blanco perla","#f4f1e8"]]
};
const LEADER_TIERS = {
  acero:    {order:1, n:"Cable de acero 30–50 lb", toothy:true,
             why:"Único bajo fiable contra dientes de tijera. Tramo corto de 25–30 cm: lo justo para que no alcancen el nudo, sin matar la acción del señuelo."},
  fluoro_xh:{order:2, n:"Fluorocarbono 100–130 lb", toothy:false,
             why:"Para pez que se mete en la piedra al primer tirón. Aquí no buscas discreción, buscas que no te corte la roca."},
  fluoro_h: {order:3, n:"Fluorocarbono 60–100 lb", toothy:false,
             why:"El caballo de batalla de la costa panameña: aguanta abrasión y dientes ocasionales sin espantar como el alambre."},
  fluoro_m: {order:4, n:"Fluorocarbono 40–60 lb", toothy:false,
             why:"Equilibrio entre resistencia al roce y presentación natural. Estructura media, pilotes y bocas de río."},
  fluoro_l: {order:5, n:"Fluorocarbono 20–35 lb", toothy:false,
             why:"Para pez desconfiado y de boca blanda en agua clara. Baja el freno y clava suave."}
};
