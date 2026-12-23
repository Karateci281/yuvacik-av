"""ISU'nun yayinladigi Yuvacik doluluk oranini alir -> app/doluluk.json (son 30 gun)"""
import json, re, urllib.request
from pathlib import Path
URL = "https://www.isu.gov.tr/api/record-layout/under-banner-left-panel"
HEDEF = Path(__file__).resolve().parent.parent / "app/doluluk.json"

def kayitlar():
    r = urllib.request.Request(URL, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(r, timeout=20) as y:
        ham = json.load(y)["items"]
    gun = {}
    for x in ham:                       # tarihi bos satirlar eski/bozuk kayit
        t = (x.get("UpdateTime") or "")[:10]
        try: yuzde, m3 = float(x["Percentage"].replace(",", ".")), int(re.sub(r"\D", "", x["M3"].lower().replace("m3", "")))
        except (ValueError, KeyError, AttributeError): continue
        if t and 0 <= yuzde <= 105 and t not in gun: gun[t] = (yuzde, m3)
    return gun

def guncelle():
    son = sorted(kayitlar().items())[-30:]
    if not son: raise RuntimeError("ISU verisi bos geldi")
    HEDEF.write_text(json.dumps([dict(t=t, yuzde=y, m3=m) for t, (y, m) in son]), encoding="utf-8")
    return son[-1]

if __name__ == "__main__": print(guncelle())
