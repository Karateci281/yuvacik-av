// Atis onerisi: dip izgarasindan, o gunku doluluga gore hangi yone ve kac metreye.
// Dip uydu goruntulerinden hesaplandi; birkac metre sasabilir, baligin yerini gostermez.
const dipIzgara = (() => {
  const { en, boy, aralik, veri } = GOL.dip, b = atob(veri), g = new Uint8Array(en * boy).fill(255);
  let n = 0;
  for (const [i, j, u] of aralik) for (let k = 0; k < u; k++) g[i * en + j + k] = b.charCodeAt(n++);
  return g;
})();
const M_ENLEM = 111050, M_BOYLAM = 111320 * Math.cos((GOL.merkez[0] * Math.PI) / 180);
const otele = ([a, b], m, yon) => [a + (m * Math.cos((yon * Math.PI) / 180)) / M_ENLEM, b + (m * Math.sin((yon * Math.PI) / 180)) / M_BOYLAM];
function yukseklik(yuzde) { const y = GOL.dip.yuk, i = Math.max(0, Math.min(99, Math.floor(yuzde))); return y[i] + (y[i + 1] - y[i]) * (yuzde - i); }
// Bu noktadaki derinlik (m); kuruysa ya da gol disiysa null
function derinlikAl([a, b], su) {
  const { en, boy, kat } = GOL.dip, x = a - 40.6565, y = b - 29.9625;
  const j = Math.floor(kat[0][0] * x + kat[0][1] * y + kat[0][2]), i = Math.floor(kat[1][0] * x + kat[1][1] * y + kat[1][2]);
  if (i < 0 || j < 0 || i >= boy || j >= en) return null;
  const v = dipIzgara[i * en + j] / 2;
  return v > 101 || v >= su ? null : yukseklik(su) - yukseklik(v);
}
// Kiyidan suya bakis yonu: cevredeki suyun agirlik merkezine dogru
function suYonu(k, su) {
  let x = 0, y = 0, n = 0;
  for (let r = 10; r <= 110; r += 10) for (let a = 0; a < 360; a += 10)
    if (derinlikAl(otele(k, r, a), su) != null) { x += r * r * Math.sin((a * Math.PI) / 180); y += r * r * Math.cos((a * Math.PI) / 180); n++; }
  return n ? ((Math.atan2(x, y) * 180) / Math.PI + 360) % 360 : null;
}

// Atis yonune gore ruzgar (km/s). karsi: + yuzune, - arkandan; yan: + sagdan, - soldan eser
function ruzgarBol(s, yon) {
  if (!s || s.ruzgar < 4) return { karsi: 0, yan: 0 };
  const a = ((s.yon - yon) * Math.PI) / 180;
  return { karsi: s.ruzgar * Math.cos(a), yan: s.ruzgar * Math.sin(a) };
}

function atisBul(m, su, tur, t, s = null) {
  const T = TURLER[tur], ay = Math.floor(ayGun(t) / 100) - 1;
  const [az, cok] = T?.derin[ay] ?? [3, 7], tamMenzil = T?.menzil ?? 35, dipte = !!T?.dipte;
  const yon = m.yon ?? suYonu(m.konum, su);
  if (yon == null) return null;
  let en = null;
  for (let a = -75; a <= 75; a += 15) {
    // Isin boyunca derinlikler; suya girdikten sonra karaya carpinca dur
    const rz = ruzgarBol(s, yon + a);
    // Kaba tahmin: karsidan ruzgar atisi kisaltir (agir dip takiminda yarisi kadar), arkadan biraz uzatir
    const oran = rz.karsi > 0 ? 1 - Math.min(0.5, rz.karsi * (dipte ? 0.007 : 0.014)) : 1 + Math.min(0.15, -rz.karsi * 0.006);
    const menzil = Math.max(10, Math.round((tamMenzil * oran) / 5) * 5);
    const d = []; let suda = false;
    for (let r = 5; r <= menzil; r += 5) {
      const x = derinlikAl(otele(m.konum, r, yon + a), su);
      if (x != null) suda = true; else if (suda) break;
      d.push([r, x]);
    }
    const su_ = d.filter(([, x]) => x != null);
    if (!su_.length) continue;
    const ic = su_.filter(([, x]) => x >= az && x <= cok);
    // Aranan derinlikte gecen metre ne kadar uzunsa o kadar iyi; esitse duz atis
    const uzak = Math.min(...su_.map(([, x]) => (x < az ? az - x : x > cok ? x - cok : 0)));
    const zor = Math.abs(a) / 15 + Math.max(0, rz.karsi) * 0.3 + Math.abs(rz.yan) * 0.3;
    const puan = ic.length ? ic.length * 10 - zor : -uzak * 10 - zor;
    if (en && puan <= en.puan) continue;
    const sec = ic.length ? ic : su_.filter(([, x]) => (x < az ? az - x : x > cok ? x - cok : 0) === uzak);
    const h = dipte ? sec[Math.floor(sec.length / 2)] : sec.at(-1);
    en = { puan, a, rz, tam: !!ic.length, dipte, yon: (yon + a + 360) % 360, mesafe: h[0], derin: h[1], yakin: sec[0][0], d1: Math.min(...sec.map((x) => x[1])), d2: Math.max(...sec.map((x) => x[1])), az, cok };
  }
  if (en) en.nokta = otele(m.konum, en.mesafe, en.yon);
  return en;
}

function atisYaz(at) {
  if (!at) return '<div class="atis"><b>Bu seviyede önünde su görünmüyor</b>Suya daha yakın bir yer seç.</div>';
  const u = Math.abs(at.a), taraf = at.a > 0 ? "sağa" : "sola";
  const nasil = u <= 15 ? "Düz karşıya" : u < 60 ? `Çapraz ${taraf}` : `Kıyıya paralel, ${taraf}`;
  const m = (x) => (x < 1 ? "1 m'den az" : `${Math.round(x)} m`);
  const aralik = Math.round(at.d1) === Math.round(at.d2) ? m(at.d2) : `${m(at.d1)} – ${m(at.d2)}`;
  const is = at.dipte ? `Yemi dibe bırak, orada derinlik yaklaşık ${m(at.derin)}.`
    : at.yakin < at.mesafe ? `Geri sararken ${at.mesafe} m ile ${at.yakin} m arasını tara, derinlik yaklaşık ${aralik}.` : `Orada derinlik yaklaşık ${m(at.derin)}.`;
  const { karsi, yan } = at.rz, r = [];
  if (karsi >= 10) r.push("Rüzgâr yüzüne esiyor, mesafeyi kısalttım.");
  else if (karsi <= -10) r.push("Rüzgâr arkandan, atış kolay.");
  if (Math.abs(yan) >= 12) r.push(`Rüzgâr ${yan > 0 ? "sağdan" : "soldan"} esiyor, misina ${yan > 0 ? "sola" : "sağa"} sürüklenir; biraz ${yan > 0 ? "sağa" : "sola"} nişan al.`);
  return `<div class="atis"><b>${nasil}, ${at.mesafe} m (${yonYaz(at.yon)})</b>${is}${at.tam ? "" : ` Aranan ${at.az}–${at.cok} m derinlik atış mesafende yok, en yakını bu.`}
    ${r.join(" ")} <span class="not">Yüzün suya dönükken. Dip hesabı birkaç metre şaşabilir.</span></div>`;
}
