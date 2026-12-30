"use strict";
/* ============================================================
   MAREA PA · mapa y capas meteorológicas
   ============================================================ */
const PANAMA_CENTER = [8.45, -80.1];
const WXMAP = {map:null, ok:false, marker:null, layer:null, t:0, frames:null, playing:null, measure:null};

/* Rampas secuenciales: un tono por capa, siempre de oscuro a claro. [valor, r, g, b] */
const LAYERS = {
  wind:   {label:"Viento", ic:"wind", src:"wx", v:"wind_speed_10m", dir:"wind_direction_10m", from:true, flow:1, unit:()=>U.windU(), fmt:v=>Math.round(U.windV(v)),
           ramp:[[0,8,40,52],[10,14,78,88],[20,32,130,130],[32,84,190,176],[48,176,232,216],[70,250,255,250]], ticks:[0,15,30,45,60]},
  wave:   {label:"Olas", ic:"waves", src:"sea", v:"wave_height", dir:"wave_direction", from:true, flow:.55, unit:()=>U.hU(), fmt:v=>U.hV(v).toFixed(1),
           ramp:[[0,14,28,66],[.6,32,54,120],[1.2,64,88,178],[2,124,138,226],[3,190,194,250],[4.5,244,244,255]], ticks:[0,1,2,3,4]},
  sst:    {label:"Temp. del agua", ic:"temp", src:"sea", v:"sea_surface_temperature", unit:()=>U.tempU(), fmt:v=>U.tempV(v).toFixed(PREFS.temp==="f"?0:1),
           ramp:[[20,52,16,38],[23,110,32,44],[25.5,170,58,40],[27.5,218,104,40],[29,246,166,62],[31.5,255,236,170]], ticks:[20,23,26,29,31]},
  current:{label:"Corriente", ic:"current", src:"cur", v:"ocean_current_velocity", dir:"ocean_current_direction", from:false, flow:9, unit:()=>U.windU(), fmt:v=>U.windV(v).toFixed(1),
           ramp:[[0,8,40,46],[.6,12,74,66],[1.5,28,120,88],[3,82,176,110],[5,168,224,138],[8,240,252,206]], ticks:[0,1,3,5,8]},
  rain:   {label:"Lluvia", ic:"rain", src:"wx", v:"precipitation", unit:()=>"mm/h", fmt:v=>v.toFixed(1), clear:.1,
           ramp:[[0,14,52,92],[1,24,92,150],[3,52,138,206],[8,120,188,240],[20,214,238,255]], ticks:[0,1,3,8,20]}
};
if(!OPEN_METEO) delete LAYERS.current;               // NOAA no publica la corriente superficial en un formato ligero
const GRID = {lat0:6.4, lat1:10.6, lon0:-83.6, lon1:-76.8, step:.6};
GRID.nx = Math.floor((GRID.lon1-GRID.lon0)/GRID.step+1.0001); GRID.ny = Math.floor((GRID.lat1-GRID.lat0)/GRID.step+1.0001);
GRID.lon1 = GRID.lon0+(GRID.nx-1)*GRID.step; GRID.lat1 = GRID.lat0+(GRID.ny-1)*GRID.step;

function rampColor(ramp, v){
  if(v <= ramp[0][0]) return ramp[0].slice(1);
  for(let i=1;i<ramp.length;i++) if(v <= ramp[i][0]){
    const a = ramp[i-1], b = ramp[i], f = (v-a[0])/(b[0]-a[0]);
    return [a[1]+(b[1]-a[1])*f, a[2]+(b[2]-a[2])*f, a[3]+(b[3]-a[3])*f];
  }
  return ramp[ramp.length-1].slice(1);
}

const OM_GRID = {...GRID};                           // malla de las consultas a Open-Meteo; la de NOAA viene en su archivo

/* ---------- Datos de la malla (≈25 km útiles, 4 días por hora) ---------- */
const gridLoads = {};
function loadGrid(src){
  return gridLoads[src] || (gridLoads[src] = (async () => {
    if(src !== "cur"){ const D = await loadNoaa(); if(D) return noaaGrid(D, src, nowPA()); }
    if(!OPEN_METEO) throw new NetError("red", "El pronóstico no está disponible ahora mismo.");
    const id = "g2:"+src, old = await DB.get("cache", id);
    if(old && Date.now()-old.at < 3*HOUR) return old;
    const pts = [];
    for(let j=0;j<OM_GRID.ny;j++) for(let i=0;i<OM_GRID.nx;i++) pts.push({lat:OM_GRID.lat0+j*OM_GRID.step, lon:OM_GRID.lon0+i*OM_GRID.step});
    const vars = src === "wx" ? ["wind_speed_10m","wind_direction_10m","precipitation"]
      : src === "cur" ? ["ocean_current_velocity","ocean_current_direction"] : ["wave_height","wave_direction","sea_surface_temperature"];
    try{
      const r = asArray(await jget((src==="wx"?API.weather:API.marine)+"?"+new URLSearchParams({...coordsParam(pts), hourly:vars.join(","),
        timezone:TZ, forecast_days:"4", ...(src!=="wx" ? {cell_selection:"sea"} : {})}), 40000));
      const g = {id, at:Date.now(), grid:OM_GRID, time:r[0].hourly.time, v:{}};
      for(const k of vars) g.v[k] = r.map(p => p.hourly[k] || []);
      DB.put("cache", g);
      return g;
    }catch(e){ if(old && Date.now()-old.at < 3*24*HOUR) return old; throw e; }
  })().catch(e => { delete gridLoads[src]; throw e; }));
}

/* Un instante de una capa: valor y componentes u/v en cada nodo, sin huecos */
function frameOf(L_, g, t){
  const n = GRID.nx*GRID.ny, i0 = Math.floor(t), f = t-i0, val = new Float32Array(n), u = new Float32Array(n), w = new Float32Array(n), bad = [];
  const at = (k,p) => { const a = g.v[k][p][i0], b = g.v[k][p][Math.min(i0+1, g.time.length-1)]; return a == null ? b : b == null ? a : a+(b-a)*f; };
  for(let p=0;p<n;p++){
    const v = at(L_.v, p);
    if(v == null){ bad.push(p); val[p] = NaN; continue; }
    val[p] = v;
    if(L_.dir){ const d = g.v[L_.dir][p][i0]; if(d != null){ const a = (d+(L_.from?180:0))*RAD; u[p] = v*Math.sin(a); w[p] = v*Math.cos(a); } }
  }
  for(let pass=0; bad.length && pass<12; pass++) for(let q=bad.length-1;q>=0;q--){    // vecinos → huecos
    const p = bad[q], x = p%GRID.nx, y = (p/GRID.nx)|0; let s=0,su=0,sw=0,c=0;
    for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){ const X=x+dx,Y=y+dy; if(X<0||Y<0||X>=GRID.nx||Y>=GRID.ny) continue;
      const r = Y*GRID.nx+X; if(!Number.isNaN(val[r])){ s+=val[r]; su+=u[r]; sw+=w[r]; c++; } }
    if(c){ val[p]=s/c; u[p]=su/c; w[p]=sw/c; bad.splice(q,1); }
  }
  return {val, u, w};
}
function sample(arr, lat, lon){
  const x = (lon-GRID.lon0)/GRID.step, y = (lat-GRID.lat0)/GRID.step;
  if(x < 0 || y < 0 || x > GRID.nx-1 || y > GRID.ny-1) return NaN;
  const i = Math.min(GRID.nx-2, x|0), j = Math.min(GRID.ny-2, y|0), fx = x-i, fy = y-j, k = j*GRID.nx+i;
  return (arr[k]*(1-fx)+arr[k+1]*fx)*(1-fy) + (arr[k+GRID.nx]*(1-fx)+arr[k+GRID.nx+1]*fx)*fy;
}
const mercY = lat => Math.log(Math.tan(Math.PI/4+lat*RAD/2));
const invMercY = y => (2*Math.atan(Math.exp(y))-Math.PI/2)/RAD;

/* ---------- Capa de color, recortada a la costa ---------- */
let HeatLayer, FlowLayer;
function defineLayers(){
  HeatLayer = L.ImageOverlay.extend({
    _initImage(){
      const c = this._image = L.DomUtil.create("canvas", "leaflet-image-layer"+(this._zoomAnimated ? " leaflet-zoom-animated" : ""));
      c.width = 1360; c.height = Math.round(1360*(mercY(GRID.lat1)-mercY(GRID.lat0))/((GRID.lon1-GRID.lon0)*RAD));
      c.style.pointerEvents = "none";
    },
    paint(def, fr){
      const c = this._image, x = c.getContext("2d"), w = 170, h = Math.round(w*c.height/c.width);
      const s = this._small = this._small || document.createElement("canvas"); s.width = w; s.height = h;
      const sx = s.getContext("2d"), im = sx.createImageData(w,h), y1 = mercY(GRID.lat1), y0 = mercY(GRID.lat0);
      for(let j=0;j<h;j++){
        const lat = invMercY(y1-(j+.5)/h*(y1-y0));
        for(let i=0;i<w;i++){
          const v = sample(fr.val, lat, GRID.lon0+(i+.5)/w*(GRID.lon1-GRID.lon0)), k = (j*w+i)*4;
          if(Number.isNaN(v)) continue;
          const col = rampColor(def.ramp, v);
          im.data[k]=col[0]; im.data[k+1]=col[1]; im.data[k+2]=col[2];
          const edge = Math.min(i, j, w-1-i, h-1-j)/12;                          // borde difuminado
          im.data[k+3] = 225*clamp(edge,0,1)*(def.clear ? clamp((v-def.clear)/.5,0,1) : 1);
        }
      }
      sx.putImageData(im,0,0);
      x.clearRect(0,0,c.width,c.height); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = "high"; x.drawImage(s,0,0,c.width,c.height);
      if(def.src === "sea"){                                                       // las capas del mar no pintan tierra
        const X = lon => (lon-GRID.lon0)/(GRID.lon1-GRID.lon0)*c.width, Y = lat => (y1-mercY(lat))/(y1-y0)*c.height;
        x.globalCompositeOperation = "destination-out"; x.beginPath();
        for(const p of LAND.PA.concat(LAND.XX)){ p.forEach((q,i) => i ? x.lineTo(X(q[1]),Y(q[0])) : x.moveTo(X(q[1]),Y(q[0]))); x.closePath(); }
        x.fill(); x.globalCompositeOperation = "source-over";
      }
    }
  });

  /* ---------- Partículas ---------- */
  FlowLayer = L.Layer.extend({
    onAdd(map){
      this._map = map; this._c = L.DomUtil.create("canvas", "flow", map.getPane("flow"));
      map.on("moveend resize", this._reset, this); map.on("movestart zoomstart", this._hide, this);
      this._vis = () => document.hidden ? this._stop() : this._reset();
      document.addEventListener("visibilitychange", this._vis); this._reset();
    },
    onRemove(map){ map.off("moveend resize", this._reset, this); map.off("movestart zoomstart", this._hide, this);
      document.removeEventListener("visibilitychange", this._vis); this._stop(); this._c.remove(); },
    set(def, fr){ this._def = def; this._fr = fr; if(this._static) this._reset(); },
    _hide(){ this._stop(); this._c.style.opacity = 0; },
    _stop(){ cancelAnimationFrame(this._raf); this._raf = 0; },
    _reset(){
      this._stop();
      const m = this._map, sz = m.getSize(), c = this._c, dpr = Math.min(2, devicePixelRatio||1);
      c.width = sz.x*dpr; c.height = sz.y*dpr; c.style.width = sz.x+"px"; c.style.height = sz.y+"px"; c.style.opacity = 1;
      L.DomUtil.setPosition(c, m.containerPointToLayerPoint([0,0]));
      this._x = c.getContext("2d"); this._x.scale(dpr,dpr);
      const b = m.getBounds(); this._b = {w:b.getWest(), e:b.getEast(), n:mercY(b.getNorth()), s:mercY(b.getSouth()), W:sz.x, H:sz.y};
      const X = lon => (lon-this._b.w)/(this._b.e-this._b.w)*sz.x, Y = lat => (this._b.n-mercY(lat))/(this._b.n-this._b.s)*sz.y;
      this._land = new Path2D();                                                    // las capas del mar no fluyen sobre tierra
      for(const p of LAND.PA.concat(LAND.XX)){ p.forEach((q,i) => i ? this._land.lineTo(X(q[1]),Y(q[0])) : this._land.moveTo(X(q[1]),Y(q[0]))); this._land.closePath(); }
      this._static = matchMedia("(prefers-reduced-motion: reduce)").matches;
      this._p = [...Array(clamp(Math.round(sz.x*sz.y/520), 260, 1700))].map(() => this._spawn({}));
      if(this._static) this._arrows(); else { this._last = 0; this._raf = requestAnimationFrame(t => this._tick(t)); }
    },
    _spawn(p){ p.x = Math.random()*this._b.W; p.y = Math.random()*this._b.H; p.a = Math.random()*90|0; return p; },
    _vec(x,y){ const b = this._b, lon = b.w+(b.e-b.w)*x/b.W, lat = invMercY(b.n-(b.n-b.s)*y/b.H);
      return [sample(this._fr.u,lat,lon), sample(this._fr.w,lat,lon)]; },
    _tick(t){
      this._raf = requestAnimationFrame(q => this._tick(q));
      if(!this._fr || t-this._last < 30) return; this._last = t;
      const x = this._x, b = this._b, k = .075*this._def.flow*(this._def.v==="wave_height"?14:1);
      x.globalCompositeOperation = "destination-in"; x.fillStyle = "rgba(0,0,0,.92)"; x.fillRect(0,0,b.W,b.H);
      x.globalCompositeOperation = "source-over"; x.strokeStyle = "rgba(240,255,252,.62)"; x.lineWidth = 1.15; x.beginPath();
      for(const p of this._p){
        const [u,v] = this._vec(p.x,p.y);
        if(p.a++ > 95 || Number.isNaN(u) || p.x<0 || p.y<0 || p.x>b.W || p.y>b.H){ this._spawn(p); p.a = 0; continue; }
        const nx = p.x+u*k, ny = p.y-v*k; x.moveTo(p.x,p.y); x.lineTo(nx,ny); p.x = nx; p.y = ny;
      }
      x.stroke(); this._mask();
    },
    _mask(){ if(this._def.src === "wx") return; const x = this._x; x.globalCompositeOperation = "destination-out"; x.fillStyle = "#000"; x.fill(this._land); x.globalCompositeOperation = "source-over"; },
    _arrows(){                                                                       // alternativa sin movimiento
      if(!this._fr) return; const x = this._x, b = this._b; x.strokeStyle = "rgba(240,255,252,.75)"; x.lineWidth = 1.4;
      for(let py=30;py<b.H;py+=54) for(let px=30;px<b.W;px+=54){ const [u,v] = this._vec(px,py), m = Math.hypot(u,v); if(!m) continue;
        const ux=u/m*10, uy=-v/m*10; x.beginPath(); x.moveTo(px-ux,py-uy); x.lineTo(px+ux,py+uy);
        x.lineTo(px+ux*.3-uy*.45,py+uy*.3+ux*.45); x.moveTo(px+ux,py+uy); x.lineTo(px+ux*.3+uy*.45,py+uy*.3-ux*.45); x.stroke(); }
      this._mask();
    }
  });
}

/* ---------- Inicio ---------- */
function initMap(onPick){
  if(typeof L === "undefined"){
    document.getElementById("map").innerHTML = '<div class="mapfail">No se pudo cargar el mapa. Usa el buscador o la lista de spots: el pronóstico funciona igual.</div>'; return;
  }
  defineLayers(); WXMAP.ok = true;
  const map = WXMAP.map = L.map("map", {zoomControl:false, minZoom:6, zoomSnap:.5, maxBounds:[[-5,-94],[21,-66]], maxBoundsViscosity:.8, attributionControl:false}).setView(PANAMA_CENTER, innerWidth < 900 ? 7 : 8);
  L.control.attribution({position:"bottomleft", prefix:false}).addTo(map);
  if(innerWidth >= 900) L.control.zoom({position:"topleft", zoomInTitle:"Acercar", zoomOutTitle:"Alejar"}).addTo(map);
  for(const [n,z] of [["coast",150],["heat",250],["flow",260],["zones",350]]){ map.createPane(n).style.zIndex = z; }
  map.getPane("heat").style.pointerEvents = map.getPane("flow").style.pointerEvents = map.getPane("coast").style.pointerEvents = "none";

  // Contorno propio debajo de las teselas: el mapa sigue siendo legible sin conexión
  const rend = L.canvas({pane:"coast", padding:.4});
  L.polygon(LAND.XX.map(p => [p]), {pane:"coast", renderer:rend, stroke:true, color:"#1c4a5a", weight:1, fillColor:"#0d2f3b", fillOpacity:1, interactive:false}).addTo(map);
  L.polygon(LAND.PA.map(p => [p]), {pane:"coast", renderer:rend, stroke:true, color:"#3d8a92", weight:1.2, fillColor:"#134352", fillOpacity:1, interactive:false}).addTo(map);

  const osm = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';
  const esri = "https://server.arcgisonline.com/ArcGIS/rest/services/";
  WXMAP.bases = {
    oscuro:   L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {maxZoom:19, attribution:osm, className:"tiles-dark"}),
    nautico:  L.tileLayer(esri+"Ocean/World_Ocean_Base/MapServer/tile/{z}/{y}/{x}", {maxZoom:19, maxNativeZoom:10, attribution:"Relieve marino &copy; Esri, GEBCO, NOAA"}),
    satelite: L.tileLayer(esri+"World_Imagery/MapServer/tile/{z}/{y}/{x}", {maxZoom:19, maxNativeZoom:18, attribution:"Imágenes &copy; Esri, Maxar"})
  };
  WXMAP.seamarks = L.tileLayer("https://tiles.openseamap.org/seamark/{z}/{x}/{y}.png", {maxZoom:18, minZoom:9, attribution:'Balizas &copy; <a href="https://www.openseamap.org">OpenSeaMap</a>'});
  setBase(PREFS.base);

  WXMAP.zones = L.layerGroup();
  for(const z of ZONES){
    const color = z.level === "stop" ? "#ff6f5c" : "#ffb03a", st = {pane:"zones", color, weight:1.4, fillColor:color, fillOpacity:.1, dashArray:"5 5"};
    const s = z.poly ? L.polygon(z.poly, st) : L.circle(z.circle, {...st, radius:z.radius_km*1000});
    s.bindTooltip(esc(z.name)+"<br><small>Límite aproximado, sólo orientativo</small>", {sticky:true, className:"tip"}); s.addTo(WXMAP.zones);
  }
  WXMAP.spots = L.layerGroup().addTo(map); WXMAP.fish = L.layerGroup();
  syncOverlays();
  map.on("click", e => WXMAP.measure ? addMeasure(e.latlng) : onPick(e.latlng.lat, e.latlng.lng));
  map.on("zoomend", () => map.getContainer().classList.toggle("far", map.getZoom() < 8)); map.fire("zoomend");
}
function setBase(k){
  if(!WXMAP.bases[k]) k = "oscuro";
  for(const n in WXMAP.bases) n === k ? WXMAP.bases[n].addTo(WXMAP.map) : WXMAP.map.removeLayer(WXMAP.bases[n]);
  PREFS.base = k; savePrefs();
}
function syncOverlays(){
  const on = (l,v) => v ? l.addTo(WXMAP.map) : WXMAP.map.removeLayer(l);
  on(WXMAP.zones, PREFS.zones); on(WXMAP.seamarks, PREFS.marks); on(WXMAP.fish, PREFS.catches);
}
function drawSpots(onPick){
  if(!WXMAP.ok) return; WXMAP.spots.clearLayers();
  const add = (s, cls) => L.marker([s.lat,s.lon], {icon:L.divIcon({className:"spot-ic "+cls, iconSize:[14,14], html:"<i></i><span>"+esc(s.n)+"</span>"}), title:s.n, alt:s.n})
    .on("click", () => WXMAP.measure ? addMeasure(L.latLng(s.lat,s.lon)) : onPick(s.lat,s.lon,s.n)).addTo(WXMAP.spots);
  PRESETS.filter(p => savedIndex(p.lat,p.lon) < 0).forEach(s => add(s, /Amador|Contadora|Portobelo|Pedas|Boca|Coiba/.test(s.n) ? "maj" : "")); savedSpots.forEach(s => add(s,"saved"));
}
function drawCatches(list, onOpen){
  if(!WXMAP.ok) return; WXMAP.fish.clearLayers();
  for(const c of list) if(Number.isFinite(c.lat) && Number.isFinite(c.lon))
    L.marker([c.lat,c.lon], {icon:L.divIcon({className:"catch-ic", iconSize:[28,28], html:icon("fish")}), alt:"Captura: "+c.spName}).on("click", () => onOpen(c.id)).addTo(WXMAP.fish);
}
function setMarker(lat, lon, offset){
  if(!WXMAP.ok) return; const map = WXMAP.map;
  if(WXMAP.marker) map.removeLayer(WXMAP.marker);
  WXMAP.marker = L.marker([lat,lon], {icon:L.divIcon({className:"pin", iconSize:[30,30], html:"<i></i>"}), interactive:false, zIndexOffset:900}).addTo(map);
  const z = Math.max(map.getZoom(), 9), p = map.project([lat,lon], z).add([0, offset||0]);      // offset: alto tapado por la hoja en móvil
  map.setView(map.unproject(p, z), z, {animate:true});
}

/* ---------- Capas activas y línea de tiempo ---------- */
async function setLayer(k){
  stopPlay();
  if(WXMAP.heat){ WXMAP.map.removeLayer(WXMAP.heat); WXMAP.heat = null; }
  if(WXMAP.flow){ WXMAP.map.removeLayer(WXMAP.flow); WXMAP.flow = null; }
  WXMAP.layer = null; WXMAP.want = k;
  if(!k || !WXMAP.ok) return null;
  const def = LAYERS[k], g = await loadGrid(def.src);
  if(WXMAP.want !== k) return null;                                   // cambió de capa mientras cargaba
  WXMAP.layer = k; WXMAP.g = g; Object.assign(GRID, g.grid);
  WXMAP.heat = new HeatLayer("", [[GRID.lat0,GRID.lon0],[GRID.lat1,GRID.lon1]], {pane:"heat", opacity:.8, interactive:false}).addTo(WXMAP.map);
  if(def.dir) WXMAP.flow = new FlowLayer().addTo(WXMAP.map);
  const now = nowPA(), t = (now-parseLocal(g.time[0]))/HOUR;
  setTime(clamp(WXMAP.t && WXMAP.t < g.time.length-1 ? WXMAP.t : t, 0, g.time.length-1));
  return g;
}
function setTime(t){
  WXMAP.t = t; if(!WXMAP.layer) return;
  const def = LAYERS[WXMAP.layer]; WXMAP.fr = frameOf(def, WXMAP.g, t);
  WXMAP.heat.paint(def, WXMAP.fr); if(WXMAP.flow) WXMAP.flow.set(def, WXMAP.fr);
}
const layerTime = () => new Date(+parseLocal(WXMAP.g.time[0]) + WXMAP.t*HOUR);
function stopPlay(){ clearInterval(WXMAP.playing); WXMAP.playing = null; }

/* ---------- Medir distancia ---------- */
function startMeasure(on){
  if(WXMAP.mLayer){ WXMAP.map.removeLayer(WXMAP.mLayer); WXMAP.mLayer = null; }
  WXMAP.measure = on ? [] : null;
  if(on) WXMAP.mLayer = L.layerGroup().addTo(WXMAP.map);
  WXMAP.map.getContainer().classList.toggle("measuring", !!on); renderMeasure();
}
function addMeasure(ll){ WXMAP.measure.push(ll); renderMeasure(); }
function measureStats(){
  const p = WXMAP.measure || []; let km = 0;
  for(let i=1;i<p.length;i++) km += haversine(p[i-1].lat,p[i-1].lng,p[i].lat,p[i].lng);
  const n = p.length, brg = n > 1 ? bearing(p[n-2].lat,p[n-2].lng,p[n-1].lat,p[n-1].lng) : null;
  return {n, km, nm:km*KM_NM, brg, eta:km*KM_NM/PREFS.boat*HOUR};
}
function renderMeasure(){
  const g = WXMAP.mLayer; if(g){ g.clearLayers();
    if(WXMAP.measure.length > 1) L.polyline(WXMAP.measure, {color:"#ffb03a", weight:2.5, dashArray:"7 5", interactive:false}).addTo(g);
    WXMAP.measure.forEach(p => L.circleMarker(p, {radius:5, color:"#04191f", weight:2, fillColor:"#ffb03a", fillOpacity:1, interactive:false}).addTo(g)); }
  document.dispatchEvent(new CustomEvent("measure"));
}
