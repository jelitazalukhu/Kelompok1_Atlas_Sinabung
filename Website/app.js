"use strict";
const $ = (id) => document.getElementById(id),
  esc = (x) =>
    String(x ?? "—").replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    ),
  num = (x) => Number(x).toLocaleString("id-ID", { maximumFractionDigits: 2 });
const map = L.map("map", {
  preferCanvas: false,
  minZoom: 5,
  maxZoom: 19,
}).setView([3.17, 98.392], 12);
map.attributionControl.setPrefix("Leaflet");
map.attributionControl.addAttribution(
  'BIG · Badan Geologi · <a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a>',
);
L.control.scale({ imperial: false }).addTo(map);
const data = {},
  groups = {},
  loading = {},
  villages = [],
  routes = new Map(),
  targets = new Map(),
  reg = [],
  marked = L.featureGroup().addTo(map);
let selected = null,
  bounds,
  base = null;
const localFiles = {};
function fetchJSON(path) {
  if (location.protocol !== "file:")
    return fetch(path).then((r) => {
      if (!r.ok) throw Error(path);
      return r.json();
    });
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = path.replace("data/", "offline/") + ".js";
    script.onload = () => {
      resolve(localFiles[path]);
      delete localFiles[path];
      script.remove();
    };
    script.onerror = () => {
      script.remove();
      reject(Error(path));
    };
    document.head.appendChild(script);
  });
}
async function dataset(n) {
  return (
    data[n] ||
    (loading[n] ||= fetchJSON("data/" + n + ".geojson")
      .then((j) => (data[n] = j.features))
      .catch((e) => {
        delete loading[n];
        throw e;
      }))
  );
}
const always = () => true;
function layer(
  id,
  n,
  label,
  swatch,
  order,
  on,
  filter = always,
  type = "area",
) {
  reg.push({ id, n, label, swatch, order, on, filter, type });
  map.createPane(id).style.zIndex = order;
}
layer("region", "kabupaten", "Kabupaten Karo", "#f4f1e6", 300, true);
layer("adm", "desa_kelurahan", "Batas desa", "#c7c4b6", 305, false);
layer("kec", "kecamatan", "Batas kecamatan", "#7d967c", 308, true);
layer("krb", "krb_pembanding", "KRB pembanding 2015", "#af8aa0", 310, false);
layer(
  "over",
  "desa_fokus",
  "Desa beririsan",
  "#e6dfcc",
  320,
  true,
  (p) => p.posisi === "Beririsan",
);
layer(
  "near",
  "desa_fokus",
  "Desa dekat kawasan",
  "#c6dcb7",
  321,
  true,
  (p) => p.posisi === "Dekat",
);
layer(
  "radius",
  "zona_pembatasan",
  "Radius 3 km · semua arah",
  "#df8274",
  330,
  true,
  (p) => p.radius_m == 3000,
);
layer(
  "sector",
  "zona_pembatasan",
  "Sektor selatan–timur · hingga 6 km",
  "#efb66e",
  331,
  true,
  (p) => p.radius_m == 6000,
);
layer(
  "water",
  "sungai",
  "Sungai dan aliran air",
  "#77aebc",
  340,
  true,
  always,
  "line",
);
layer("road", "jalan", "Jaringan jalan", "#bcb4a2", 342, true, always, "line");
layer(
  "route",
  "jalur_usulan",
  "Jalur usulan",
  "#167460",
  360,
  true,
  always,
  "line",
);
layer(
  "link",
  "penghubung_simpul",
  "Akses titik ke jalan",
  "#725e85",
  365,
  true,
  always,
  "line",
);
for (const [id, n, label, key, order, on, filter] of [
  ["place", "lokasi_permukiman", "Permukiman", "permukiman", 380, false],
  [
    "health",
    "fasilitas_kesehatan",
    "Fasilitas kesehatan",
    "puskesmas",
    382,
    false,
  ],
  [
    "fac",
    "balai_kantor_lapangan",
    "Balai, kantor, lapangan",
    "kantor",
    383,
    false,
  ],
  ["schools", "sekolah", "Sekolah", "sekolah", 384, false],
  ["bridge", "jembatan", "Jembatan", "jembatan", 385, false],
  ["origin", "asal_simulasi", "Titik asal simulasi", "asal", 410, true],
  [
    "school",
    "calon_titik_kumpul",
    "Sekolah calon titik kumpul",
    "kumpul_sekolah",
    420,
    true,
    (p) => ["SD", "SMP", "SMA", "SMK"].includes(p.jenis),
  ],
  [
    "office",
    "calon_titik_kumpul",
    "Kantor desa calon titik kumpul",
    "kumpul_kantor",
    421,
    true,
    (p) => p.jenis.includes("Kantor"),
  ],
  ["peak", "titik_gunung", "Puncak Sinabung", "puncak", 430, true],
])
  layer(id, n, label, key, order, on, filter, "point");
function pointIcon(key, size) {
  return L.icon({
    iconUrl: "assets/Ikon/" + key + ".svg",
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
}
function propsTable(obj) {
  return (
    "<dl>" +
    Object.entries(obj)
      .map(([k, v]) => "<dt>" + esc(k) + "</dt><dd>" + esc(v) + "</dd>")
      .join("") +
    "</dl>"
  );
}
function routeInfo(p) {
  return propsTable({
    "Kode jalur": p.id_rute,
    "Desa asal": p.desa_asal,
    Tujuan: p.calon_tujuan,
    "Jarak jalan": num(p.panjang_km) + " km",
    "Akses asal / tujuan":
      num(p.akses_asal_m) + " / " + num(p.akses_tujuan_m) + " m",
    "Dalam kawasan": num(p.panjang_dalam_zona_m) + " m",
    "Dalam KRB 2015": num(p.panjang_dalam_krb2015_m) + " m",
    "Aliran dipotong": p.aliran_dipotong,
    Status: p.status,
  });
}
function targetInfo(p) {
  return propsTable({
    Kode: p.id_tujuan,
    Fasilitas: p.nama,
    Jenis: p.jenis,
    Desa: p.desa_tujuan,
    "Jarak ke kawasan": num(p.jarak_zona_m) + " m",
    Status: p.status,
  });
}
function inspect(d, f, l) {
  const p = f.properties;
  if (d.type === "point" && d.order >= 410)
    l.bindTooltip(esc(p.id_tujuan || p.desa || p.nama), {
      permanent: true,
      direction: "right",
      offset: [10, 0],
      className: "place-label",
    });

  if (["over", "near"].includes(d.id)) {
    l.on("click", () => choose(p.kode));
    return;
  }
  if (d.id === "route" || d.id === "origin") {
    l.on("click", () => choose(p.kode_desa));
    return;
  }
  let content = ["school", "office"].includes(d.id)
    ? targetInfo(p)
    : propsTable(
        Object.fromEntries(
          Object.entries({
            Nama: p.nama,
            Jenis: p.jenis || p.tipe || p.waterway || p.highway,
            Kecamatan: p.kecamatan,
            Kelas: p.kelas,
            Keterangan: p.mekanisme || p.metode || p.keterangan,
            Jalur: p.id_rute,
            "Radius (m)": p.radius_m,
          }).filter(([, v]) => v != null),
        ),
      );
  l.bindPopup("<b>" + esc(d.label) + "</b>" + content);
}
function style(d, f) {
  let id = d.id;
  return {
    pane: id,
    color: d.swatch,
    weight:
      id === "route"
        ? selected
          ? 1.5
          : 3.2
        : id === "link"
          ? 2
          : d.type === "line"
            ? 1
            : 1.1,
    opacity: id === "route" && selected ? 0.35 : 0.9,
    fillOpacity: ["adm", "kec"].includes(id)
      ? 0
      : id === "region"
        ? base
          ? 0.09
          : 0.8
        : 0.56,
    dashArray: id === "link" ? "5 4" : id === "kec" ? "4 3" : null,
    interactive: !["adm", "kec", "region", "radius", "sector"].includes(id),
  };
}
async function toggle(d, on) {
  d.on = on;
  const check = $("ck-" + d.id);
  if (check) check.checked = on;
  if (!on) {
    if (groups[d.id]) map.removeLayer(groups[d.id]);
    return;
  }
  try {
    const features = await dataset(d.n);
    if (!d.on) return;
    if (!groups[d.id])
      groups[d.id] = L.geoJSON(
        features.filter((f) => d.filter(f.properties)),
        {
          pane: d.id,
          bubblingMouseEvents: false,
          interactive: !["adm", "kec", "region", "radius", "sector"].includes(
            d.id,
          ),
          style: (f) => style(d, f),
          pointToLayer: (f, ll) => {
            const p = f.properties;
            let k = d.swatch;
            if (d.id === "health" && p.jenis === "Rumah Sakit Umum")
              k = "rumah_sakit";
            if (d.id === "fac")
              k = p.jenis.includes("Stadion")
                ? "stadion"
                : p.jenis.includes("Lapangan")
                  ? "lapangan"
                  : p.jenis.includes("Balai")
                    ? "balai"
                    : "kantor";
            return L.marker(ll, {
              pane: d.id,
              title: p.nama || p.desa || d.label,
              icon: pointIcon(k, d.order >= 410 ? 26 : 19),
            });
          },
          onEachFeature: (f, l) => inspect(d, f, l),
        },
      );
    groups[d.id].addTo(map);
  } catch {
    d.on = false;
    if (check) check.checked = false;
    $("msg").textContent =
      "Layer " + d.label + " gagal dimuat. Aktifkan kembali untuk mencoba.";
  }
}
function paneOpen(open) {
  $("side").hidden = !open;
  map.invalidateSize();
}
function choose(code) {
  const v = villages.find((f) => f.properties.kode === code);
  if (!v) return;
  selected = code;
  const p = v.properties,
    r = routes.get(code),
    t = r && targets.get(r.properties.id_tujuan);
  marked.clearLayers();
  const poly = L.geoJSON(v, {
    pane: "route",
    interactive: false,
    style: { weight: 3, color: "#1e514b", fillOpacity: 0.05 },
  }).addTo(marked);
  let b = poly.getBounds();
  map.closePopup();
  if (r) {
    for (const d of reg.filter((x) =>
      [
        "route",
        "origin",
        "link",
        t.properties.jenis.includes("Kantor") ? "office" : "school",
      ].includes(x.id),
    ))
      if (!d.on) toggle(d, true);
    const line = L.geoJSON(r, {
      pane: "link",
      style: { color: "#005c47", weight: 5 },
    })
      .bindPopup(routeInfo(r.properties))
      .addTo(marked);
    b.extend(line.getBounds());
    const highlight = L.geoJSON(t, {
      pointToLayer: (f, ll) =>
        L.marker(ll, {
          pane: "peak",
          icon: pointIcon(
            f.properties.jenis.includes("Kantor")
              ? "kumpul_kantor"
              : "kumpul_sekolah",
            34,
          ),
        }),
    })
      .bindPopup(targetInfo(t.properties))
      .addTo(marked);
    b.extend(highlight.getBounds());
  }
  groups.route?.setStyle((f) =>
    style(
      reg.find((d) => d.id === "route"),
      f,
    ),
  );
  $("detail").innerHTML =
    "<h3>" +
    esc(p.desa) +
    "</h3>" +
    propsTable({
      Kecamatan: p.kecamatan,
      Posisi: p.posisi,
      "Luas irisan": num(p.irisan_ha) + " ha",
      "Bagian wilayah": num(p.persen_wilayah) + "%",
      "Batas ke kawasan": num(p.jarak_ke_zona_m) + " m",
      "Penduduk desa (2024)": num(p.penduduk_desa_2024) + " jiwa",
      Relokasi: p.relokasi || "Tidak tercatat",
    }) +
    '<p class="note">Penduduk mencakup seluruh desa.</p>' +
    (r
      ? "<h3>Jalur " +
        esc(r.properties.id_rute) +
        "</h3>" +
        routeInfo(r.properties) +
        "<h3>Calon titik kumpul</h3>" +
        targetInfo(t.properties)
      : "<h3>Belum ada jalur</h3><p>" + esc(p.hasil_rute) + "</p>");
  paneOpen(true);
  map.fitBounds(b, {
    paddingTopLeft: [20, 75],
    paddingBottomRight: [20, innerWidth <= 800 ? 260 : 20],
    maxZoom: 15,
    animate: false,
  });
  list();
  $("side").scrollTop = $("detail").offsetTop - $("side").offsetTop - 8;
}
function reset() {
  selected = null;
  marked.clearLayers();
  $("detail").innerHTML = "";
  $("side").scrollTop = 0;
  $("search").value = "";
  $("filter").selectedIndex = 0;
  list();
  groups.route?.setStyle((f) =>
    style(
      reg.find((d) => d.id === "route"),
      f,
    ),
  );
  if (bounds) map.fitBounds(bounds, { padding: [24, 40], animate: false });
}
function filtered(search, filter, includeDistrict = false) {
  let q = search.value.trim().toLowerCase();
  return villages
    .map((f) => f.properties)
    .filter(
      (p) =>
        (p.desa + (includeDistrict ? " " + p.kecamatan : ""))
          .toLowerCase()
          .includes(q) &&
        (filter.value === "Semua desa" || p.posisi === filter.value),
    );
}
function list() {
  let arr = filtered($("search"), $("filter"));
  $("list").innerHTML =
    arr
      .map(
        (p) =>
          '<button class="' +
          (selected === p.kode ? "selected" : "") +
          '" data-v="' +
          esc(p.kode) +
          '">' +
          esc(p.desa) +
          "</button>",
      )
      .join("") || "Desa tidak ditemukan.";
}
function table() {
  let arr = filtered($("ts"), $("tf"), true);
  $("rows").innerHTML =
    arr
      .map(
        (p) =>
          "<tr><td>" +
          esc(p.desa) +
          "</td><td>" +
          esc(p.kecamatan) +
          "</td><td>" +
          esc(p.posisi) +
          "</td><td>" +
          num(p.irisan_ha) +
          "</td><td>" +
          esc(routes.get(p.kode)?.properties.id_rute || "Belum ada") +
          '</td><td><button data-v="' +
          esc(p.kode) +
          '">Lihat peta</button></td></tr>',
      )
      .join("") || '<tr><td colspan="6">Desa tidak ditemukan.</td></tr>';
}
document.addEventListener("click", (e) => {
  let code = e.target.closest("[data-v]")?.dataset.v;
  if (code) {
    location.hash = "peta";
    choose(code);
  }
});
$("search").oninput = $("filter").onchange = list;
$("ts").oninput = $("tf").onchange = table;
$("open").onclick = () => paneOpen($("side").hidden);
$("hide").onclick = () => paneOpen(false);
$("reset").onclick = reset;
$("full").onclick = async () => {
  const w = $("work");
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else if (w.requestFullscreen) await w.requestFullscreen();
    else w.classList.toggle("expanded");
  } catch {
    w.classList.toggle("expanded");
  }
  map.invalidateSize();
};
document.onfullscreenchange = () => {
  map.invalidateSize();
  $("full").textContent = document.fullscreenElement
    ? "Keluar layar penuh"
    : "Layar penuh";
};
$("layers").onclick = () => ($("leg").hidden = !$("leg").hidden);
$("leg").innerHTML =
  '<b>Layer & legenda</b><label>Peta dasar <select id="base"><option value="">Vektor lokal</option><option value="osm">Jalan OSM</option><option value="sat">Satelit Esri</option></select></label>' +
  reg
    .map(
      (d) =>
        '<label><input type="checkbox" id="ck-' +
        d.id +
        '" ' +
        (d.on ? "checked" : "") +
        ">" +
        (d.type === "point"
          ? '<img alt="" src="assets/Ikon/' + d.swatch + '.svg">'
          : '<i style="background:' +
            d.swatch +
            ";height:" +
            (d.type === "line" ? "3" : "10") +
            'px"></i>') +
        esc(d.label) +
        "</label>",
    )
    .join("");
for (const d of reg)
  $("ck-" + d.id).onchange = (e) => toggle(d, e.target.checked);
$("base").onchange = (e) => {
  if (base) base.remove();
  base = null;
  const key = e.target.value;
  $("msg").textContent = "";
  if (key) {
    base = L.tileLayer(
      key === "osm"
        ? "https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        : "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
      {
        maxZoom: 19,
        attribution:
          key === "osm"
            ? "© OpenStreetMap contributors"
            : "Esri World Imagery · Esri, Maxar, Earthstar Geographics, GIS User Community",
      },
    ).addTo(map);
    base.on("tileerror", () => {
      $("msg").textContent =
        "Peta dasar online tidak termuat. Layer proyek tetap tersedia.";
    });
  }
  groups.region?.setStyle((f) => style(reg[0], f));
};
$("showroutes").onclick = () => {
  location.hash = "peta";
  for (const d of reg.filter((d) =>
    ["route", "school", "office", "origin"].includes(d.id),
  ))
    toggle(d, true);
  reset();
  paneOpen(innerWidth > 800);
};
async function init() {
  try {
    const [ds, rs, ts, z, src] = await Promise.all([
      dataset("desa_fokus"),
      dataset("jalur_usulan"),
      dataset("calon_titik_kumpul"),
      dataset("zona_pembatasan"),
      fetchJSON("data/sources.json"),
    ]);
    villages.push(
      ...ds.sort((a, b) => a.properties.desa.localeCompare(b.properties.desa)),
    );
    rs.forEach((f) => routes.set(f.properties.kode_desa, f));
    ts.forEach((f) => targets.set(f.properties.id_tujuan, f));
    const over = ds.filter((f) => f.properties.posisi === "Beririsan").length;
    $("stats").innerHTML = [
      [ds.length, "Desa dianalisis"],
      [over, "Desa beririsan"],
      [rs.length, "Jalur simulasi"],
      [ts.length, "Calon titik kumpul"],
    ]
      .map(([n, s]) => "<span><strong>" + n + "</strong>" + s + "</span>")
      .join("");
    $("bars").innerHTML = [
      ["Beririsan", over],
      ["Dekat kawasan", ds.length - over],
    ]
      .map(
        ([s, n]) =>
          "<b>" +
          s +
          " · " +
          n +
          ' desa</b><div class="bar"><i style="width:' +
          (100 * n) / ds.length +
          '%"></i></div>',
      )
      .join("");
    let reasons = {};
    ds.filter((f) => !routes.has(f.properties.kode)).forEach((f) => {
      let k = f.properties.hasil_rute;
      reasons[k] = (reasons[k] || 0) + 1;
    });
    $("reasons").innerHTML =
      "<b>" +
      rs.length +
      " jalur menuju " +
      ts.length +
      " tujuan</b><p>" +
      ts.filter((f) => !f.properties.jenis.includes("Kantor")).length +
      " sekolah dan " +
      ts.filter((f) => f.properties.jenis.includes("Kantor")).length +
      " kantor desa. Alasan desa lainnya belum memiliki jalur:</p>" +
      Object.entries(reasons)
        .map(([s, n]) => "<div><b>" + n + " desa</b> · " + esc(s) + "</div>")
        .join("");
    $("sources").innerHTML = src
      .map(
        (s) =>
          '<p><a rel="noopener" target="_blank" href="' +
          esc(s.url_sumber) +
          '">' +
          esc(s.penerbit) +
          "</a> · " +
          esc(s.data_atau_berkas) +
          "<br>" +
          esc(s.tanggal_acuan_atau_edisi) +
          " · diakses " +
          esc(s.tanggal_akses) +
          "</p>",
      )
      .join("");
    bounds = L.geoJSON([...rs, ...z]).getBounds();
    paneOpen(innerWidth > 800);
    reset();
    table();
    await Promise.all(reg.filter((d) => d.on).map((d) => toggle(d, true)));
  } catch (e) {
    $("stats").textContent =
      "Data gagal dimuat. Jalankan melalui server lokal sesuai README, lalu muat ulang.";
    $("msg").textContent = $("stats").textContent;
  }
}
init();
const navObserver = new IntersectionObserver(
  (entries) => {
    for (const e of entries)
      if (e.isIntersecting)
        document
          .querySelectorAll("nav a")
          .forEach((a) =>
            a.classList.toggle("active", a.hash === "#" + e.target.id),
          );
  },
  { rootMargin: "0px 0px -55% 0px" },
);
document
  .querySelectorAll("main section")
  .forEach((section) => navObserver.observe(section));
// Identify local features even when their thin line or background pane sits below a village.
function inRing(pt, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [x, y] = ring[i],
      [a, b] = ring[j];
    if (
      y > pt.lat !== b > pt.lat &&
      pt.lng < ((a - x) * (pt.lat - y)) / (b - y) + x
    )
      inside = !inside;
  }
  return inside;
}
function contains(f, pt) {
  const g = f.geometry,
    polys = g.type === "MultiPolygon" ? g.coordinates : [g.coordinates];
  return polys.some(
    (r) => inRing(pt, r[0]) && !r.slice(1).some((h) => inRing(pt, h)),
  );
}
map.on("click", (e) => {
  if (e.propagatedFrom || e.sourceTarget !== map) return;
  let hits = [];
  for (const id of ["sector", "radius", "krb", "adm", "kec", "region"]) {
    const d = reg.find((x) => x.id === id);
    if (!d.on) continue;
    const f = data[d.n]?.find(
      (f) => d.filter(f.properties) && contains(f, e.latlng),
    );
    if (f)
      hits.push(
        "<b>" +
          esc(d.label) +
          "</b> " +
          esc(
            f.properties.nama ||
              f.properties.tipe ||
              f.properties.mekanisme ||
              "",
          ),
      );
  }
  if (hits.length)
    L.popup().setLatLng(e.latlng).setContent(hits.join("<br>")).openOn(map);
});

function labelZoom() {
  map.getContainer().classList.toggle("detailed", map.getZoom() >= 13);
}
map.on("zoomend", labelZoom);
labelZoom();
