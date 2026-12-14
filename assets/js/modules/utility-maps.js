const layers = {
  all: { label: 'Semua Utilitas', color: '#64748b' },
  air: { label: 'Air / Sumur', color: '#36a9e1' },
  compressor: { label: 'Compressor', color: '#24b84b' },
  nitrogen: { label: 'Nitrogen', color: '#d97706' },
  listrik147: { label: 'Listrik 147', color: '#f2dc00' },
  listrik197: { label: 'Listrik 197', color: '#f2dc00' },
  listrik1733: { label: 'Listrik 1733', color: '#f2dc00' }
};

// Titik mengikuti skema Layout Utility.pdf halaman 1.
// Jalur overlay adalah penanda visual awal, bukan gambar as-built berskala.
const points = [
  {id:'sumur1',layer:'air',name:'Sumur GD 1',building:'Area Gedung 1',x:26.5,y:7.2,detail:'Titik sumber air pada sisi utara Gedung 1.'},
  {id:'sumur2',layer:'air',name:'Sumur GD 2',building:'Area Gedung 2',x:17.8,y:33.0,detail:'Titik sumber air di sisi Gedung 2.'},
  {id:'sumur3',layer:'air',name:'Sumur GD 3',building:'Area Gedung 3',x:64.5,y:3.8,detail:'Titik sumber air di sisi Gedung 3.'},
  {id:'sumur4',layer:'air',name:'Sumur GD 4',building:'Area Gedung 4',x:88.5,y:32.2,detail:'Titik sumber air di sisi Gedung 4.'},
  {id:'sumur5',layer:'air',name:'Sumur GD 5',building:'Area Gedung 5',x:28.0,y:45.8,detail:'Titik sumber air di area Gedung 5.'},
  {id:'sumur6',layer:'air',name:'Sumur GD 6',building:'Area Gedung 6/7',x:43.5,y:76.8,detail:'Titik sumber air pada area bawah Gedung 6/7.'},
  {id:'comp6a',layer:'compressor',name:'Compressor GD 6 · Unit 1',building:'Gedung 6',x:24.0,y:74.0,detail:'Kelompok compressor GD6 pada layout. Nomor unit dan titik tap-off perlu dicocokkan dengan kondisi aktual.'},
  {id:'comp6b',layer:'compressor',name:'Compressor GD 6 · Unit 2',building:'Gedung 6',x:27.0,y:74.0,detail:'Kelompok compressor GD6 pada layout. Nomor unit dan titik tap-off perlu dicocokkan dengan kondisi aktual.'},
  {id:'comp7a',layer:'compressor',name:'Compressor GD 7 · Unit 1',building:'Gedung 7',x:59.5,y:74.0,detail:'Kelompok compressor GD7 pada layout. Nomor unit dan titik tap-off perlu dicocokkan dengan kondisi aktual.'},
  {id:'comp7b',layer:'compressor',name:'Compressor GD 7 · Unit 2',building:'Gedung 7',x:62.5,y:74.0,detail:'Kelompok compressor GD7 pada layout. Nomor unit dan titik tap-off perlu dicocokkan dengan kondisi aktual.'},
  {id:'n2gd4',layer:'nitrogen',name:'N2 Generator GD 4',building:'Gedung 4',x:56.0,y:26.7,detail:'Supply nitrogen untuk area packing sesuai prinsip distribusi yang Anda sampaikan.'},
  {id:'n2gd6',layer:'nitrogen',name:'N2 Generator GD 6',building:'Gedung 6',x:38.0,y:74.0,detail:'Titik nitrogen generator pada area Gedung 6.'},
  {id:'n2gd7',layer:'nitrogen',name:'N2 Generator GD 7',building:'Gedung 7',x:65.5,y:74.0,detail:'Titik nitrogen generator pada area Gedung 7.'},
  {id:'n2gd4b',layer:'nitrogen',name:'N2 Generator (unit ke-4)',building:'Lokasi perlu konfirmasi',x:59.5,y:26.7,detail:'Lokasi unit ke-4 belum dapat dipastikan dari layout yang terbaca.'},
  {id:'panel147',layer:'listrik147',name:'Panel 147 kVA',building:'Area Gedung 6',x:5.5,y:65.0,detail:'Sumber distribusi listrik 147 kVA. Daftar mesin per feeder perlu dicocokkan dengan pembagian panel.'},
  {id:'panel197',layer:'listrik197',name:'Panel 197 kVA',building:'Area Gedung 6',x:5.5,y:72.5,detail:'Sumber distribusi listrik 197 kVA. Daftar mesin per feeder perlu dicocokkan dengan pembagian panel.'},
  {id:'panel1733',layer:'listrik1733',name:'Panel 1733 kVA',building:'Lokasi panel perlu konfirmasi',x:86.0,y:70.0,detail:'Sumber 1733 kVA ditampilkan sebagai titik terpisah; posisi final perlu verifikasi pada master plan / single line diagram.'}
];

const routePaths = {
  air: [
    'M26 7 L8 7 L8 18 L42 18 L42 28 L88 28',
    'M18 33 L18 42 L31 42 L31 48 L44 48 L44 76',
    'M64 4 L64 22 L64 29 L88 29 L88 32',
    'M88 32 L88 75 L65 75 L65 83 L44 83'
  ],
  compressor: [
    'M26 74 L42 74 L42 69 L58 69 L58 74',
    'M61 74 L72 74 L72 68 L82 68'
  ],
  nitrogen: [
    'M56 27 L56 31 L51 31',
    'M38 74 L38 68 L49 68 L49 61',
    'M65 74 L65 68 L72 68'
  ],
  listrik147: ['M6 65 L13 65 L13 74 L28 74 L28 83 L46 83'],
  listrik197: ['M6 73 L12 73 L12 81 L31 81 L31 85 L53 85'],
  listrik1733: ['M86 70 L94 70 L94 83 L72 83 L72 75 L65 75']
};

function escapeHTML(value) {
  return String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
}

export function refreshUtilityMaps() {
  const root = document.getElementById('pageView');
  if (!root) return;

  root.innerHTML = `
    <section class="um-toolbar card">
      <div><span class="um-eyebrow">ROADMAP UTILITY</span><h2>Utility Distribution Map</h2><p>Peta sumber dan distribusi utilitas antar gedung dan mesin.</p></div>
      <div class="um-toolbar-actions"><button class="um-control active" data-layer="all">Semua</button><button class="um-control" data-layer="air">Air</button><button class="um-control" data-layer="compressor">Compressor</button><button class="um-control" data-layer="nitrogen">Nitrogen</button><button class="um-control" data-layer="listrik147">Listrik 147</button><button class="um-control" data-layer="listrik197">Listrik 197</button><button class="um-control" data-layer="listrik1733">Listrik 1733</button></div>
    </section>
    <section class="um-layout">
      <article class="card um-map-card">
        <div class="um-map-head"><div><b>MASTER LAYOUT · UTILITY ROUTING</b><small>Layout Utility.pdf · halaman 1</small></div><div class="um-map-tools"><button id="umZoomOut" aria-label="Perkecil">−</button><button id="umZoomReset">Reset</button><button id="umZoomIn" aria-label="Perbesar">+</button></div></div>
        <div class="um-map-viewport" id="umViewport"><div class="um-map-canvas" id="umCanvas">
          <img src="assets/img/utility-layout.png" alt="Denah jalur utilitas pabrik" draggable="false">
          <svg class="um-overlay" viewBox="0 0 100 100" preserveAspectRatio="none" aria-label="Penanda jalur utilitas">
            <g id="umRoutes"></g><g id="umMarkers"></g>
          </svg>
        </div></div>
        <div class="um-legend"><span><i style="background:#36a9e1"></i>Air</span><span><i style="background:#24b84b"></i>Compressor</span><span><i style="background:#d97706"></i>Nitrogen</span><span><i style="background:#f2dc00"></i>Listrik</span></div>
        <p class="um-disclaimer">Catatan: jalur berwarna pada gambar mengikuti skema PDF yang Anda kirim. Penanda interaktif dan garis sorotan merupakan rancangan awal; posisi dan koneksi final harus diverifikasi terhadap DWG/as-built sebelum dijadikan acuan pekerjaan lapangan.</p>
      </article>
      <aside class="card um-detail-card">
        <div class="um-detail-top"><span class="um-eyebrow">UTILITY ASSET</span><h3 id="umDetailTitle">Pilih titik pada peta</h3><p id="umDetailBuilding">Klik marker untuk melihat informasi sumber utilitas.</p></div>
        <div id="umDetailBody" class="um-detail-body"><div class="um-empty">Pilih salah satu marker sumber atau distribusi pada denah.</div></div>
        <div class="um-asset-summary"><b>Ringkasan titik pada rancangan</b><div class="um-summary-grid"><span>Sumur<strong>6</strong></span><span>Compressor<strong>4 unit*</strong></span><span>Nitrogen<strong>4 unit*</strong></span><span>Sumber listrik<strong>3 panel</strong></span></div><small>*Lokasi individual unit ke-3/4 belum teridentifikasi jelas pada PDF; perlu konfirmasi dari DWG.</small></div>
      </aside>
    </section>
    <section class="card um-machine-panel"><div class="um-machine-head"><div><h3>Pemetaan kebutuhan utilitas per mesin</h3><p>Aturan kebutuhan mengikuti arahan operasional yang Anda berikan.</p></div></div>
      <div class="um-machine-grid">
        <div><b>Semua mesin</b><p>Compressor dan listrik</p><small>Setiap mesin produksi/operasional mengikuti sumber dan feeder aktual.</small></div>
        <div><b>Mesin Packing</b><p>Nitrogen</p><small>Nitrogen hanya ditampilkan untuk mesin packing.</small></div>
        <div><b>Extruder & Brain Mixer</b><p>Air</p><small>Kebutuhan air untuk mesin yang disebutkan.</small></div>
        <div><b>Setiap gedung</b><p>Air</p><small>Distribusi air gedung ditampilkan sebagai jaringan tersendiri.</small></div>
      </div>
    </section>`;

  let selectedLayer = 'all';
  let selectedPoint = null;
  let zoom = 1;
  const routes = root.querySelector('#umRoutes');
  const markers = root.querySelector('#umMarkers');
  const canvas = root.querySelector('#umCanvas');
  const viewport = root.querySelector('#umViewport');

  function activeLayers() {
    return selectedLayer === 'all' ? ['air','compressor','nitrogen','listrik147','listrik197','listrik1733'] : [selectedLayer];
  }
  function renderRoutes() {
    routes.innerHTML = '';
    activeLayers().forEach(layer => {
      const baseLayer = layer.startsWith('listrik') ? layer : layer;
      (routePaths[baseLayer] || []).forEach(d => {
        const path = document.createElementNS('http://www.w3.org/2000/svg','path');
        path.setAttribute('d',d);
        path.setAttribute('class','um-route');
        path.setAttribute('stroke',layers[layer]?.color || '#64748b');
        routes.appendChild(path);
      });
    });
    markers.innerHTML = '';
    points.filter(p => selectedLayer === 'all' || p.layer === selectedLayer).forEach(p => {
      const g = document.createElementNS('http://www.w3.org/2000/svg','g');
      g.setAttribute('class','um-marker');
      g.setAttribute('transform',`translate(${p.x} ${p.y})`);
      g.setAttribute('tabindex','0');
      g.setAttribute('role','button');
      g.setAttribute('aria-label',p.name);
      const circle = document.createElementNS('http://www.w3.org/2000/svg','circle');
      circle.setAttribute('r', selectedPoint?.id === p.id ? '1.65' : '1.25');
      circle.setAttribute('fill',layers[p.layer].color);
      circle.setAttribute('stroke','#fff'); circle.setAttribute('stroke-width','.35');
      const title = document.createElementNS('http://www.w3.org/2000/svg','title'); title.textContent=p.name;
      g.append(circle,title);
      g.addEventListener('click',()=>selectPoint(p));
      g.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();selectPoint(p);}});
      markers.appendChild(g);
    });
  }
  function selectPoint(p) {
    selectedPoint = p;
    root.querySelector('#umDetailTitle').textContent = p.name;
    root.querySelector('#umDetailBuilding').textContent = p.building;
    root.querySelector('#umDetailBody').innerHTML = `<div class="um-detail-chip" style="--asset-color:${layers[p.layer].color}">${escapeHTML(layers[p.layer].label)}</div><p>${escapeHTML(p.detail)}</p><div class="um-detail-row"><span>Identitas titik</span><b>${escapeHTML(p.id.toUpperCase())}</b></div><div class="um-detail-row"><span>Area</span><b>${escapeHTML(p.building)}</b></div><div class="um-detail-row"><span>Status data</span><b>Rancangan awal</b></div>`;
    renderRoutes();
  }
  root.querySelectorAll('[data-layer]').forEach(btn=>btn.addEventListener('click',()=>{
    selectedLayer=btn.dataset.layer;
    root.querySelectorAll('[data-layer]').forEach(b=>b.classList.toggle('active',b===btn));
    if(selectedPoint && selectedLayer!=='all' && selectedPoint.layer!==selectedLayer) selectedPoint=null;
    renderRoutes();
    if(!selectedPoint){root.querySelector('#umDetailTitle').textContent='Pilih titik pada peta';root.querySelector('#umDetailBuilding').textContent='Klik marker untuk melihat informasi sumber utilitas.';root.querySelector('#umDetailBody').innerHTML='<div class="um-empty">Pilih salah satu marker sumber atau distribusi pada denah.</div>';}
  }));
  function applyZoom(){canvas.style.transform=`scale(${zoom})`;}
  root.querySelector('#umZoomIn').addEventListener('click',()=>{zoom=Math.min(2.2,zoom+.15);applyZoom();});
  root.querySelector('#umZoomOut').addEventListener('click',()=>{zoom=Math.max(.7,zoom-.15);applyZoom();});
  root.querySelector('#umZoomReset').addEventListener('click',()=>{zoom=1;applyZoom();});
  renderRoutes();
}
