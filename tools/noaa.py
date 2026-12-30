#!/usr/bin/env python3
"""Marea PA · pronóstico propio a partir de NOAA GFS y GFS-Wave (dominio público).

Descarga de los archivos GRIB2 abiertos en AWS sólo los campos necesarios (peticiones por
rango), recorta Panamá y escribe un JSON pequeño. Lo ejecuta .github/workflows/pronostico.yml.

    pip install eccodes numpy && python tools/noaa.py salida/panama.json
"""
import concurrent.futures as cf, datetime as dt, json, os, re, sys, time, urllib.error, urllib.request
import numpy as np
import eccodes as ec

BUCKET = "https://noaa-gfs-bdp-pds.s3.amazonaws.com/"
LAT0, LON0, STEP, NY, NX = 6.25, -84.0, 0.25, 19, 31        # malla de salida: 6.25–10.75 N, 84–76.5 O
AHEAD, BACK = 180, 54                                        # horas de pronóstico y de historia
LATS = LAT0 + STEP*np.arange(NY); LONS = LON0 + STEP*np.arange(NX)

# nombre: (archivo, patrón en el índice, escala con la que se guarda como entero)
FIELDS = {
    "u": ("atmos", r":UGRD:10 m above ground:", 10), "v": ("atmos", r":VGRD:10 m above ground:", 10),
    "gust": ("atmos", r":GUST:surface:", 10), "temp": ("atmos", r":TMP:2 m above ground:", 10),
    "sst": ("atmos", r":TMP:surface:", 10), "pres": ("atmos", r":PRMSL:mean sea level:", 10),
    "cloud": ("atmos", r":TCDC:entire atmosphere:\d+ hour fcst:", 1), "cape": ("atmos", r":CAPE:surface:", .1),
    "acc": ("atmos", None, 10),
    "wave": ("wave", r":HTSGW:surface:", 100), "per": ("wave", r":PERPW:surface:", 10), "wdir": ("wave", r":DIRPW:surface:", 1),
}

def get(url, rng=None, tries=4):
    for k in range(tries):
        try:
            req = urllib.request.Request(url, headers={"Range": f"bytes={rng[0]}-{rng[1]}"} if rng else {})
            with urllib.request.urlopen(req, timeout=60) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            if e.code in (403, 404) or k == tries-1: raise
        except Exception:
            if k == tries-1: raise
        time.sleep(1.5*(k+1))

def path(kind, run, f):
    d, h = run.strftime("%Y%m%d"), run.strftime("%H")
    return (f"gfs.{d}/{h}/atmos/gfs.t{h}z.pgrb2.0p25.f{f:03d}" if kind == "atmos"
            else f"gfs.{d}/{h}/wave/gridded/gfswave.t{h}z.global.0p16.f{f:03d}.grib2")

def latest_run():
    now = dt.datetime.now(dt.timezone.utc).replace(minute=0, second=0, microsecond=0)
    run = now - dt.timedelta(hours=now.hour % 6)
    for _ in range(6):                                       # la corrida sirve cuando ya está su última hora
        try:
            for kind in ("atmos", "wave"): get(BUCKET + path(kind, run, AHEAD) + ".idx")
            return run
        except urllib.error.HTTPError:
            run -= dt.timedelta(hours=6)
    raise SystemExit("NOAA no tiene ninguna corrida completa reciente")

def index(kind, run, f):
    rows = [l.split(":") for l in get(BUCKET + path(kind, run, f) + ".idx").decode().strip().split("\n")]
    return [(":" + ":".join(r[3:]), int(r[1]), int(rows[i+1][1]) - 1 if i+1 < len(rows) else "") for i, r in enumerate(rows)]

def message(kind, run, f, idx, pattern):
    hit = [r for r in idx if re.search(pattern, r[0])]
    if not hit: raise RuntimeError(f"falta {pattern} en {path(kind, run, f)}")
    return get(BUCKET + path(kind, run, f), hit[0][1:])

def panama(raw):
    """Decodifica el GRIB global y lo interpola a la malla de salida (NaN = tierra en el modelo de olas)."""
    h = ec.codes_new_from_message(raw)
    try:
        ni, nj = ec.codes_get(h, "Ni"), ec.codes_get(h, "Nj")
        la0 = ec.codes_get(h, "latitudeOfFirstGridPointInDegrees"); la1 = ec.codes_get(h, "latitudeOfLastGridPointInDegrees")
        miss = ec.codes_get(h, "missingValue")
        g = ec.codes_get_values(h).reshape(nj, ni)
    finally: ec.codes_release(h)
    g = np.where(g == miss, np.nan, g)
    y = (LATS - la0)/((la1 - la0)/(nj-1)); x = (LONS % 360)/(360/ni)
    return g, np.clip(y, 0, nj-1), x

def bilinear(p):
    g, y, x = p; out = np.zeros((NY, NX)); w = np.zeros((NY, NX))
    y0, x0 = np.floor(y + 1e-6).astype(int), np.floor(x + 1e-6).astype(int); fy, fx = np.clip(y-y0, 0, 1), np.clip(x-x0, 0, 1)
    for dy in (0, 1):
        for dx in (0, 1):
            v = g[np.ix_(np.minimum(y0+dy, g.shape[0]-1), (x0+dx) % g.shape[1])]
            k = np.outer(fy if dy else 1-fy, fx if dx else 1-fx)*~np.isnan(v)
            out += np.nan_to_num(v)*k; w += k
    return np.where(w > .24, out/np.maximum(w, 1e-9), np.nan)

def nearest(p):                                              # para direcciones, que no se pueden promediar
    g, y, x = p
    return g[np.ix_(np.round(y).astype(int), np.round(x).astype(int) % g.shape[1])]

def step(run, f):
    out = {}; idx = {k: index(k, run, f) for k in ("atmos", "wave")}
    for name, (kind, pat, _) in FIELDS.items():
        if name == "acc": pat = rf":APCP:surface:{6*((f-1)//6)}-{f} hour acc"
        p = panama(message(kind, run, f, idx[kind], pat))
        out[name] = nearest(p) if name == "wdir" else bilinear(p)
    return out

def main(dest):
    t0 = time.time(); run = latest_run(); jobs = []
    for h in range(-BACK, 0, 6): jobs += [(run + dt.timedelta(hours=h), 3), (run + dt.timedelta(hours=h), 6)]   # historia: corridas previas
    jobs += [(run, f) for f in range(3, AHEAD+1, 3)]
    with cf.ThreadPoolExecutor(int(os.environ.get("HILOS", "8"))) as ex: S = list(ex.map(lambda j: step(*j), jobs))
    land = bilinear(panama(message("atmos", run, 3, index("atmos", run, 3), r":LAND:surface:")))

    data = {}
    for name, (_, _, k) in FIELDS.items():
        A = np.stack([s[name] for s in S])
        if name == "acc":                                    # acumulado de 6 h → mm/h de cada tramo de 3 h
            for i, (_, f) in enumerate(jobs):
                if f % 6 == 0: A[i] = S[i]["acc"] - S[i-1]["acc"]
            A = np.maximum(A, 0)/3; name = "rain"
        if name in ("temp", "sst"): A = A - 273.15
        if name == "pres": A = A/100 - 1000
        if name in ("u", "v", "gust"): A = A*3.6
        if name == "sst": A[:, land > .5] = np.nan
        data[name] = (A, k)

    check = {"temp": (5, 45), "pres": (-30, 40), "gust": (0, 250), "wave": (0, 15), "sst": (12, 36), "rain": (0, 80), "cloud": (0, 100.5)}
    for n, (lo, hi) in check.items():                        # mejor no publicar que publicar un dato absurdo
        a = data[n][0]
        if not np.isfinite(a).any() or np.nanmin(a) < lo or np.nanmax(a) > hi: raise SystemExit(f"{n} fuera de rango: {np.nanmin(a)} a {np.nanmax(a)}")

    def pack(A, k):                                          # por celda: primer valor y diferencias; null si no hay dato
        q = np.round(A*k); out = []
        for c in q.reshape(len(q), -1).T:
            out.append(None if np.isnan(c).any() else [int(c[0])] + [int(x) for x in np.diff(c)])
        return out
    start = jobs[0][0] + dt.timedelta(hours=3)
    doc = {"v": 1, "run": run.strftime("%Y-%m-%dT%H:%MZ"), "start": start.strftime("%Y-%m-%dT%H:%MZ"), "dh": 3, "n": len(jobs),
           "src": "NOAA/NCEP GFS y GFS-Wave", "grid": {"lat0": LAT0, "lon0": LON0, "step": STEP, "ny": NY, "nx": NX},
           "scale": {n: k for n, (_, k) in data.items()}, "f": {n: pack(A, k) for n, (A, k) in data.items()}}
    os.makedirs(os.path.dirname(os.path.abspath(dest)), exist_ok=True)
    with open(dest, "w") as fh: json.dump(doc, fh, separators=(",", ":"))
    print(f"corrida {doc['run']} · {len(jobs)} pasos · {os.path.getsize(dest)/1e6:.2f} MB · {time.time()-t0:.0f} s")

if __name__ == "__main__": main(sys.argv[1] if len(sys.argv) > 1 else "salida/panama.json")
