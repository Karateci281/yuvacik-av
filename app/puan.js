// Av puani: genel balikcilik kabullerine dayanan kaba bir siralama (0-100).
// Yakalama yuzdesi DEGILDIR. Agirliklari buradan degistirebilirsin.
const AGIRLIK = { isik: 25, basinc: 20, ruzgar: 15, ay: 15, gok: 10, kiyi: 15 };

const aciFarki = (a, b) => Math.abs(((a - b + 540) % 360) - 180);
const sinirla = (x) => Math.max(0, Math.min(1, x));

// s: {t(ms), basinc, egilim(3 saatlik hPa), ruzgar(km/s), yon, bulut, yagis}
function saatPuani(s, enlem, boylam) {
  const d = new Date(s.t + 30 * 60000), saat = 3600000; // saat diliminin ortasi
  const g = SunCalc.getTimes(d, enlem, boylam);
  const uzak = Math.min(Math.abs(d - g.sunrise), Math.abs(d - g.sunset)) / saat;
  const gece = d < g.sunrise || d > g.sunset;
  const isik = uzak <= 1 ? 1 : uzak <= 2 ? 0.7 : gece ? 0.35 : 0.3;

  const e = s.egilim;
  const basinc = e <= -3 ? 0.6 : e <= -0.7 ? 1 : e < 0.7 ? 0.75 : e < 2 ? 0.45 : 0.25;
  const r = s.ruzgar;
  const ruzgar = r < 4 ? 0.5 : r <= 20 ? 1 : r <= 30 ? 0.5 : 0.1;

  // Solunar: ay tepedeyken/ayak altindayken (buyuk), dogus-batisinda (kucuk)
  const h = (x) => SunCalc.getMoonPosition(new Date(x), enlem, boylam).altitude;
  const once = h(d - saat), simdi = h(+d), sonra = h(+d + saat);
  const tepe = (simdi - once) * (sonra - simdi) <= 0;
  const ufuk = once * sonra <= 0;
  const evre = SunCalc.getMoonIllumination(d).phase; // 0 yeni, .5 dolunay
  const evreGucu = Math.abs(Math.cos(2 * Math.PI * evre));
  const ay = sinirla((tepe ? 0.7 : ufuk ? 0.5 : 0.2) + 0.3 * evreGucu);

  const gok = s.yagis > 2 ? 0.2 : s.yagis > 0 ? 0.8 : gece ? 0.5 : 0.4 + 0.6 * (s.bulut / 100);
  s.vakit = { uzak, gece };
  return { isik, basinc, ruzgar, ay, gok };
}

// Ruzgarin dalga vurdugu kiyi yem toplar. yon: kiyidan suya bakis yonu; ruzgar yonu: estigi yer
function kiyiPuani(s, yon) {
  if (yon == null || s.ruzgar < 4) return 0.5;
  // Hafif ruzgarda etki az, 15 km/s ve ustunde tam
  return 0.5 + (0.5 - aciFarki(s.yon, yon) / 180) * Math.min(1, s.ruzgar / 15);
}

// m: mera (yoksa golun geneli), tur: TURLER anahtari (yoksa genel puan)
function toplam(s, m = null, tur = null) {
  const p = { ...s.p }, T = TURLER[tur];
  let kiyi = kiyiPuani(s, m?.yon);
  if (T) {
    const { uzak, gece } = s.vakit, taban = gece ? T.isik.gece : T.isik.gunduz;
    p.isik = uzak <= 1 ? T.isik.alaca : uzak <= 2 ? (T.isik.alaca + taban) / 2 : taban;
    if (m) kiyi = (kiyi + (T.mera[m.tip] ?? 0.5)) / 2;
  }
  let t = AGIRLIK.kiyi * kiyi;
  for (const k in p) t += AGIRLIK[k] * p[k];
  if (T) t *= 0.7 + 0.3 * T.mevsim[Math.floor(ayGun(s.t) / 100) - 1];
  return Math.round(t);
}
