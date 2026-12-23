const $ = (id) => document.getElementById(id);
const [ENLEM, BOYLAM] = GOL.merkez;
const TR = "Europe/Istanbul";
const YON = ["K", "KD", "D", "GD", "G", "GB", "B", "KB"];
const TIP = {
  dere: "Gelen su yem taşır. Akıntının göle karıştığı sınırı dene.",
  burun: "Suya çıkan uç. Derine daha kısa atışla ulaşma ihtimalin yüksek.",
  koy: "Korunaklı su. Kıyıya yakın ve sakin noktalardan başla.",
  benim: "Kendi eklediğin nokta.",
};
const oku = (k, y) => { try { return JSON.parse(localStorage.getItem(k)) ?? y; } catch { return y; } };
const kac = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const renk = (p) => (p >= 70 ? "iyi" : p >= 50 ? "orta" : "zayif");

let hedef = oku("hedef", "levrek"); if (hedef && !TURLER[hedef]) hedef = null;
let tumSaatler = [], saatler = [], secSaat = 0, secMera = null, ekleme = false;
let benim = oku("noktalarim", []);
let doluluk = [], seviye = 85, denenen = null, seviyeAcik = false, dip = false;

// --- Harita ---
const harita = L.map("harita", { zoomControl: false, zoomSnap: 0.25 }).setView(GOL.merkez, 14);
L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
  { maxZoom: 19, maxNativeZoom: 18, attribution: "Uydu: Esri, Maxar · Kıyı: Copernicus, © OpenStreetMap · Hava: Open-Meteo" }).addTo(harita);
const dipKatman = L.layerGroup().addTo(harita);
const kiyi = L.polygon([], { color: "#7fe3d4", weight: 2, fillColor: "#1d5f78", fillOpacity: 0.3, interactive: false }).addTo(harita);
const atisKatman = L.layerGroup().addTo(harita);
const katman = L.layerGroup().addTo(harita);
const sigdir = () => harita.fitBounds(L.polygon(GOL.seviyeler[100].kiyi).getBounds(), { paddingTopLeft: [10, 80], paddingBottomRight: [60, $("panel").offsetHeight + 20], animate: false });
// Noktayi, panelin ustunde kalan gorunur alanin ortasina getir
const ortala = (k) => { const z = Math.max(harita.getZoom(), 17);
  harita.setView(harita.unproject(harita.project(k, z).add([0, ($("panel").offsetHeight - 80) / 2]), z), z, { animate: false }); };

const suYuzde = () => denenen ?? doluluk.at(-1)?.yuzde ?? seviye;
const meralar = () => [...GOL.seviyeler[seviye].meralar, ...benim];

// --- Su seviyesi: doluluga en yakin 5'lik basamagin kiyisi ve meralari ---
function seviyeSec(yuzde) {
  seviye = Math.max(5, Math.min(100, Math.round(yuzde / 5) * 5));
  kiyi.setLatLngs(GOL.seviyeler[seviye].kiyi.map((k) => [k]));
  if (secMera && secMera.tip !== "benim") secMera = GOL.seviyeler[seviye].meralar.find((m) => m.id === secMera.id) ?? null;
  dipCiz();
}
function dipCiz() {
  dipKatman.clearLayers();
  if (!dip) return;
  for (const f of [75, 60, 45, 30, 15]) if (f < seviye)
    L.polygon(GOL.seviyeler[f].kiyi.map((k) => [k]), { color: "#fff", weight: 1.2, opacity: 0.75, dashArray: "4 4", fill: false, interactive: false }).addTo(dipKatman);
}
async function dolulukAl() {
  try {
    const r = await fetch("doluluk.json", { cache: "no-store" });
    if (!r.ok) throw new Error(r.status);
    doluluk = await r.json();
    if (doluluk.length && denenen == null) seviyeSec(doluluk.at(-1).yuzde);
  } catch { doluluk = []; }
  ciz();
}
const gunFarki = () => Math.floor((Date.now() - new Date(doluluk.at(-1).t + "T00:00:00+03:00")) / 86400000);
function dolulukCiz() {
  const son = doluluk.at(-1), b = $("doluluk");
  if (!son) { b.textContent = "Su ?"; return; }
  const hafta = doluluk.at(-8) ?? doluluk[0], fark = son.yuzde - hafta.yuzde;
  b.setAttribute("aria-label", `Su seviyesi, bugün %${son.yuzde}`);
  b.textContent = denenen != null ? `%${denenen} ise` : `Su %${son.yuzde} ${fark > 0 ? "↑" : fark < 0 ? "↓" : "→"}`;
}
function seviyeDetay() {
  const son = doluluk.at(-1), goster = denenen ?? son?.yuzde ?? seviye;
  let ust = "<p>Doluluk verisi alınamadı. Haritada varsayılan %85 seviyesi kullanılıyor.</p>";
  if (son) {
    const v = doluluk.map((x) => x.yuzde), a = Math.min(...v) - 1, u = Math.max(...v) + 1;
    const n = Math.max(1, v.length - 1);
    const xy = v.map((y, i) => `${(i / n) * 300},${56 - ((y - a) / (u - a)) * 52}`).join(" ");
    const eski = gunFarki();
    ust = `<p>${tarihYaz(son.t)}: <b>%${son.yuzde}</b>, ${(son.m3 / 1e6).toLocaleString("tr-TR", { maximumFractionDigits: 1 })} milyon m³ (İSU)${eski > 2 ? `. Bu veri ${eski} günlük.` : ""}</p>
      <svg viewBox="0 0 300 60" preserveAspectRatio="none" role="img" aria-label="Son ${v.length} kayıt: en düşük %${a + 1}, en yüksek %${u - 1}"><polyline points="${xy}" fill="none" stroke="#7fe3d4" stroke-width="2.5" vector-effect="non-scaling-stroke"/></svg>
      <div class="satir not"><span>${tarihYaz(doluluk[0].t)} · %${v[0]}</span><span>En düşük %${a + 1}, en yüksek %${u - 1}</span><span>%${son.yuzde}</span></div>`;
  }
  return `<h2>Su seviyesi</h2>${ust}
    <label for="kaydir">Su <b id="kyaz">%${goster}</b> olsaydı kıyı ve meralar:</label>
    <input id="kaydir" type="range" min="5" max="100" step="5" value="${seviye}">
    <div class="satir"><button data-is="dip" aria-pressed="${dip}">Dip çizgileri</button>${denenen != null && son ? '<button data-is="bugun">Bugüne dön</button>' : ""}<button data-is="seviyeKapat">Kapat</button></div>
    ${dip ? '<p class="not">Kesik çizgiler, su %75, 60, 45, 30 ve 15 iken kıyının olduğu yer. Çizgiler sıklaştıkça dip dikleşir.</p>' : ""}`;
}
// Kendi noktalarinda suya bakis yonu dip izgarasindan bulunur
const yonBellek = new Map();
function yonlu(m) {
  if (!m || m.yon != null) return m;
  const su = Math.round(suYuzde()), k = `${m.konum}|${su}`;
  if (!yonBellek.has(k)) yonBellek.set(k, suYonu(m.konum, su) ?? undefined);
  return { ...m, yon: yonBellek.get(k) };
}
const meraPuani = (m) => { const s = saatler[secSaat]; return s ? toplam(s, yonlu(m), hedef) : null; };
function ruzgarCiz(s) {
  const e = $("ruzgar"); e.hidden = !s; if (!s) return;
  e.setAttribute("aria-label", `Rüzgâr ${yonYaz(s.yon)} yönünden, saatte ${Math.round(s.ruzgar)} km`);
  e.innerHTML = `<svg viewBox="0 0 24 24" width="24" height="24" style="transform:rotate(${s.yon + 180}deg)"><path d="M12 2l6 9h-4v11h-4V11H6z" fill="currentColor"/></svg><span>${Math.round(s.ruzgar)} km/s</span>`;
}

function haritaCiz() {
  katman.clearLayers();
  for (const m of meralar()) {
    const p = meraPuani(m);
    const icon = L.divIcon({ className: "", iconSize: [34, 34],
      html: `<div class="isaret ${p == null ? "" : renk(p)} ${m.tip} ${m === secMera ? "secili" : ""}">${p ?? "•"}</div>` });
    L.marker(m.konum, { icon, title: m.ad, alt: m.ad, zIndexOffset: m === secMera ? 1000 : 0 })
      .on("click", () => { secMera = m; seviyeAcik = false; ciz(); ortala(m.konum); }).addTo(katman);
  }
}

// --- Hava ---
function isle(j) {
  const h = j.hourly, simdi = Date.now();
  tumSaatler = h.time.map((t, i) => ({
    t: t * 1000, isi: h.temperature_2m[i], basinc: h.pressure_msl[i],
    egilim: i >= 3 ? h.pressure_msl[i] - h.pressure_msl[i - 3] : 0,
    ruzgar: h.wind_speed_10m[i], yon: h.wind_direction_10m[i],
    bulut: h.cloud_cover[i], yagis: h.precipitation[i],
  })).filter((s) => s.isi != null && s.basinc != null);
  saatler = tumSaatler.filter((s) => s.t > simdi - 3600000);
  for (const s of saatler) s.p = saatPuani(s, ENLEM, BOYLAM);
  secSaat = 0;
}
async function havaAl() {
  const u = `https://api.open-meteo.com/v1/forecast?latitude=${ENLEM}&longitude=${BOYLAM}` +
    "&hourly=temperature_2m,pressure_msl,wind_speed_10m,wind_direction_10m,cloud_cover,precipitation" +
    "&past_days=7&forecast_days=5&timeformat=unixtime&timezone=Europe%2FIstanbul";
  let not = "";
  try {
    const r = await fetch(u);
    if (!r.ok) throw new Error(r.status);
    const j = await r.json();
    isle(j);
    try { localStorage.setItem("hava", JSON.stringify({ zaman: Date.now(), j })); } catch {}
  } catch {
    const k = oku("hava", null);
    if (k) { isle(k.j); not = `İnternet yok, ${saatYaz(k.zaman, true)} tarihli tahmin`; }
    if (!saatler.length) not = "Hava alınamadı. İnternetini kontrol edip sayfayı yenile.";
  }
  $("ipucu").dataset.hata = not;
  ipucuCiz(); ciz();
}

// --- Yazilar ---
const bicim = (o) => new Intl.DateTimeFormat("tr-TR", { timeZone: TR, ...o });
const saatYaz = (t, gunlu) => bicim({ hour: "2-digit", minute: "2-digit", ...(gunlu && { day: "numeric", month: "short" }) }).format(t);
const gunAnahtar = (t) => bicim({ day: "numeric", month: "numeric" }).format(t);
const gunYaz = (t) => bicim({ weekday: "short", day: "numeric" }).format(t);
const yonYaz = (d) => YON[Math.round(d / 45) % 8];

function ipucuCiz() {
  const hata = $("ipucu").dataset.hata;
  $("ipucu").textContent = ekleme ? "Eklemek istediğin yere haritada dokun" : hata;
  $("ipucu").hidden = !ekleme && !hata;
}

function neden(s, m) {
  const g = [];
  if (s.p.isik >= 0.7) g.push("gün doğumu/batımına yakın");
  g.push(s.egilim <= -0.7 ? "basınç düşüyor" : s.egilim >= 0.7 ? "basınç yükseliyor" : "basınç sabit");
  if (s.p.ay >= 0.8) g.push("ay konumu uygun");
  if (s.ruzgar > 30) g.push("rüzgâr çok sert");
  else if (s.ruzgar >= 4 && m?.yon != null) {
    const k = kiyiPuani(s, m.yon);
    if (k > 0.66) g.push("rüzgâr bu kıyıya vuruyor"); else if (k < 0.34) g.push("rüzgâr kıyıdan açığa esiyor");
  }
  if (s.yagis > 0) g.push("yağış var");
  const y = g.join(", ");
  return y.charAt(0).toLocaleUpperCase("tr") + y.slice(1) + ".";
}

const tarihYaz = (g) => bicim({ day: "numeric", month: "short" }).format(new Date(g + "T12:00:00+03:00"));
function ciz() {
  haritaCiz(); dolulukCiz();
  const s = saatler[secSaat];
  ruzgarCiz(s);
  if (!s) { $("hava").textContent = "Hava bilgisi yok"; $("saatler").innerHTML = $("gunler").innerHTML = ""; }
  else {
    const gp = toplam(s, null, hedef);
    $("gpuan").textContent = gp; $("gpuan").className = "puan " + renk(gp);
    $("hava").textContent = `${saatYaz(s.t)} · ${Math.round(s.isi)}° · ${yonYaz(s.yon)} ${Math.round(s.ruzgar)} km/s · ${Math.round(s.basinc)} hPa`;
    const gunler = [...new Map(saatler.map((x) => [gunAnahtar(x.t), x.t])).entries()];
    const secGun = gunAnahtar(s.t);
    $("gunler").innerHTML = gunler.map(([k, t]) => {
      const en = Math.max(...saatler.filter((x) => gunAnahtar(x.t) === k).map((x) => toplam(x, null, hedef)));
      return `<button data-gun="${k}" aria-pressed="${k === secGun}">${gunYaz(t)} <b>${en}</b></button>`;
    }).join("");
    $("saatler").innerHTML = saatler.map((x, i) => gunAnahtar(x.t) !== secGun ? "" : (() => {
      const p = toplam(x, null, hedef);
      return `<button data-saat="${i}" aria-pressed="${i === secSaat}" aria-label="${saatYaz(x.t)}, puan ${p}"><span>${p}</span><i class="${renk(p)}" style="height:${p * 0.45}px"></i>${saatYaz(x.t).slice(0, 2)}</button>`;
    })()).join("");
  }
  detayCiz(s);
}

function yasakYaz(t) {
  const T = TURLER[hedef]; if (!T || !yasakMi(hedef, t)) return "";
  const [, [a, g]] = T.yasak, ay = bicim({ month: "long" }).format(new Date(Date.UTC(2026, a - 1, 15)));
  return `<p class="uyari">${T.ad} av yasağı ${g} ${ay} gününe kadar sürüyor.</p>`;
}
function hedefYaz(t) {
  const T = TURLER[hedef]; if (!T) return "";
  return `${yasakYaz(t)}<p>${T.yem} <span class="not">En az ${T.boy} cm, en fazla ${T.miktar}.</span></p>`;
}

function detayCiz(s) {
  atisKatman.clearLayers();
  $("gunler").hidden = $("saatler").hidden = seviyeAcik; // harita gorunsun
  if (seviyeAcik) $("detay").innerHTML = seviyeDetay();
  else if (secMera) {
    const m = secMera, p = meraPuani(m), [a, b] = m.konum;
    const at = atisBul(m, suYuzde(), hedef, s?.t ?? Date.now(), s);
    if (at) {
      L.polyline([m.konum, at.nokta], { color: "#fff", weight: 3, interactive: false }).addTo(atisKatman);
      L.circleMarker(at.nokta, { radius: 7, color: "#fff", weight: 3, fillColor: "#e58f76", fillOpacity: 1, interactive: false }).addTo(atisKatman);
    }
    $("detay").innerHTML = `<div class="satir"><h2>${kac(m.ad)}</h2>${p == null ? "" : `<span class="puan ${renk(p)}">${p}</span>`}</div>
      ${yasakYaz(s?.t ?? Date.now())}${atisYaz(at)}
      <p>${TIP[m.tip]}${m.yol != null ? ` En yakın yol veya patika kuş uçuşu ${m.yol} m.` : ""}</p>${s ? `<p>${neden(s, yonlu(m))}</p>` : ""}
      <div class="satir"><a class="ana" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=${a},${b}">Yol tarifi</a>
      ${m.tip === "benim" ? '<button data-is="sil">Sil</button>' : ""}<button data-is="yaz">Av yaz</button><button data-is="kapat">Listeye dön</button></div>`;
  } else {
    const l = meralar().map((m) => [m, meraPuani(m)]).sort((x, y) => y[1] - x[1]).slice(0, 4);
    const esit = s && s.ruzgar < 4 && !hedef;
    $("detay").innerHTML = `${s ? `<h2>${saatYaz(s.t)} için ${esit ? "meralar" : "öne çıkanlar"}</h2><p>${neden(s)}${esit ? " Rüzgâr çok hafif, kıyılar arasında puan farkı yok." : ""}</p>` : "<h2>Meralar</h2>"}
      ${hedefYaz(s?.t ?? Date.now())}
      <div class="liste">${l.map(([m, p]) => `<button data-mera="${m.id}">${kac(m.ad)} <b>${p ?? ""}</b></button>`).join("")}</div>
      <p class="not">Puan kaba bir tahmindir, balık tutma yüzdesi değildir.</p>`;
  }
}

// --- Etkilesim ---
$("gunler").onclick = (e) => {
  const b = e.target.closest("button"); if (!b) return;
  // Secilen gunun en yuksek puanli saatine git
  let en = -1;
  saatler.forEach((x, i) => { if (gunAnahtar(x.t) === b.dataset.gun && (en < 0 || toplam(x, null, hedef) > toplam(saatler[en], null, hedef))) en = i; });
  secSaat = en; ciz();
  $("saatler").querySelector('[aria-pressed="true"]')?.scrollIntoView({ inline: "center", block: "nearest" });
};
$("saatler").onclick = (e) => { const b = e.target.closest("button"); if (b) { secSaat = +b.dataset.saat; ciz(); } };
$("detay").onclick = (e) => {
  const b = e.target.closest("button"); if (!b) return;
  if (b.dataset.is === "dip") { dip = !dip; dipCiz(); }
  else if (b.dataset.is === "bugun") { denenen = null; seviyeSec(doluluk.at(-1).yuzde); }
  else if (b.dataset.is === "yaz") { formAc(null, false); return; }
  else if (b.dataset.is === "seviyeKapat") seviyeAcik = false;
  else if (b.dataset.mera) { secMera = meralar().find((m) => m.id === b.dataset.mera); ciz(); ortala(secMera.konum); return; }
  else if (b.dataset.is === "sil") { if (!confirm(`"${secMera.ad}" silinsin mi?`)) return; benim = benim.filter((m) => m !== secMera); sakla(); secMera = null; }
  else secMera = null;
  ciz();
};
$("hedef").innerHTML = '<option value="">Genel</option>' + Object.entries(TURLER).map(([k, T]) => `<option value="${k}">${T.ad}</option>`).join("");
$("hedef").value = hedef ?? "";
$("hedef").onchange = (e) => { hedef = e.target.value || null; try { localStorage.setItem("hedef", JSON.stringify(hedef)); } catch {} ciz(); };
$("doluluk").onclick = () => { seviyeAcik = !seviyeAcik; ciz(); };
$("detay").addEventListener("input", (e) => {
  if (e.target.id !== "kaydir") return;
  denenen = +e.target.value; $("kyaz").textContent = `%${denenen}`;
  seviyeSec(denenen); haritaCiz(); dolulukCiz();
});
$("detay").addEventListener("change", (e) => { if (e.target.id === "kaydir") { ciz(); $("kaydir").focus(); } });
function sakla() { try { localStorage.setItem("noktalarim", JSON.stringify(benim)); } catch { alert("Nokta telefona kaydedilemedi."); } }
$("ekle").onclick = () => { ekleme = !ekleme; $("ekle").setAttribute("aria-pressed", ekleme); ipucuCiz(); };
harita.on("click", (e) => {
  if (!ekleme) { if (secMera) { secMera = null; ciz(); } return; }
  $("ekle").click();
  const ad = prompt("Bu noktanın adı ne olsun?")?.trim();
  if (!ad) return;
  secMera = { id: "b" + Date.now(), ad, tip: "benim", konum: [+e.latlng.lat.toFixed(6), +e.latlng.lng.toFixed(6)] };
  benim.push(secMera); sakla(); ciz();
});
let ben;
$("konum").onclick = () => harita.locate({ setView: true, maxZoom: 16, enableHighAccuracy: true });
harita.on("locationfound", (e) => { ben?.remove(); ben = L.circleMarker(e.latlng, { radius: 8, color: "#fff", fillColor: "#2f7bff", fillOpacity: 1 }).addTo(harita); });
harita.on("locationerror", () => alert("Konum alınamadı. Telefonun konum iznini kontrol et."));

seviyeSec(seviye); ciz(); sigdir();
Promise.all([havaAl(), dolulukAl()]).then(sigdir);
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js");
