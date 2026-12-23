// Yasak donem, boy ve miktar: 6/2 numarali Teblig (2024/21), Cizelge 5 ve 6, Kocaeli. Gecerlilik: 31.08.2028'e kadar.
// isik, mevsim, mera, menzil (m) ve derin (ay ay aranan derinlik, m) degerleri genel balikcilik kabulleridir (0-1); av defteri biriktikce ayarlanmali.
const TURLER = {
  levrek: { ad: "Levrek", boy: 18, miktar: "toplam 5 kg", yasak: [[3, 15], [4, 30]],
    isik: { alaca: 1, gunduz: 0.7, gece: 0.1 }, mera: { burun: 1, dere: 0.7, koy: 0.5 },
    mevsim: [0.4, 0.4, 0.6, 0.9, 1, 1, 0.7, 0.7, 1, 1, 0.7, 0.5],
    menzil: 30, dipte: false, derin: [[6, 12], [6, 12], [5, 10], [2, 5], [2, 5], [2, 6], [4, 8], [4, 8], [3, 7], [3, 7], [4, 9], [6, 12]],
    yem: "4–6 cm silikon, küçük döner kaşık veya solucan. Sürü gezer: birini tuttuysan aynı yere tekrar at." },
  turna: { ad: "Turna", boy: 40, miktar: "5 adet", yasak: [[12, 15], [3, 31]],
    isik: { alaca: 1, gunduz: 0.65, gece: 0.1 }, mera: { koy: 1, dere: 0.9, burun: 0.6 },
    mevsim: [0.8, 0.8, 0.7, 0.8, 0.7, 0.5, 0.3, 0.3, 0.7, 1, 1, 1],
    menzil: 45, dipte: false, derin: [[2, 6], [2, 5], [1, 4], [1, 3], [1, 4], [2, 5], [3, 7], [3, 7], [2, 5], [2, 5], [2, 5], [2, 6]],
    yem: "10–14 cm silikon, maket balık veya kaşık. Dişi misinayı keser, çelik köstek kullan." },
  yayin: { ad: "Yayın", boy: 90, miktar: "1 adet", yasak: [[3, 15], [6, 15]],
    isik: { alaca: 0.8, gunduz: 0.2, gece: 1 }, mera: { dere: 1, burun: 0.8, koy: 0.5 },
    mevsim: [0.1, 0.1, 0.2, 0.5, 0.8, 1, 1, 1, 0.9, 0.5, 0.2, 0.1],
    menzil: 45, dipte: true, derin: [[10, 18], [10, 18], [8, 15], [5, 12], [3, 8], [2, 7], [2, 7], [2, 7], [3, 9], [6, 12], [8, 15], [10, 18]],
    yem: "Solucan demeti veya iri silikon, dipte. Kalın takım kullan; suyun ılık olduğu geceler daha iyi." },
  sazan: { ad: "Sazan", boy: 40, miktar: "5 adet", yasak: [[3, 15], [6, 15]],
    isik: { alaca: 1, gunduz: 0.4, gece: 0.7 }, mera: { koy: 1, dere: 0.8, burun: 0.4 },
    mevsim: [0.2, 0.3, 0.7, 1, 1, 0.8, 0.6, 0.6, 1, 0.9, 0.4, 0.2],
    menzil: 50, dipte: true, derin: [[6, 12], [6, 12], [3, 7], [1, 4], [1, 4], [2, 5], [3, 7], [3, 7], [2, 6], [3, 7], [5, 10], [6, 12]],
    yem: "Mısır, hamur veya solucan, dip takımıyla. Aynı noktayı önceden yemle." },
};
const ayGun = (t) => { const [a, g] = new Intl.DateTimeFormat("en-US", { timeZone: "Europe/Istanbul", month: "numeric", day: "numeric" }).format(t).split("/"); return +a * 100 + +g; };
function yasakMi(tur, t) {
  const [b, s] = TURLER[tur].yasak.map(([a, g]) => a * 100 + g), x = ayGun(t);
  return b <= s ? x >= b && x <= s : x >= b || x <= s;
}
