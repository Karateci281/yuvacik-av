"""Uygulamayi bu bilgisayarda acar ve dolulugu 6 saatte bir yeniler: python tools/sunucu.py"""
import threading, time
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import doluluk

def dongu():
    while True:
        try: print("Doluluk:", doluluk.guncelle(), flush=True); bekle = 6 * 3600
        except Exception as e: print("Doluluk alinamadi:", e, flush=True); bekle = 900
        time.sleep(bekle)

threading.Thread(target=dongu, daemon=True).start()
app = Path(__file__).resolve().parent.parent / "app"
print("http://localhost:8123", flush=True)
ThreadingHTTPServer(("127.0.0.1", 8123), partial(SimpleHTTPRequestHandler, directory=str(app))).serve_forever()
