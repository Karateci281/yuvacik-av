"""Her su seviyesi (%5..%100) icin kiyiyi, meralari ve yaklasik derinligi hesaplar -> app/data.js
Girdi: tools/seviye.npz (uydu_isle.py uretir), tools/yuvacik-osm.json (yollar, dereler, baraj govdesi)
Gereken paketler: numpy scipy scikit-image shapely pyproj"""
import base64, json, math
from pathlib import Path
import numpy as np
from pyproj import Transformer
from scipy import ndimage as nd
from shapely.geometry import LineString, Point, Polygon
from shapely.ops import linemerge, unary_union
from skimage.measure import find_contours

KOK = Path(__file__).resolve().parent.parent
R, ARALIK, BARAJ_UZAKLIK = 110, 260, 300      # metre
TAM_HACIM = 51.13e6                           # m3, ISU
ileri = Transformer.from_crs(4326, 32635, always_xy=True)
geri = Transformer.from_crs(32635, 4326, always_xy=True)
def ll(x, y): lo, la = geri.transform(x, y); return [round(la, 5), round(lo, 5)]

z = np.load(KOK / "tools/seviye.npz")
PX, B = 10 / int(z["K"]), z["B"]
L = z["L"]; S = nd.gaussian_filter(L, 1)      # S: noktanin su altina girdigi doluluk (%)
def ornek(x, y):
    return float(nd.map_coordinates(S, [[(B[3] - y) / PX - .5], [(x - B[0]) / PX - .5]], order=1, mode="nearest")[0])

# Yukseklik: ayni hacim artisi / o seviyedeki alan
yuz = np.arange(3, 101)
alan = np.maximum.accumulate([(L <= f).sum() * PX * PX for f in yuz])
yuk = np.r_[0, np.cumsum(TAM_HACIM * .01 / ((alan[1:] + alan[:-1]) / 2))]
def h(f): return float(np.interp(f, yuz, yuk))

els = json.loads((KOK / "tools/yuvacik-osm.json").read_text(encoding="utf-8"))["elements"]
yol = {e["id"]: e for e in els}
def cizgi(e): return LineString([ileri.transform(g["lon"], g["lat"]) for g in e["geometry"]])
yollar = unary_union([cizgi(e) for e in els if "highway" in e.get("tags", {}) and len(e["geometry"]) > 1])
baraj = cizgi(yol[184706609])
ana = 192706176                               # golun ortasindan gecen eski dere yatagi
dereler = [linemerge([cizgi(yol[i]) for i in ids]) for ids in ([192640563, 164081564, ana], [192706188, ana])]
dereler = [d for d in dereler if d.geom_type == "LineString"]

def gol_sekli(f):
    halka = []
    for c in find_contours(np.pad(-S, 1, constant_values=-101), -f):
        if len(c) > 20:
            p = Polygon(np.c_[B[0] + (c[:, 1] - .5) * PX, B[3] - (c[:, 0] - .5) * PX]).buffer(0)
            if p.area > 3000: halka.append(p)
    halka.sort(key=lambda p: -p.area)
    # Ada olan halkalari (buyuk halkanin icinde kalanlar) atla
    return [p for i, p in enumerate(halka) if not any(q.contains(p.representative_point()) for q in halka[:i])]

def adaylar(parcalar):
    gol = unary_union(parcalar); nokta = []
    for g in parcalar:
        k = g.simplify(1).exterior
        for i in range(int(k.length // 15)):
            p = k.interpolate(i * 15); su = p.buffer(R).intersection(gol); c = su.centroid
            nokta.append(dict(p=p, oran=su.area / (math.pi * R * R), yon=math.degrees(math.atan2(c.x - p.x, c.y - p.y)) % 360))
    out = []
    for d in dereler:
        # Akis yonunde gole ilk giris
        for i in range(0, int(d.length), 5):
            q = d.interpolate(i)
            if gol.contains(q):
                y = min(nokta, key=lambda a: a["p"].distance(q))
                if y["p"].distance(q) < 80: out.append((2, "dere", y))
                break
    for a in nokta:
        if a["oran"] > .60: out.append((a["oran"], "burun", a))
        elif a["oran"] < .36: out.append((1 - a["oran"], "koy", a))
    out.sort(key=lambda t: -t[0]); sec = []
    for _, tip, a in out:
        if a["p"].distance(baraj) < BARAJ_UZAKLIK or any(a["p"].distance(b["p"]) < ARALIK for _, b in sec): continue
        sec.append((tip, a))
    return sorted(sec, key=lambda t: -t[1]["p"].y)

ad = {"dere": "Dere ağzı", "burun": "Burun", "koy": "Koy"}
say, bilinen, seviyeler = {}, [], {}
def isle(f):
    sekil = gol_sekli(f); liste = []; kullanilan = set()
    for tip, a in adaylar(sekil):
        # Yakin seviyelerde ayni yerdeki ayni tip nokta adini korusun
        es = [b for b in bilinen if b["tip"] == tip and b["id"] not in kullanilan and b["p"].distance(a["p"]) < 130]
        if es: b = min(es, key=lambda b: b["p"].distance(a["p"])); b["p"] = a["p"]
        else:
            say[tip] = say.get(tip, 0) + 1
            b = dict(id=f"{tip}{say[tip]}", ad=f"{ad[tip]} {say[tip]}", tip=tip, p=a["p"]); bilinen.append(b)
        kullanilan.add(b["id"])
        liste.append(dict(id=b["id"], ad=b["ad"], tip=tip, konum=ll(a["p"].x, a["p"].y), yon=round(a["yon"]),
                          yol=int(round(a["p"].distance(yollar), -1))))
    seviyeler[f] = dict(kiyi=[[ll(*c) for c in p.simplify(1.5).exterior.coords] for p in sekil], meralar=liste)
    print(f"%{f}: alan {sum(p.area for p in sekil)/1e6:.2f} km2, {len(sekil)} parca, {len(liste)} nokta, tam doluya gore {h(100)-h(f):.1f} m asagida")

for f in range(85, 101, 5): isle(f)
son = {b["id"]: b["p"] for b in bilinen}
for f in range(80, 0, -5): isle(f)
# Dip izgarasi (5 m): her hucre, su altina girdigi doluluk x2. Yalnizca gol icindeki dolu araliklar yazilir.
H = 5
en, boy = int((B[2] - B[0]) // H), int((B[3] - B[1]) // H)
yy, xx = np.mgrid[0:boy, 0:en]
g = nd.map_coordinates(S, [(yy + .5) * H / PX - .5, (xx + .5) * H / PX - .5], order=1, mode="nearest")
aralik, bayt = [], bytearray()
for i in range(boy):
    dolu = np.where(g[i] < 100.5)[0]
    for r in np.split(dolu, np.where(np.diff(dolu) > 1)[0] + 1) if len(dolu) else []:
        aralik.append([i, int(r[0]), len(r)]); bayt += bytes(np.clip(np.round(g[i, r] * 2), 0, 201).astype("u1"))
# Enlem/boylam -> izgara (kucuk alanda dogrusal donusum yeterli)
no = [(la, lo) for la in np.linspace(40.637, 40.677, 6) for lo in np.linspace(29.942, 29.984, 6)]
A = np.array([[la - 40.6565, lo - 29.9625, 1] for la, lo in no]); U = np.array([ileri.transform(lo, la) for la, lo in no])
hedef = np.c_[(U[:, 0] - B[0]) / H, (B[3] - U[:, 1]) / H]
kat, *_ = np.linalg.lstsq(A, hedef, rcond=None)
print("izgara", len(bayt), "hucre, donusum hatasi en cok", round(float(abs(A @ kat - hedef).max() * H), 2), "m")
dip = dict(en=en, boy=boy, kat=[[float(f"{v:.8g}") for v in s] for s in kat.T], aralik=aralik,
           veri=base64.b64encode(bytes(bayt)).decode(), yuk=[round(h(f), 2) for f in range(0, 101)])
veri = dict(dip=dip, merkez=[40.6565, 29.9625], seviyeler=dict(sorted(seviyeler.items())))
(KOK / "app/data.js").write_text("// tools/mera_hesapla.py uretir. Veri: Copernicus Sentinel-2, ISU, (c) OpenStreetMap katkicilari (ODbL)\nconst GOL = "
    + json.dumps(veri, ensure_ascii=False, separators=(",", ":")) + ";\n", encoding="utf-8")
for m in seviyeler[85]["meralar"]: print(m)
