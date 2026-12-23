// Av defteri. Kayitlar ve fotograflar yalnizca bu cihazda (IndexedDB) durur.
const vt = new Promise((tamam, hata) => {
  const r = indexedDB.open("yuvacik", 1);
  r.onupgradeneeded = () => r.result.createObjectStore("av", { keyPath: "id" });
  r.onsuccess = () => tamam(r.result); r.onerror = () => hata(r.error);
});
vt.catch(() => {});
async function islem(yaz, f) {
  const d = await vt;
  return new Promise((tamam, hata) => {
    const t = d.transaction("av", yaz ? "readwrite" : "readonly"), r = f(t.objectStore("av"));
    t.oncomplete = () => tamam(r?.result); t.onerror = t.onabort = () => hata(t.error);
  });
}
const kayitlar = async () => (await islem(false, (o) => o.getAll())).sort((a, b) => b.t - a.t);

const D = $("defter");
let form = null; // { eski, bos, foto }

// O saatin havasi, puani ve su seviyesi
function kosullar(t, mera, tur) {
  const s = tumSaatler.find((x) => t >= x.t && t < x.t + 3600000), o = {};
  if (s) {
    s.p ??= saatPuani(s, ENLEM, BOYLAM);
    const { isi, basinc, egilim, ruzgar, yon, bulut, yagis } = s;
    o.hava = { isi, basinc, egilim: +egilim.toFixed(1), ruzgar, yon, bulut, yagis };
    o.puan = toplam(s, yonlu(mera), tur);
  }
  const g = new Intl.DateTimeFormat("en-CA", { timeZone: TR }).format(t);
  const su = doluluk.filter((x) => x.t <= g).at(-1);
  if (su && Date.parse(g) - Date.parse(su.t) <= 3 * 86400000) o.su = su.yuzde;
  return o;
}
const sayiYaz = (x) => x.toLocaleString("tr-TR");
const turAd = (k) => (k.bos ? `Boş döndüm${TURLER[k.tur] ? ` (${TURLER[k.tur].ad})` : ""}` : TURLER[k.tur]?.ad ?? (k.tur || "Balık"));
const kosulYaz = (k) => [k.hava && `${Math.round(k.hava.isi)}°, ${yonYaz(k.hava.yon)} ${Math.round(k.hava.ruzgar)} km/s, ${Math.round(k.hava.basinc)} hPa`, k.su != null && `su %${k.su}`, k.puan != null && `puan ${k.puan}`].filter(Boolean).join(" · ");
const gecerliFoto = (f) => typeof f === "string" && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(f);

async function listeCiz() {
  form = null;
  let l;
  try { l = await kayitlar(); }
  catch { D.innerHTML = '<div class="sayfa"><h2>Av defteri</h2><p>Kayıtlar bu tarayıcıda açılamadı. Gizli sekmedeysen normal sekmede aç.</p><button data-d="kapat">Kapat</button></div>'; return; }
  const av = l.filter((k) => !k.bos), adet = av.reduce((a, k) => a + (k.adet || 1), 0);
  D.innerHTML = `<div class="sayfa">
    <div class="satir"><h2>Av defteri</h2><button data-d="kapat">Kapat</button></div>
    <div class="alanlar"><button class="ana" data-d="yeni">Balık tuttum</button><button data-d="bos">Boş döndüm</button></div>
    ${l.length ? `<p>${adet} balık, ${l.length - av.length} boş av.</p>` : "<p>Henüz kayıt yok. Boş döndüğün avları da yaz: neyin işe yaramadığını bilmek tahmini düzeltir.</p>"}
    ${l.map((k) => `<button class="kayit" data-k="${kac(k.id)}"><b>${kac(turAd(k))}${k.adet > 1 ? ` × ${k.adet}` : ""}${k.boy ? `, ${sayiYaz(k.boy)} cm` : ""}${k.kilo ? `, ${sayiYaz(k.kilo)} kg` : ""}</b>
      <span>${saatYaz(k.t, true)}${k.mera ? ` · ${kac(k.mera.ad)}` : ""}${k.yem ? ` · ${kac(k.yem)}` : ""}</span><span class="not">${kac(kosulYaz(k))}</span>
      ${gecerliFoto(k.foto) ? `<img src="${k.foto}" alt="">` : ""}</button>`).join("")}
    <h2>Yedek</h2><p class="not">Kayıtların ve noktaların yalnızca bu telefonda. Arada bir yedek alıp güvenli bir yerde sakla.${yedekYaz()}</p>
    <div class="alanlar"><button data-d="yedekle">Yedek al</button><button data-d="yukle">Yedekten yükle</button></div>
    <input type="file" id="yedekDosya" accept=".json,application/json" hidden></div>`;
}
const yedekYaz = () => { const t = oku("sonYedek", null); return t ? ` Son yedek: ${saatYaz(t, true)}.` : ""; };

function formAc(eski, bos) {
  const k = eski ?? { t: Date.now(), tur: hedef ?? "levrek", adet: 1, bos, mera: secMera && { id: secMera.id } };
  form = { eski, bos: !!k.bos, foto: k.foto ?? null };
  const bilinen = !k.tur || TURLER[k.tur], ms = meralar();
  const kayitli = eski?.mera; // eski kaydin merasi bugunku listede olmayabilir
  const yerel = new Date(k.t - new Date(k.t).getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  D.innerHTML = `<form class="sayfa">
    <h2>${eski ? "Kaydı düzenle" : form.bos ? "Boş dönen av" : "Yeni av"}</h2>
    <div class="alanlar">
      ${form.bos ? `<label class="tam">Aradığın balık<select name="tur"><option value="">Belirtmedim</option>${Object.entries(TURLER).map(([a, T]) => `<option value="${a}" ${a === k.tur ? "selected" : ""}>${T.ad}</option>`).join("")}</select></label>` : `<label>Balık<select name="tur">${Object.entries(TURLER).map(([a, T]) => `<option value="${a}" ${a === k.tur ? "selected" : ""}>${T.ad}</option>`).join("")}<option value="diger" ${bilinen ? "" : "selected"}>Diğer</option></select></label>
      <label>Adet<input name="adet" type="number" inputmode="numeric" min="1" max="99" value="${+k.adet || 1}"></label>
      <label class="tam" id="digerAlan" ${bilinen ? "hidden" : ""}>Balığın adı<input name="diger" maxlength="40" value="${bilinen ? "" : kac(k.tur)}"></label>
      <label>En büyüğü (cm)<input name="boy" type="number" inputmode="decimal" min="1" max="300" step="any" value="${k.boy ?? ""}"></label>
      <label>Ağırlığı (kg)<input name="kilo" type="number" inputmode="decimal" min="0.01" max="200" step="any" value="${k.kilo ?? ""}"></label>`}
      <label class="tam">Mera<select name="mera"><option value="">Belirtmedim</option>${kayitli ? '<option value="*" selected>' + kac(kayitli.ad) + "</option>" : ""}${ms.map((m) => `<option value="${m.id}" ${!kayitli && k.mera?.id === m.id ? "selected" : ""}>${kac(m.ad)}</option>`).join("")}</select></label>
      <label class="tam">Yem<input name="yem" maxlength="60" value="${kac(k.yem ?? "")}" placeholder="Solucan, silikon, kaşık…"></label>
      <label class="tam">Tarih ve saat<input name="t" type="datetime-local" required value="${yerel}"></label>
      <label class="tam">Not<textarea name="not" rows="2" maxlength="500">${kac(k.not ?? "")}</textarea></label>
      <label class="tam">Fotoğraf<input name="foto" type="file" accept="image/*"></label>
    </div>
    <div id="onizle"></div>
    <p class="not">Hava, basınç ve su seviyesi kendiliğinden eklenir.</p>
    <button class="ana">Kaydet</button>
    <div class="satir"><button type="button" data-d="liste">Vazgeç</button>${eski ? '<button type="button" data-d="sil">Kaydı sil</button>' : ""}</div></form>`;
  onizle();
  if (!D.open) D.showModal();
  D.scrollTop = 0;
}
function onizle() {
  $("onizle").innerHTML = gecerliFoto(form.foto) ? `<img class="onizle" src="${form.foto}" alt="Seçilen fotoğraf"><br><button type="button" data-d="fotoSil">Fotoğrafı kaldır</button>` : "";
}
// Kucultulur; yeniden cizildigi icin fotografin icindeki konum bilgisi de silinir
async function kucult(dosya) {
  const u = URL.createObjectURL(dosya);
  try {
    const i = new Image(); i.src = u; await i.decode();
    const o = Math.min(1, 1280 / Math.max(i.naturalWidth, i.naturalHeight)), c = document.createElement("canvas");
    c.width = Math.round(i.naturalWidth * o); c.height = Math.round(i.naturalHeight * o);
    c.getContext("2d").drawImage(i, 0, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", 0.8);
  } finally { URL.revokeObjectURL(u); }
}

async function kaydet(f) {
  const v = (n) => f.elements[n]?.value.trim() || "", sayi = (n) => (v(n) ? +v(n) : null);
  const t = new Date(v("t")).getTime(), e = form.eski;
  if (!t) return alert("Tarih ve saati gir.");
  if (t > Date.now() + 3600000) return alert("Tarih ileride olamaz.");
  const m = v("mera") === "*" ? e.mera : meralar().find((x) => x.id === v("mera"));
  const k = { id: e?.id ?? "a" + Date.now(), t, bos: form.bos, yem: v("yem"), not: v("not"), foto: form.foto,
    mera: m ? { id: m.id, ad: m.ad, tip: m.tip, yon: m.yon, konum: m.konum } : null };
  if (k.bos) k.tur = v("tur") || null;
  else Object.assign(k, { tur: v("tur") === "diger" ? v("diger") || "Balık" : v("tur"), adet: sayi("adet") ?? 1, boy: sayi("boy"), kilo: sayi("kilo") });
  const yeni = kosullar(t, k.mera, TURLER[k.tur] ? k.tur : null);
  // Eski kaydin havasi artik elimizde yoksa kayitli degerleri koru
  if (e && e.t === t) for (const a of ["hava", "puan", "su"]) yeni[a] ??= e[a];
  Object.assign(k, yeni);
  try { await islem(true, (o) => o.put(k)); }
  catch { return alert("Kayıt saklanamadı. Telefonda yer kalmamış olabilir."); }
  navigator.storage?.persist?.().catch(() => {});
  await listeCiz();
}

async function yedekle() {
  const veri = JSON.stringify({ tur: "yuvacik-yedek", surum: 1, zaman: Date.now(), noktalar: benim, av: await kayitlar() });
  const ad = `yuvacik-yedek-${new Intl.DateTimeFormat("en-CA", { timeZone: TR }).format(Date.now())}.json`;
  const dosya = new File([veri], ad, { type: "application/json" });
  let bitti = false;
  if (matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [dosya] })) {
    try { await navigator.share({ files: [dosya] }); bitti = true; }
    catch (e) { if (e.name === "AbortError") return; }
  }
  if (!bitti) {
    const a = document.createElement("a"); a.href = URL.createObjectURL(dosya); a.download = ad;
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }
  try { localStorage.setItem("sonYedek", JSON.stringify(Date.now())); } catch {}
  await listeCiz();
}
// Yedek dosyasi disaridan gelir: yalnizca beklenen alanlar, beklenen turde alinir
const yazi = (x, n) => (typeof x === "string" ? x.slice(0, n) : "");
const sayiMi = (x) => (Number.isFinite(x) ? x : null);
const konumMu = (k) => Array.isArray(k) && k.length === 2 && k.every(Number.isFinite);
function temizle(k) {
  if (!k || !/^a\d+$/.test(k.id) || !Number.isFinite(k.t)) return null;
  const h = k.hava, m = k.mera;
  const o = { id: k.id, t: k.t, bos: !!k.bos, yem: yazi(k.yem, 60), not: yazi(k.not, 500), foto: gecerliFoto(k.foto) ? k.foto : null,
    mera: m && konumMu(m.konum) ? { id: yazi(m.id, 30), ad: yazi(m.ad, 80), tip: yazi(m.tip, 10), yon: sayiMi(m.yon) ?? undefined, konum: m.konum } : null };
  if (o.bos) o.tur = TURLER[k.tur] ? k.tur : null;
  else Object.assign(o, { tur: yazi(k.tur, 40), adet: sayiMi(k.adet) ?? 1, boy: sayiMi(k.boy), kilo: sayiMi(k.kilo) });
  const alan = ["isi", "basinc", "egilim", "ruzgar", "yon", "bulut", "yagis"];
  if (h && alan.every((a) => Number.isFinite(h[a]))) o.hava = Object.fromEntries(alan.map((a) => [a, h[a]]));
  if (Number.isFinite(k.puan)) o.puan = k.puan;
  if (Number.isFinite(k.su)) o.su = k.su;
  return o;
}
async function yedekYukle(dosya) {
  let j; try { j = JSON.parse(await dosya.text()); } catch {}
  if (j?.tur !== "yuvacik-yedek" || !Array.isArray(j.av) || !Array.isArray(j.noktalar)) return alert("Bu dosya Yuvacık yedeği değil.");
  const var_ = new Set((await kayitlar()).map((k) => k.id));
  const av = j.av.map(temizle).filter((k) => k && !var_.has(k.id));
  const nk = j.noktalar.filter((n) => n && /^b\d+$/.test(n.id) && konumMu(n.konum) && !benim.some((b) => b.id === n.id))
    .map((n) => ({ id: n.id, ad: yazi(n.ad, 80) || "Nokta", tip: "benim", konum: n.konum }));
  try { await islem(true, (o) => { av.forEach((k) => o.put(k)); }); } catch { return alert("Yedek yüklenemedi. Telefonda yer kalmamış olabilir."); }
  if (nk.length) { benim = [...benim, ...nk]; sakla(); }
  ciz(); await listeCiz();
  alert(`${av.length} av kaydı ve ${nk.length} nokta eklendi. Telefonda olanlara dokunulmadı.`);
}

$("defterAc").onclick = async () => { await listeCiz(); D.showModal(); };
D.addEventListener("submit", (e) => { e.preventDefault(); const b = e.submitter; if (b) b.disabled = true; kaydet(e.target).finally(() => { if (b) b.disabled = false; }); });
D.addEventListener("click", async (e) => {
  const b = e.target.closest("button"); if (!b) return;
  if (b.dataset.k) return formAc((await kayitlar()).find((k) => k.id === b.dataset.k), false);
  switch (b.dataset.d) {
    case "kapat": D.close(); break;
    case "yeni": formAc(null, false); break;
    case "bos": formAc(null, true); break;
    case "liste": await listeCiz(); break;
    case "fotoSil": form.foto = null; D.querySelector("[name=foto]").value = ""; onizle(); break;
    case "sil": if (confirm("Bu av kaydı silinsin mi?")) { await islem(true, (o) => o.delete(form.eski.id)); await listeCiz(); } break;
    case "yedekle": await yedekle(); break;
    case "yukle": $("yedekDosya").click(); break;
  }
});
D.addEventListener("change", async (e) => {
  if (e.target.name === "tur" && $("digerAlan")) $("digerAlan").hidden = e.target.value !== "diger";
  if (e.target.id === "yedekDosya" && e.target.files[0]) await yedekYukle(e.target.files[0]);
  if (e.target.name === "foto" && e.target.files[0]) {
    const bu = form;
    try { const f = await kucult(e.target.files[0]); if (form === bu) { form.foto = f; onizle(); } }
    catch { alert("Bu fotoğraf açılamadı."); }
  }
});
