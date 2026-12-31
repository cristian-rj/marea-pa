"use strict";
/* Iconos de interfaz: Lucide (licencia ISC, https://lucide.dev). Ilustraciones de peces, clima y luna: propias. */
const ICONS = {
 "map": "<path d=\"M14.106 5.553a2 2 0 0 0 1.788 0l3.659-1.83A1 1 0 0 1 21 4.619v12.764a1 1 0 0 1-.553.894l-4.553 2.277a2 2 0 0 1-1.788 0l-4.212-2.106a2 2 0 0 0-1.788 0l-3.659 1.83A1 1 0 0 1 3 19.381V6.618a1 1 0 0 1 .553-.894l4.553-2.277a2 2 0 0 1 1.788 0z\" /><path d=\"M15 5.764v15\" /><path d=\"M9 3.236v15\" />",
 "layers": "<path d=\"M12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83z\" /><path d=\"M2 12a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 12\" /><path d=\"M2 17a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 17\" />",
 "star": "<path d=\"M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.12 2.12 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.12 2.12 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.12 2.12 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.12 2.12 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.12 2.12 0 0 0 1.597-1.16z\" />",
 "log": "<path d=\"M13.4 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7.4\" /><path d=\"M2 6h4\" /><path d=\"M2 10h4\" /><path d=\"M2 14h4\" /><path d=\"M2 18h4\" /><path d=\"M21.378 5.626a1 1 0 1 0-3.004-3.004l-5.01 5.012a2 2 0 0 0-.506.854l-.837 2.87a.5.5 0 0 0 .62.62l2.87-.837a2 2 0 0 0 .854-.506z\" />",
 "book": "<path d=\"M12 5v16\" /><path d=\"M20.001 19A2 2 0 0 0 22 17V5a2 2 0 0 0-1.999-2L16 3.002A5 5 0 0 0 12 5a5 5 0 0 0-4-2H4a2 2 0 0 0-2 2v12a2 2 0 0 0 1.999 2H8a5 5 0 0 1 4 2 5 5 0 0 1 4-2z\" />",
 "gear": "<path d=\"M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915\" /><circle cx=\"12\" cy=\"12\" r=\"3\" />",
 "locate": "<line x1=\"2\" x2=\"5\" y1=\"12\" y2=\"12\" /><line x1=\"19\" x2=\"22\" y1=\"12\" y2=\"12\" /><line x1=\"12\" x2=\"12\" y1=\"2\" y2=\"5\" /><line x1=\"12\" x2=\"12\" y1=\"19\" y2=\"22\" /><circle cx=\"12\" cy=\"12\" r=\"7\" /><circle cx=\"12\" cy=\"12\" r=\"3\" />",
 "search": "<path d=\"m21 21-4.34-4.34\" /><circle cx=\"11\" cy=\"11\" r=\"8\" />",
 "wind": "<path d=\"M12.8 19.6A2 2 0 1 0 14 16H2\" /><path d=\"M17.5 8a2.5 2.5 0 1 1 2 4H2\" /><path d=\"M9.8 4.4A2 2 0 1 1 11 8H2\" />",
 "waves": "<path d=\"M2 12q2.5 2 5 0t5 0 5 0 5 0\" /><path d=\"M2 19q2.5 2 5 0t5 0 5 0 5 0\" /><path d=\"M2 5q2.5 2 5 0t5 0 5 0 5 0\" />",
 "temp": "<path d=\"M14 4v10.54a4 4 0 1 1-4 0V4a2 2 0 0 1 4 0\" />",
 "rain": "<path d=\"M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242\" /><path d=\"M16 14v6\" /><path d=\"M8 14v6\" /><path d=\"M12 16v6\" />",
 "drop": "<path d=\"M7 16.3c2.2 0 4-1.83 4-4.05 0-1.16-.57-2.26-1.71-3.19S7.29 6.75 7 5.3c-.29 1.45-1.14 2.84-2.29 3.76S3 11.1 3 12.25c0 2.22 1.8 4.05 4 4.05\" /><path d=\"M12.56 6.6A11 11 0 0 0 14 3.02c.5 2.5 2 4.9 4 6.5s3 3.5 3 5.5a6.98 6.98 0 0 1-11.91 4.97\" />",
 "sun": "<circle cx=\"12\" cy=\"12\" r=\"4\" /><path d=\"M12 2v2\" /><path d=\"M12 20v2\" /><path d=\"m4.93 4.93 1.41 1.41\" /><path d=\"m17.66 17.66 1.41 1.41\" /><path d=\"M2 12h2\" /><path d=\"M20 12h2\" /><path d=\"m6.34 17.66-1.41 1.41\" /><path d=\"m19.07 4.93-1.41 1.41\" />",
 "moon": "<path d=\"M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401\" />",
 "sunrise": "<path d=\"M12 3v6\" /><path d=\"M16 17a4 4 0 0 0-8 0\" /><path d=\"m19.07 9.93-1.41 1.41\" /><path d=\"M2 17h2\" /><path d=\"M20 17h2\" /><path d=\"M22 21H2\" /><path d=\"m4.93 9.93 1.41 1.41\" /><path d=\"m9 6 3-3 3 3\" />",
 "sunset": "<path d=\"M12 9V3\" /><path d=\"m15 6-3 3-3-3\" /><path d=\"M16 17a4 4 0 0 0-8 0\" /><path d=\"m19.07 9.93-1.41 1.41\" /><path d=\"M2 17h2\" /><path d=\"M20 17h2\" /><path d=\"M22 21H2\" /><path d=\"m4.93 9.93 1.41 1.41\" />",
 "fish": "<path d=\"M6.5 12c.94-3.46 4.94-6 8.5-6s6.06 2.54 7 6c-.94 3.47-3.44 6-7 6s-7.56-2.53-8.5-6\" /><path d=\"M18 12v.5\" /><path d=\"M16 17.93a9.77 9.77 0 0 1 0-11.86\" /><path d=\"M7 10.67C7 8 5.58 5.97 2.73 5.5c-1 1.5-1 5 .23 6.5-1.24 1.5-1.24 5-.23 6.5C5.58 18.03 7 16 7 13.33\" /><path d=\"M10.46 7.26C10.2 5.88 9.17 4.24 8 3h5.8a2 2 0 0 1 1.98 1.67l.23 1.4\" /><path d=\"m16.01 17.93-.23 1.4A2 2 0 0 1 13.8 21H9.5a5.96 5.96 0 0 0 1.49-3.98\" />",
 "anchor": "<path d=\"M12 6v16\" /><path d=\"m19 13 2-1a9 9 0 0 1-18 0l2 1\" /><path d=\"M9 11h6\" /><circle cx=\"12\" cy=\"4\" r=\"2\" />",
 "nav": "<path d=\"M10.03 15.76a3 3 0 0 0-1.8-1.8l-5.71-2.08a1 1 0 0 1 .1-1.8l17-7a1 1 0 0 1 1.3 1.3l-7 17a1 1 0 0 1-1.86-.04z\" />",
 "share": "<circle cx=\"18\" cy=\"5\" r=\"3\" /><circle cx=\"6\" cy=\"12\" r=\"3\" /><circle cx=\"18\" cy=\"19\" r=\"3\" /><line x1=\"8.59\" x2=\"15.42\" y1=\"13.51\" y2=\"17.49\" /><line x1=\"15.41\" x2=\"8.59\" y1=\"6.51\" y2=\"10.49\" />",
 "cal": "<path d=\"M16 18h6\" /><path d=\"M16 2v3\" /><path d=\"M19 15v6\" /><path d=\"M21 11.5V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h8.3\" /><path d=\"M3 9h18\" /><path d=\"M8 2v3\" />",
 "plus": "<path d=\"M5 12h14\" /><path d=\"M12 5v14\" />",
 "x": "<path d=\"M18 6 6 18\" /><path d=\"m6 6 12 12\" />",
 "play": "<path d=\"M5 5a2 2 0 0 1 3.008-1.728l11.997 6.998a2 2 0 0 1 .003 3.458l-12 7A2 2 0 0 1 5 19z\" />",
 "pause": "<rect x=\"14\" y=\"3\" width=\"5\" height=\"18\" rx=\"1\" /><rect x=\"5\" y=\"3\" width=\"5\" height=\"18\" rx=\"1\" />",
 "ruler": "<path d=\"M21.3 15.3a2.4 2.4 0 0 1 0 3.4l-2.6 2.6a2.4 2.4 0 0 1-3.4 0L2.7 8.7a2.41 2.41 0 0 1 0-3.4l2.6-2.6a2.41 2.41 0 0 1 3.4 0Z\" /><path d=\"m14.5 12.5 2-2\" /><path d=\"m11.5 9.5 2-2\" /><path d=\"m8.5 6.5 2-2\" /><path d=\"m17.5 15.5 2-2\" />",
 "warn": "<path d=\"m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3\" /><path d=\"M12 9v4\" /><path d=\"M12 17h.01\" />",
 "ok": "<circle cx=\"12\" cy=\"12\" r=\"10\" /><path d=\"m16 9-5.5 5.5L8 12\" />",
 "stop": "<path d=\"m15 9-6 6\" /><path d=\"M2.586 16.726A2 2 0 0 1 2 15.312V8.688a2 2 0 0 1 .586-1.414l4.688-4.688A2 2 0 0 1 8.688 2h6.624a2 2 0 0 1 1.414.586l4.688 4.688A2 2 0 0 1 22 8.688v6.624a2 2 0 0 1-.586 1.414l-4.688 4.688a2 2 0 0 1-1.414.586H8.688a2 2 0 0 1-1.414-.586z\" /><path d=\"m9 9 6 6\" />",
 "shield": "<path d=\"M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z\" />",
 "left": "<path d=\"m15 18-6-6 6-6\" />",
"scan": "<path d=\"M3 7V5a2 2 0 0 1 2-2h2\" /><path d=\"M17 3h2a2 2 0 0 1 2 2v2\" /><path d=\"M21 17v2a2 2 0 0 1-2 2h-2\" /><path d=\"M7 21H5a2 2 0 0 1-2-2v-2\" /><circle cx=\"12\" cy=\"12\" r=\"3\" /><path d=\"m16 16-1.9-1.9\" />",
"right": "<path d=\"m9 18 6-6-6-6\" />",
 "down": "<path d=\"m6 9 6 6 6-6\" />",
 "clock": "<circle cx=\"12\" cy=\"12\" r=\"10\" /><path d=\"M12 6v6l4 2\" />",
 "camera": "<path d=\"M13.997 4a2 2 0 0 1 1.76 1.05l.486.9A2 2 0 0 0 18.003 7H20a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2h1.997a2 2 0 0 0 1.759-1.048l.489-.904A2 2 0 0 1 10.004 4z\" /><circle cx=\"12\" cy=\"13\" r=\"3\" />",
 "trash": "<path d=\"M10 11v6\" /><path d=\"M14 11v6\" /><path d=\"M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6\" /><path d=\"M3 6h18\" /><path d=\"M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2\" />",
 "download": "<path d=\"M12 15V3\" /><path d=\"M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4\" /><path d=\"m7 10 5 5 5-5\" />",
 "upload": "<path d=\"M12 3v12\" /><path d=\"m17 8-5-5-5 5\" /><path d=\"M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4\" />",
 "gauge": "<path d=\"m12 14 4-4\" /><path d=\"M3.34 19a10 10 0 1 1 17.32 0\" />",
 "up": "<path d=\"m5 12 7-7 7 7\" /><path d=\"M12 19V5\" />",
 "downa": "<path d=\"M12 5v14\" /><path d=\"m19 12-7 7-7-7\" />",
 "cloud": "<path d=\"M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9\" />",
 "pin": "<path d=\"M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0\" /><circle cx=\"12\" cy=\"10\" r=\"3\" />",
 "trophy": "<path d=\"M10 14.66V17a1 1 0 0 1-1 1 2 2 0 0 0-2 2v2\" /><path d=\"M14 14.66V17a1 1 0 0 0 1 1 2 2 0 0 1 2 2v2\" /><path d=\"M17.916 10H19.5A2.5 2.5 0 0 0 22 7.5V5a1 1 0 0 0-1-1h-3\" /><path d=\"M4 22h16\" /><path d=\"M6 9a6 6 0 0 0 12 0V3a1 1 0 0 0-1-1H7a1 1 0 0 0-1 1z\" /><path d=\"M6.084 10H4.5A2.5 2.5 0 0 1 2 7.5V5a1 1 0 0 1 1-1h3\" />",
 "checks": "<path d=\"M13 5h8\" /><path d=\"M13 12h8\" /><path d=\"M13 19h8\" /><path d=\"m3 17 2 2 4-4\" /><path d=\"m3 7 2 2 4-4\" />",
 "info": "<circle cx=\"12\" cy=\"12\" r=\"10\" /><path d=\"M12 16v-4\" /><path d=\"M12 8h.01\" />",
 "msg": "<path d=\"M2.992 16.342a2 2 0 0 1 .094 1.167l-1.065 3.29a1 1 0 0 0 1.236 1.168l3.413-.998a2 2 0 0 1 1.099.092 10 10 0 1 0-4.777-4.719\" />",
 "compass": "<circle cx=\"12\" cy=\"12\" r=\"10\" /><path d=\"m16.24 7.76-1.804 5.411a2 2 0 0 1-1.265 1.265L7.76 16.24l1.804-5.411a2 2 0 0 1 1.265-1.265z\" />",
 "zap": "<path d=\"M15.914 4a1.5 1.5 0 0 0-2.474-1.561l-9 9A1.5 1.5 0 0 0 5.5 14h4.002a.5.5 0 0 1 .471.666L8.086 20a1.5 1.5 0 0 0 2.475 1.56l9-9A1.5 1.5 0 0 0 18.5 10h-3.997a.5.5 0 0 1-.472-.667z\" />",
 "ext": "<path d=\"M15 3h6v6\" /><path d=\"M10 14 21 3\" /><path d=\"M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6\" />",
  "id": "<path d=\"M13 19a4 4 0 0 0-8 0\" /><path d=\"M16 10h2\" /><path d=\"M16 14h2\" /><circle cx=\"9\" cy=\"12\" r=\"3\" /><rect x=\"2\" y=\"5\" width=\"20\" height=\"14\" rx=\"2\" />",
  "lock": "<rect width=\"18\" height=\"11\" x=\"3\" y=\"11\" rx=\"2\" ry=\"2\" /><path d=\"M7 11V7a5 5 0 0 1 10 0v4\" />",
  "user": "<circle cx=\"12\" cy=\"8\" r=\"5\" /><path d=\"M20 21a8 8 0 0 0-16 0\" />",
  "rotate": "<path d=\"M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8\" /><path d=\"M21 3v5h-5\" />",
 "undo": "<path d=\"M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8\" /><path d=\"M3 3v5h5\" />",
 "ship": "<path d=\"M12 2v2\" /><path d=\"M12 9.189V13\" /><path d=\"M19 12V6a2 2 0 0 0-2-2H7a2 2 0 0 0-2 2v6\" /><path d=\"M19.38 19A11.6 11.6 0 0 0 21 13l-8.188-3.639a2 2 0 0 0-1.624 0L3 13.001a11.6 11.6 0 0 0 2.81 7.76\" /><path d=\"M2 20c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1s1.2 1 2.5 1c2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1\" />",
 "current": "<circle cx=\"19\" cy=\"5\" r=\"2\" /><circle cx=\"5\" cy=\"19\" r=\"2\" /><path d=\"M5 17A12 12 0 0 1 17 5\" />",
 "eye": "<path d=\"M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0\" /><circle cx=\"12\" cy=\"12\" r=\"3\" />",
 "edit": "<path d=\"M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z\" /><path d=\"m15 5 4 4\" />"
};
const icon = (k, cls="") => `<svg class="i ${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[k]}</svg>`;

/* ---------- Clima (códigos WMO) ---------- */
const WMO = c => c == null ? "—" : c===0 ? "Despejado" : c<=2 ? "Parcialmente nublado" : c===3 ? "Nublado" : c<=48 ? "Niebla" : c<=57 ? "Llovizna"
  : c<=67 ? "Lluvia" : c<=77 ? "Nieve" : c<=82 ? "Aguaceros" : "Tormenta eléctrica";
function wxIcon(c, night=false){
  const SUN = (x,y,r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#ffb03a"/>` + [...Array(8)].map((_,i) => { const a=i*Math.PI/4;
    return `<path d="M${(x+Math.cos(a)*(r+2.2)).toFixed(1)} ${(y+Math.sin(a)*(r+2.2)).toFixed(1)}L${(x+Math.cos(a)*(r+4.4)).toFixed(1)} ${(y+Math.sin(a)*(r+4.4)).toFixed(1)}" stroke="#ffb03a" stroke-width="1.8" stroke-linecap="round"/>`; }).join("");
  const MOON = (x,y,r) => `<path d="M${x+r*.35} ${y-r}a${r} ${r} 0 1 0 ${r*.75} ${r*1.45}a${r*.85} ${r*.85} 0 0 1-${r*.75}-${r*1.45}z" fill="#cfe0e8"/>`;
  const star = night ? MOON : SUN;
  const CL = (x,y,f) => `<path transform="translate(${x} ${y})" d="M5.5 14a4.5 4.5 0 0 1-.4-9A6.2 6.2 0 0 1 17 6.6 3.8 3.8 0 0 1 17.6 14z" fill="${f}"/>`;
  const DR = (n) => [...Array(n)].map((_,i) => `<path d="M${10+i*4.5} 23l-1.4 3.6" stroke="#5fb4ff" stroke-width="2" stroke-linecap="round"/>`).join("");
  let g;
  if(c == null) g = "";
  else if(c === 0) g = star(16,16,6.5);
  else if(c <= 2) g = star(12,12,4.8) + CL(8,10,"#dfeef2");
  else if(c === 3) g = CL(9,5,"#7fa1ac") + CL(4,9,"#dfeef2");
  else if(c <= 48) g = CL(5,4,"#b7ccd3") + `<path d="M7 22h18M10 26h12" stroke="#7fa1ac" stroke-width="2" stroke-linecap="round"/>`;
  else if(c <= 57) g = star(12,9,4) + CL(6,6,"#dfeef2") + DR(2);
  else if(c <= 94) g = CL(5,5,"#b7ccd3") + DR(3);
  else g = CL(5,4,"#93afb9") + `<path d="M17 17l-4.5 6.2h3.6L14.6 29l5.6-7.4h-3.7l1.7-4.6z" fill="#ffb03a"/>`;
  return `<svg class="wx" viewBox="0 0 32 32" role="img" aria-label="${WMO(c)}">${g}</svg>`;
}

/* ---------- Luna: disco con el terminador real ----------
   Vista desde Panamá (~9° N); a la izquierda o derecha según crece o mengua. */
function moonIcon(mi){
  const r = 13, k = mi.illum, rx = Math.abs(1-2*k)*r, bright = mi.waxing ? 1 : 0;
  const inner = k > .5 ? bright : 1-bright;
  return `<svg class="moon" viewBox="0 0 32 32" role="img" aria-label="${mi.name}, ${Math.round(k*100)}% iluminada">
    <circle cx="16" cy="16" r="${r}" fill="#123c4a"/><path d="M16 ${16-r}A${r} ${r} 0 0 ${bright} 16 ${16+r}A${rx.toFixed(2)} ${r} 0 0 ${inner} 16 ${16-r}z" fill="#eaf4f2"/></svg>`;
}

/* ---------- Peces ----------
   Generador paramétrico: cada especie es un perfil (alto, hocico, cola, aletas) y un patrón. Mira a la izquierda. */
const FISH = {
  jack:     {h:25, nose:.9, tail:"luna", d:"split", back:"#3d7f86", belly:"#f3e7b4", fin:"#e3b93b", spot:1, scute:1},
  mackerel: {h:14, nose:.35, tail:"luna", d:"finlet", back:"#2f6f9c", belly:"#eef6fa", fin:"#4a7d9c", pat:"dots", pc:"#e3a92f"},
  king:     {h:14, nose:.35, tail:"luna", d:"finlet", back:"#3d6c86", belly:"#edf4f7", fin:"#56798c", line:"#7d98a5"},
  wahoo:    {h:12, nose:.1, tail:"luna", d:"long", back:"#1f4f8f", belly:"#dfeaf2", fin:"#2a4f80", pat:"bars", pc:"#143a70"},
  barracuda:{h:10.5, nose:.05, tail:"fork", d:"two", back:"#5b7d80", belly:"#eef4f2", fin:"#4d6a6c", pat:"blot", pc:"#27454a", jaw:1},
  snook:    {h:16, nose:.12, tail:"fork", d:"two", back:"#8a8a52", belly:"#f6f1da", fin:"#dcb94c", line:"#23231c", jaw:1},
  croaker:  {h:16, nose:.55, tail:"round", d:"notch", back:"#7e97a4", belly:"#f3f6f7", fin:"#d8b56a"},
  snapper:  {h:21, nose:.4, tail:"trunc", d:"spine", back:"#b9402f", belly:"#f7b59b", fin:"#d25a3f"},
  cubera:   {h:21, nose:.4, tail:"trunc", d:"spine", back:"#6d3b36", belly:"#c78c79", fin:"#5a3230", pat:"faint", pc:"#4a2624", jaw:1},
  chub:     {h:13, nose:.35, tail:"fork", d:"finlet", back:"#2d7f7a", belly:"#edf5f3", fin:"#4f8582", pat:"wavy", pc:"#164f50"},
  ladyfish: {h:11.5, nose:.25, tail:"fork", d:"mid", back:"#7196a5", belly:"#f0f6f8", fin:"#8aa7b1"},
  needle:   {h:6.5, nose:0, tail:"fork", d:"rear", back:"#2f8f7d", belly:"#e9f6f1", fin:"#3f8a7b", beak:1},
  rooster:  {h:22, nose:.55, tail:"luna", d:"comb", back:"#5f7f93", belly:"#f1f4f4", fin:"#31495a", pat:"sweep", pc:"#22333f"},
  grouper:  {h:22, nose:.5, tail:"round", d:"spine", back:"#7b5a3c", belly:"#d5b48e", fin:"#5e432c", pat:"blot", pc:"#4b3320", jaw:1},
  tuna:     {h:21, nose:.3, tail:"luna", d:"sickle", back:"#1d3f74", belly:"#e4ecf0", fin:"#f2c230", line:"#d9ab2c"},
  skipjack: {h:18, nose:.3, tail:"luna", d:"finlet", back:"#274a7a", belly:"#e8eff3", fin:"#3c5b82", pat:"stripes", pc:"#4a6687"},
  mahi:     {h:20, nose:1.25, tail:"fork", d:"full", back:"#1f8f9c", belly:"#f4d84d", fin:"#2f74c0", pat:"dots", pc:"#1b7fae", taper:1},
  tarpon:   {h:21, nose:.35, tail:"fork", d:"mid", back:"#547f8d", belly:"#eef5f7", fin:"#5a7c88", pat:"scales", pc:"#a9c4cd", jaw:1},
  permit:   {h:28, nose:1, tail:"luna", d:"sickle", back:"#7f9aa6", belly:"#f1f4f1", fin:"#35505c", belly2:"#efc44f"}
};
let fishUid = 0;
function fishSVG(key){
  const f = FISH[key]; if(!f) return "";
  const id = "fs"+(++fishUid), cy = 40, h = f.h, x0 = f.beak ? 44 : 18, x1 = 158, L = x1-x0, ped = Math.max(2.2, h*.14);
  const mx = x0 + L*(f.taper ? .22 : f.nose > .8 ? .34 : .38);
  const nb = .16 + f.nose*.42;                                  // qué tan romo es el perfil de la cabeza
  const body = `M${x0} ${cy+1} C${x0+3} ${cy-h*nb*1.9} ${mx-L*.17} ${cy-h} ${mx} ${cy-h} C${mx+L*.3} ${cy-h} ${x1-L*.2} ${cy-ped*1.3} ${x1} ${cy-ped}`
    + ` L${x1} ${cy+ped} C${x1-L*.2} ${cy+ped*1.3} ${mx+L*.28} ${cy+h*.92} ${mx} ${cy+h*.92} C${mx-L*.18} ${cy+h*.92} ${x0+5} ${cy+h*(.3+f.nose*.3)} ${x0} ${cy+1}Z`;
  const th = Math.max(13, h*.95);
  const tails = {
    luna:`M${x1-3} ${cy}C${x1+8} ${cy-5} ${x1+17} ${cy-th} ${x1+25} ${cy-th-5}C${x1+17} ${cy-6} ${x1+15} ${cy+6} ${x1+25} ${cy+th+5}C${x1+17} ${cy+th} ${x1+8} ${cy+5} ${x1-3} ${cy}Z`,
    fork:`M${x1-3} ${cy-ped}C${x1+8} ${cy-6} ${x1+16} ${cy-th} ${x1+27} ${cy-th-1}C${x1+22} ${cy-7} ${x1+15} ${cy} ${x1+15} ${cy}C${x1+15} ${cy} ${x1+22} ${cy+7} ${x1+27} ${cy+th+1}C${x1+16} ${cy+th} ${x1+8} ${cy+6} ${x1-3} ${cy+ped}Z`,
    trunc:`M${x1-3} ${cy-ped}C${x1+8} ${cy-7} ${x1+14} ${cy-13} ${x1+24} ${cy-14}Q${x1+18} ${cy} ${x1+24} ${cy+14}C${x1+14} ${cy+13} ${x1+8} ${cy+7} ${x1-3} ${cy+ped}Z`,
    round:`M${x1-3} ${cy-ped}C${x1+6} ${cy-8} ${x1+14} ${cy-13} ${x1+20} ${cy-11}Q${x1+28} ${cy} ${x1+20} ${cy+11}C${x1+14} ${cy+13} ${x1+6} ${cy+8} ${x1-3} ${cy+ped}Z`};
  const at = u => x0 + L*u;                                     // u: 0 hocico · 1 pedúnculo
  const top = u => { const x = at(u); return x < mx ? cy - h*Math.sin(Math.min(1,(x-x0)/(mx-x0))*Math.PI/2) : cy - ped - (h-ped)*Math.pow(Math.cos((x-mx)/(x1-mx)*Math.PI/2), 1.15); };
  const fin = (u1,u2,ht,lean=.5) => { const a=at(u1), b=at(u2), p=a+(b-a)*lean; return `M${a} ${top(u1)+3}L${p} ${top(u1)-ht}Q${p+(b-a)*.25} ${top(u2)-2} ${b} ${top(u2)+3}Z`; };
  const under = (u1,u2,ht,lean=.5) => { const a=at(u1), b=at(u2), p=a+(b-a)*lean, m=u=>2*cy-top(u); return `M${a} ${m(u1)-4}L${p} ${m(u1)+ht}Q${p+(b-a)*.25} ${m(u2)} ${b} ${m(u2)-3}Z`; };
  const finlets = [0,1,2,3].map(i => { const u=.76+i*.055, x=at(u); return `M${x} ${top(u)+1}l5 -4.5l1 4.5zM${x} ${2*cy-top(u)-1}l5 4.5l1 -4.5z`; }).join("");
  const spiny = (a,b,ht) => { let s=`M${at(a)} ${top(a)+3}`; const n=8; for(let i=0;i<n;i++){ const u=a+(b-a)*i/n, v=a+(b-a)*(i+.7)/n; const q=ht*Math.sin((i+1.2)/(n+1.2)*Math.PI*.92)+3; s+=`L${at(u)+2} ${top(u)-q}L${at(v)} ${top(v)-q*.62}`; } return s+`L${at(b)} ${top(b)+3}Z`; };
  const D = {split:fin(.3,.42,6)+fin(.48,.95,12,.12), finlet:fin(.3,.46,7,.3)+fin(.6,.72,9,.4)+finlets, long:spiny(.26,.62,5)+fin(.64,.74,6)+finlets,
    two:fin(.4,.52,9,.35)+fin(.66,.8,8,.35), notch:spiny(.3,.5,8)+fin(.51,.86,6,.1), spine:spiny(.28,.62,8)+fin(.6,.84,9,.45), mid:fin(.46,.6,13,.3),
    rear:fin(.8,.95,7,.2), sickle:fin(.3,.46,7,.3)+fin(.52,.72,17,.55)+(f.d==="sickle"&&key==="tuna"?finlets:""), full:`M${at(.1)} ${top(.1)+3}Q${at(.2)} ${top(.2)-15} ${at(.36)} ${top(.36)-13}Q${at(.7)} ${top(.7)-10} ${at(.94)} ${top(.94)+2}Z`,
    comb:[0,1,2,3,4,5].map(i => { const u=.28+i*.036, x=at(u); return `M${x} ${top(u)+3}q${3+i*1.5} -${15-i} ${13+i*2} -${25-i*2.6}q-${6} ${12} -${9} ${25-i*2.6}z`; }).join("")+fin(.54,.86,6,.1)}[f.d];
  const A = f.d==="rear" ? under(.8,.95,7,.2) : f.d==="sickle" ? under(.54,.73,16,.55) : f.d==="split" ? under(.52,.95,10,.12) : f.d==="full" ? under(.5,.93,6,.15) : under(.64,.8,8,.35);
  let P = "";
  const c = f.pc;
  if(f.pat==="dots") for(let i=0;i<20;i++) P += `<circle cx="${at(.24+(i%10)*.068)}" cy="${cy-1+(i<10?-h*.28:h*.12)+(i%3-1)*2}" r="1.7" fill="${c}"/>`;
  if(f.pat==="bars") for(let i=0;i<15;i++) P += `<path d="M${at(.24+i*.048)} ${cy-h}q3 ${h} -1 ${h*1.45}" stroke="${c}" stroke-width="2.4" fill="none" opacity=".75"/>`;
  if(f.pat==="faint") for(let i=0;i<7;i++) P += `<path d="M${at(.3+i*.08)} ${cy-h}v${h*1.5}" stroke="${c}" stroke-width="3.4" opacity=".28"/>`;
  if(f.pat==="wavy") for(let i=0;i<13;i++) P += `<path d="M${at(.26+i*.052)} ${cy-h}q4 ${h*.25} 0 ${h*.45}t1 ${h*.4}" stroke="${c}" stroke-width="1.7" fill="none"/>`;
  if(f.pat==="stripes") for(let i=0;i<4;i++) P += `<path d="M${at(.32)} ${cy+2+i*3.4}Q${at(.6)} ${cy+4+i*3.6} ${at(.92)} ${cy+1+i*.8}" stroke="${c}" stroke-width="1.5" fill="none"/>`;
  if(f.pat==="blot") for(let i=0;i<11;i++) P += `<ellipse cx="${at(.26+i*.062)}" cy="${cy+[-.4,.25,-.1,.42][i%4]*h}" rx="${2.2+i%3}" ry="${1.6+i%2}" fill="${c}" opacity=".6"/>`;
  if(f.pat==="sweep") P += `<path d="M${at(.32)} ${cy-h}Q${at(.42)} ${cy+h*.5} ${at(.9)} ${cy+1}M${at(.42)} ${cy-h}Q${at(.52)} ${cy} ${at(.88)} ${cy-3}" stroke="${c}" stroke-width="3" fill="none" opacity=".75"/>`;
  if(f.pat==="scales") for(let r=0;r<5;r++) for(let i=0;i<13;i++) P += `<path d="M${at(.25+i*.052)+(r%2)*3} ${cy-h*.6+r*h*.32}q3.4 3.2 0 6.4" stroke="${c}" stroke-width="1" fill="none"/>`;
  if(f.line) P += `<path d="M${at(.2)} ${cy-h*.3}Q${at(.5)} ${cy-h*.12} ${at(1)} ${cy}" stroke="${f.line}" stroke-width="1.8" fill="none"/>`;
  if(f.scute) P += `<path d="M${at(.6)} ${cy}H${at(1)}" stroke="#c9b05a" stroke-width="2.4" stroke-dasharray="2 1.4"/>`;
  if(f.belly2) P += `<ellipse cx="${at(.36)}" cy="${cy+h*.75}" rx="22" ry="7" fill="${f.belly2}" opacity=".6"/>`;
  const ex = at(f.beak ? .07 : .115), ey = cy - h*(.16+f.nose*.1);
  const beak = f.beak ? `<path d="M${x0+4} ${cy-2}L4 ${cy-1.4}L${x0+3} ${cy+.4}ZM${x0+4} ${cy+.6}L8 ${cy+.4}L${x0+4} ${cy+3}Z" fill="${f.back}"/>` : "";
  return `<svg class="fish" viewBox="0 0 190 80" aria-hidden="true"><defs>
    <linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset=".12" stop-color="${f.back}"/><stop offset=".52" stop-color="${f.belly}"/><stop offset="1" stop-color="${f.belly}"/></linearGradient>
    <clipPath id="${id}c"><path d="${body}"/></clipPath></defs>
    <g fill="${f.fin}"><path d="${D}"/><path d="${A}"/><path d="${under(.34,.46,8,.5)}"/><path d="${tails[f.tail]}"/></g>${beak}
    <path d="${body}" fill="url(#${id})"/><g clip-path="url(#${id}c)">${P}</g>
    <path d="M${at(.215)} ${cy-h*.52}Q${at(.265)} ${cy} ${at(.205)} ${cy+h*.6}" fill="none" stroke="#04191f" stroke-opacity=".28" stroke-width="1.6"/>
    <path d="M${at(.25)} ${cy+2}q13 -3 19 5q-11 5 -19 0z" fill="${f.fin}" stroke="#04191f" stroke-opacity=".18"/>
    ${f.beak ? "" : `<path d="M${x0+.5} ${cy+1.5}q${f.jaw?9:6} ${f.jaw?3.5:1.5} ${f.jaw?13:9} ${f.jaw?2:.5}" stroke="#04191f" stroke-opacity=".55" stroke-width="1.3" fill="none"/>`}
    <circle cx="${ex}" cy="${ey}" r="${Math.min(3.4,h*.24+1)}" fill="#f7f3df"/><circle cx="${ex}" cy="${ey}" r="${Math.min(1.9,h*.13+.6)}" fill="#04191f"/></svg>`;
}
