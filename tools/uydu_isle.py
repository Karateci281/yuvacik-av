"""Sentinel-2 goruntulerini ISU dolulugu ile eslestirip her noktanin hangi dolulukta su altina
girdigini bulur -> tools/seviye.npz. Yilda bir iki kez calistirmak yeter, sonra mera_hesapla.py.
Kullanim: python tools/uydu_isle.py [cikti.npz]
Gereken paketler: numpy scipy scikit-image rasterio pyproj"""
import concurrent.futures as cf, datetime, json, os, sys, urllib.request
from pathlib import Path
import numpy as np, rasterio
from pyproj import Transformer
from rasterio.windows import from_bounds
from scipy import ndimage as nd
from skimage.draw import polygon
from skimage.morphology import dilation, disk, erosion
from shapely.geometry import LineString
from shapely.ops import linemerge, polygonize
import doluluk

KOK = Path(__file__).resolve().parent.parent
K = 3                                   # 10 m pikseli 3'e bol
os.environ.update(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR", GDAL_HTTP_TIMEOUT="20", GDAL_HTTP_MAX_RETRY="2")
T = Transformer.from_crs(4326, 32635, always_xy=True)
x0, y0 = T.transform(29.942, 40.637); x1, y1 = T.transform(29.984, 40.677)
B = [np.floor(x0 / 20) * 20 - 100, np.floor(y0 / 20) * 20 - 100, np.ceil(x1 / 20) * 20 + 100, np.ceil(y1 / 20) * 20 + 100]

def ara(yil):
    g = json.dumps(dict(collections=["sentinel-2-l2a"], intersects=dict(type="Point", coordinates=[29.9625, 40.6545]),
        datetime=f"{yil}-01-01T00:00:00Z/{yil}-12-31T23:59:59Z", query={"eo:cloud_cover": {"lt": 20}}, limit=200)).encode()
    r = urllib.request.Request("https://earth-search.aws.element84.com/v1/search", g, {"Content-Type": "application/json"})
    with urllib.request.urlopen(r, timeout=45) as y: return json.load(y)["features"]

def indir(a):
    gun, dol, x = a; p = x["properties"]; o = []
    try:
        for b in ("green", "nir", "scl"):
            with rasterio.open(x["assets"][b]["href"]) as s: o.append(s.read(1, window=from_bounds(*B, s.transform)))
    except Exception as e: print("atlandi", gun, str(e)[:80]); return None
    kay = 0 if p.get("earthsearch:boa_offset_applied") or float(p.get("s2:processing_baseline", "0")) < 4 else 1000
    g, n = (np.clip(q.astype("f4") - kay, 1, None) for q in o[:2])
    return dol, (g - n) / (g + n), np.kron(np.isin(o[2], [3, 8, 9, 10]), np.ones((2, 2), bool))

def main(cikti):
    D = {t: y for t, (y, _) in doluluk.kayitlar().items()}
    with cf.ThreadPoolExecutor(4) as ex: ham = [x for l in ex.map(ara, range(2023, datetime.date.today().year + 1)) for x in l]
    is_, gor = [], set()
    for x in ham:
        gun = x["properties"]["datetime"][:10]
        if "35TQF" in x["id"] and gun in D and gun not in gor: gor.add(gun); is_.append((gun, D[gun], x))
    with cf.ThreadPoolExecutor(16) as ex: R = [r for r in ex.map(indir, is_) if r]
    f, w, bul = np.array([r[0] for r in R]), np.stack([r[1] for r in R]), np.stack([r[2] for r in R])

    rel = next(e for e in json.loads((KOK / "tools/yuvacik-osm.json").read_text(encoding="utf-8"))["elements"] if e["id"] == 2460262)
    gol = max(polygonize(linemerge([LineString([T.transform(g["lon"], g["lat"]) for g in m["geometry"]]) for m in rel["members"] if m["role"] == "outer"])), key=lambda p: p.area)
    xs, ys = np.array(gol.exterior.coords).T[:2]
    m = np.zeros(w.shape[1:], bool); rr, cc = polygon((B[3] - ys) / 10, (xs - B[0]) / 10, m.shape); m[rr, cc] = 1
    M, ic = dilation(m, disk(7)), erosion(m, disk(5))

    # Bulutlu ya da su alani doluluga uymayan goruntuleri ele
    alan = np.array([((q > 0) & M).sum() / 1e4 for q in w]); tamam = np.array([(b & M).sum() / M.sum() < .05 for b in bul])
    u = tamam & (alan > .3); tamam &= abs(alan - np.polyval(np.polyfit(f[u], alan[u], 3), f)) < .12
    I = np.where(tamam)[0]; I = I[np.argsort(f[I], kind="stable")]; F = f[I]

    def su_orani(i):                    # kiyi pikselinin ne kadari su
        su = np.median(w[i][ic & (w[i] > 0)]); kara = np.percentile(w[i][M & (w[i] < 0)], 75)
        return nd.zoom(np.clip((w[i] - kara) / (su - kara), 0, 1), K, order=1, grid_mode=True, mode="nearest").astype("f4")
    W = np.stack([su_orani(i) for i in I]); sifir = np.zeros((1,) + W.shape[1:], "f4")
    A, C = np.concatenate([sifir, np.cumsum(W, 0)]), np.concatenate([sifir, np.cumsum(1 - W, 0)])
    k = (A + C[-1] - C).argmin(0)       # kuru -> su gecisine en iyi uyan basamak
    L = nd.median_filter(np.concatenate([[F[0] - 1], (F[1:] + F[:-1]) / 2, [101]])[k], 3)
    L[~np.kron(M, np.ones((K, K), bool))] = 101
    np.savez_compressed(cikti, L=L, B=B, K=K)
    print(f"{len(R)} goruntuden {len(I)} tanesi kullanildi, doluluk %{F.min():.0f}-%{F.max():.0f}")

if __name__ == "__main__": main(sys.argv[1] if len(sys.argv) > 1 else KOK / "tools/seviye.npz")
