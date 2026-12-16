import { getClient } from '../services/supabase-client.js';

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({
  '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
}[c]));
const fmt = v => Number(v || 0).toLocaleString('id-ID', { maximumFractionDigits: 3 });
const fmtDateTime = v => {
  if (!v) return '—';
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString('id-ID', {
    day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit', hour12: false
  });
};
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
};
let chart = null;
let cache = { chemicals: [], stocks: [], transactions: [], pics: [], latestTransactions: [] };

function getRange(periodArg) {
  const p = typeof periodArg === 'function' ? periodArg() : (periodArg || {});
  return { from: p.from || '', to: p.to || '' };
}

function setHeading() {
  const title = document.getElementById('pageTitle');
  const desc = document.getElementById('pageDescription');
  if (title) title.textContent = 'Chemical Stock';
  if (desc) desc.textContent = 'Monitoring stok, transaksi masuk dan keluar, serta analisis pemakaian chemical.';
}

function styles() {
  return `
  <style>
    .chem-wrap{display:grid;gap:18px}\n    #chemAreaPanel[hidden]{display:none!important}
    .chem-filter,.chem-card,.chem-panel{background:#fff;border:1px solid #e5eaf1;border-radius:16px;padding:18px;box-shadow:0 5px 18px rgba(15,23,42,.035)}
    .chem-filter-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}
    .chem-field{display:grid;gap:6px;font-size:12px;font-weight:650;color:#475569}
    .chem-field input,.chem-field select,.chem-field textarea{width:100%;box-sizing:border-box;border:1px solid #dbe2ea;border-radius:10px;padding:11px 12px;background:#fff;color:#172033;font:inherit;min-height:42px}
    .chem-field textarea{min-height:76px;resize:vertical}
    .chem-actions{display:flex;gap:9px;align-items:center;flex-wrap:wrap}
    .chem-btn{border:0;border-radius:10px;padding:11px 15px;font-weight:700;cursor:pointer;background:#1769d2;color:white}
    .chem-btn.secondary{background:#eef2f7;color:#334155}
    .chem-btn:disabled{opacity:.55;cursor:not-allowed}
    .chem-kpis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}
    .chem-kpi-label{color:#64748b;font-size:12px;font-weight:650}
    .chem-kpi-value{font-size:25px;font-weight:800;color:#172033;margin-top:8px;word-break:break-word}
    .chem-kpi-note{font-size:11px;color:#94a3b8;margin-top:4px}
    .chem-panel-head{display:flex;justify-content:space-between;gap:12px;align-items:flex-start;margin-bottom:14px}
    .chem-panel h3{font-size:16px;margin:0 0 5px;color:#172033}
    .chem-panel p{font-size:12px;color:#8491a3;margin:0}
    .chem-table-wrap{overflow:auto}
    .chem-table{width:100%;border-collapse:collapse;min-width:760px;font-size:12px}
    .chem-table th,.chem-table td{padding:11px 10px;border-bottom:1px solid #edf0f4;text-align:left;white-space:nowrap}
    .chem-table th{font-size:10px;letter-spacing:.05em;color:#8491a3}
    .chem-pill{display:inline-flex;padding:5px 9px;border-radius:20px;font-size:11px;font-weight:700}
    .chem-pill.low{background:#fff0ed;color:#c2410c}.chem-pill.ok{background:#e8f8ef;color:#15803d}
    .chem-empty{padding:24px;text-align:center;color:#94a3b8;font-size:13px}
    .chem-grid-2{display:grid;grid-template-columns:1.35fr 1fr;gap:18px}
    .chem-form-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
    .chem-span-2{grid-column:1/-1}
    .chem-msg{font-size:12px;color:#64748b;min-height:18px}
    .chem-section-tabs{display:flex;gap:8px;flex-wrap:wrap}
    .chem-tab{border:1px solid #dce3ec;background:#fff;color:#475569;padding:8px 12px;border-radius:9px;cursor:pointer;font-size:12px;font-weight:700}
    .chem-tab.active{background:#eaf2ff;border-color:#9fc2f5;color:#1558a6}
    @media(max-width:950px){.chem-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}.chem-grid-2{grid-template-columns:1fr}}
    @media(max-width:620px){.chem-filter-grid,.chem-form-grid{grid-template-columns:1fr}.chem-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}.chem-panel,.chem-filter{padding:14px}}
  </style>`;
}

function renderShell(root, range) {
  root.innerHTML = `${styles()}
    <div class="chem-wrap">
      <section class="chem-filter">
        <div class="chem-panel-head"><div><h3>Filter Analisis</h3><p>Gunakan filter periode utama di atas halaman. Pilih chemical untuk melihat detail.</p></div></div>
        <div class="chem-filter-grid">
          <label class="chem-field">Chemical
            <select id="chemSelect"><option value="">Semua Chemical</option></select>
          </label>
          <label class="chem-field">Dari tanggal
            <input id="chemFrom" type="date" value="${esc(range.from)}">
          </label>
          <label class="chem-field">Sampai tanggal
            <input id="chemTo" type="date" value="${esc(range.to)}">
          </label>
        </div>
        <div class="chem-actions" style="margin-top:12px">
          <button class="chem-btn" id="chemApply">Terapkan Filter</button>
          <button class="chem-btn secondary" id="chemReset">Gunakan Periode Utama</button>
          <span class="chem-msg" id="chemStatus" role="status"></span>
        </div>
      </section>

      <section class="chem-kpis">
        <article class="chem-card"><div class="chem-kpi-label">Jenis Chemical Aktif</div><div class="chem-kpi-value" id="chemKinds">—</div><div class="chem-kpi-note">Master chemical aktif</div></article>
        <article class="chem-card"><div class="chem-kpi-label">Stok Saat Ini</div><div class="chem-kpi-value" id="chemStock">—</div><div class="chem-kpi-note" id="chemStockUnit">Pilih satu chemical</div></article>
        <article class="chem-card"><div class="chem-kpi-label">Total Masuk</div><div class="chem-kpi-value" id="chemIn">—</div><div class="chem-kpi-note" id="chemInUnit">Periode terpilih</div></article>
        <article class="chem-card"><div class="chem-kpi-label">Total Pemakaian</div><div class="chem-kpi-value" id="chemOut">—</div><div class="chem-kpi-note" id="chemOutUnit">Periode terpilih</div></article>
      </section>

      <section class="chem-panel" id="chemAreaPanel" hidden>
        <div class="chem-panel-head"><div><h3>Pemakaian Garam Krosok Berdasarkan Area</h3><p>Pemisahan pemakaian Garam Krosok untuk WTP dan Boiler.</p></div></div>
        <div class="chem-kpis" style="grid-template-columns:repeat(2,minmax(0,1fr))">
          <article class="chem-card"><div class="chem-kpi-label">Pemakaian WTP</div><div class="chem-kpi-value" id="chemOutWtp">—</div><div class="chem-kpi-note" id="chemOutWtpUnit">Pilih chemical</div></article>
          <article class="chem-card"><div class="chem-kpi-label">Pemakaian Boiler</div><div class="chem-kpi-value" id="chemOutBoiler">—</div><div class="chem-kpi-note" id="chemOutBoilerUnit">Pilih chemical</div></article>
        </div>
      </section>

      <section class="chem-panel">
        <div class="chem-panel-head"><div><h3>Tren Pemakaian Chemical</h3><p>Akumulasi transaksi keluar sesuai filter chemical dan tanggal di atas.</p></div></div>
        <div style="height:300px"><canvas id="chemTrend"></canvas></div>
      </section>

      <section class="chem-panel">
        <div class="chem-panel-head"><div><h3>Stok Seluruh Chemical</h3><p>Posisi stok berdasarkan seluruh transaksi.</p></div></div>
        <div class="chem-table-wrap"><table class="chem-table"><thead><tr><th>CHEMICAL</th><th>STOK</th><th>MINIMUM</th><th>UPDATE TERAKHIR</th><th>SHIFT</th><th>PIC</th><th>STATUS</th></tr></thead><tbody id="chemStockRows"></tbody></table></div>
      </section>

      <section class="chem-grid-2">
        <section class="chem-panel">
          <div class="chem-panel-head"><div><h3>Input Transaksi Chemical</h3><p>Stok dihitung otomatis saat transaksi disimpan.</p></div></div>
          <form id="chemTransactionForm" class="chem-form-grid">
            <label class="chem-field">Chemical<select name="chemical_id" id="chemTxChemical" required></select></label>
            <label class="chem-field">Tanggal<input name="tanggal" type="date" value="${today()}" required></label>
            <label class="chem-field">Shift<select name="shift" required><option value="">Pilih shift</option><option value="1">Shift 1</option><option value="2">Shift 2</option><option value="3">Shift 3</option></select></label>
            <label class="chem-field">Jenis Transaksi<select name="jenis_transaksi" required><option value="IN">Masuk / Restock</option><option value="OUT">Keluar / Pemakaian</option><option value="OPENING">Stok Awal</option><option value="ADJUSTMENT">Penyesuaian (+)</option></select></label>
            <label class="chem-field">Jumlah<input name="jumlah" type="number" min="0.001" step="0.001" required placeholder="Contoh: 25"></label>
            <label class="chem-field">PIC<select name="pic" id="chemTxPic" required><option value="">Pilih PIC</option></select></label>
            <label class="chem-field">Area Pemakaian<select name="area" id="chemTxArea"><option value="">Pilih area</option><option value="WTP">WTP</option><option value="Boiler">Boiler</option></select></label>
            <label class="chem-field chem-span-2">Keterangan<textarea name="keterangan" placeholder="Contoh: Refill WTP, pemakaian harian, penerimaan supplier"></textarea></label>
            <div class="chem-actions chem-span-2"><button class="chem-btn" type="submit" id="chemSave">Simpan Transaksi</button><span class="chem-msg" id="chemTxMessage"></span></div>
          </form>
        </section>

        <section class="chem-panel">
          <div class="chem-panel-head"><div><h3>Master Chemical</h3><p>Daftarkan chemical dan satuan fleksibel.</p></div></div>
          <form id="chemMasterForm" class="chem-form-grid">
            <label class="chem-field chem-span-2">Nama Chemical<input name="nama_chemical" required placeholder="Contoh: BoilerMate"></label>
            <label class="chem-field">Kategori<select name="kategori" required><option value="">Pilih kategori</option><option value="WTP">WTP</option><option value="Boiler">Boiler</option></select></label>
            <label class="chem-field">Satuan<input name="satuan" required placeholder="kg, L, jerigen, drum, karung"></label>
            <label class="chem-field">Stok Minimum<input name="stok_minimum" type="number" min="0" step="0.001" value="0" required></label>
            <label class="chem-field">Lokasi Penyimpanan<input name="lokasi_penyimpanan" placeholder="Gudang / area"></label>
            <label class="chem-field chem-span-2">Catatan<textarea name="catatan" placeholder="Informasi tambahan"></textarea></label>
            <div class="chem-actions chem-span-2"><button class="chem-btn" type="submit" id="chemMasterSave">Tambah Chemical</button><span class="chem-msg" id="chemMasterMessage"></span></div>
          </form>
        </section>
      </section>

      <section class="chem-panel">
        <div class="chem-panel-head"><div><h3>Riwayat Transaksi</h3><p>Catatan masuk, keluar, saldo awal, dan penyesuaian stok.</p></div><button class="chem-btn secondary" id="chemExport">Export CSV</button></div>
        <div class="chem-table-wrap"><table class="chem-table">
          <thead><tr><th>TANGGAL</th><th>CHEMICAL</th><th>TRANSAKSI</th><th>JUMLAH</th><th>STOK SEBELUM</th><th>STOK SESUDAH</th><th>PIC</th><th>AREA</th><th>KETERANGAN</th></tr></thead>
          <tbody id="chemHistoryRows"><tr><td colspan="9" class="chem-empty">Memuat transaksi…</td></tr></tbody>
        </table></div>
      </section>
    </div>`;

  root.querySelector('#chemApply').addEventListener('click', () => loadData(range, true));
  root.querySelector('#chemReset').addEventListener('click', () => {
    root.querySelector('#chemFrom').value = range.from || '';
    root.querySelector('#chemTo').value = range.to || '';
    loadData(range, false);
  });
  root.querySelector('#chemSelect').addEventListener('change', () => renderAnalytics());
  root.querySelector('#chemExport').addEventListener('click', exportCSV);
  root.querySelector('#chemTransactionForm').addEventListener('submit', saveTransaction);
  root.querySelector('#chemTransactionForm').elements.jenis_transaksi.addEventListener('change', updateAreaRequirement);
  updateAreaRequirement();
  root.querySelector('#chemMasterForm').addEventListener('submit', saveMaster);
}

function updateAreaRequirement() {
  const form = document.getElementById('chemTransactionForm');
  if (!form) return;
  const isOut = form.elements.jenis_transaksi.value === 'OUT';
  const area = form.elements.area;
  area.required = isOut;
  area.closest('label').querySelector('.chem-field-hint')?.remove();
  if (isOut) {
    area.closest('label').insertAdjacentHTML('beforeend','<small class="chem-field-hint" style="font-weight:400;color:#64748b">Wajib dipilih untuk memisahkan pemakaian WTP dan Boiler.</small>');
  }
}

function selectedChemicalId() {
  return document.getElementById('chemSelect')?.value || '';
}
function activeTransactions() {
  const from = document.getElementById('chemFrom')?.value || '';
  const to = document.getElementById('chemTo')?.value || '';
  const id = selectedChemicalId();
  return cache.transactions.filter(t =>
    (!id || String(t.chemical_id) === String(id)) &&
    (!from || t.tanggal >= from) &&
    (!to || t.tanggal <= to)
  );
}
function renderSelectors() {
  const select = document.getElementById('chemSelect');
  const tx = document.getElementById('chemTxChemical');
  const current = select.value;
  const options = cache.chemicals.map(c => `<option value="${c.id}">${esc(c.nama_chemical)} (${esc(c.satuan)})</option>`).join('');
  select.innerHTML = `<option value="">Semua Chemical</option>${options}`;
  tx.innerHTML = `<option value="">Pilih chemical</option>${options}`;
  if (cache.chemicals.some(c => String(c.id) === String(current))) {
    select.value = current;
  } else if (cache.chemicals.length) {
    // Default ke chemical pertama agar grafik dan KPI tidak menjumlahkan satuan berbeda.
    select.value = String(cache.chemicals[0].id);
  }
  const picSelect = document.getElementById('chemTxPic');
  if (picSelect) {
    const selectedPic = picSelect.value;
    picSelect.innerHTML = '<option value="">Pilih PIC</option>' +
      cache.pics.map(p => `<option value="${esc(p)}">${esc(p)}</option>`).join('');
    if (cache.pics.includes(selectedPic)) picSelect.value = selectedPic;
  }
}
function renderAnalytics() {
  const id = selectedChemicalId();
  const chosen = cache.chemicals.find(c => String(c.id) === String(id));
  const filtered = activeTransactions();
  const sumType = type => filtered.filter(t => t.jenis_transaksi === type).reduce((s,t)=>s+Number(t.jumlah||0),0);
  const totalIn = sumType('IN');
  const totalOut = sumType('OUT');
  const stock = chosen ? cache.stocks.find(s => String(s.chemical_id) === String(id)) : null;
  const isGaramKrosok = (chosen?.nama_chemical || '').trim().toLowerCase() === 'garam krosok';
  const areaPanel = document.getElementById('chemAreaPanel');
  if (areaPanel) areaPanel.hidden = !isGaramKrosok;

  document.getElementById('chemKinds').textContent = cache.chemicals.length;
  document.getElementById('chemStock').textContent = chosen ? fmt(stock?.stok_sekarang) : '—';
  document.getElementById('chemStockUnit').textContent = chosen ? chosen.satuan : 'Pilih satu chemical untuk melihat stok';
  document.getElementById('chemIn').textContent = chosen ? fmt(totalIn) : '—';
  document.getElementById('chemOut').textContent = chosen ? fmt(totalOut) : '—';
  document.getElementById('chemInUnit').textContent = chosen ? chosen.satuan : 'Pilih chemical untuk analisis';
  document.getElementById('chemOutUnit').textContent = chosen ? chosen.satuan : 'Pilih chemical untuk analisis';
  const areaOut = area => filtered.filter(t => t.jenis_transaksi === 'OUT' && String(t.area || '').toUpperCase() === area).reduce((sum,t) => sum + Number(t.jumlah || 0), 0);
  document.getElementById('chemOutWtp').textContent = chosen ? fmt(areaOut('WTP')) : '—';
  document.getElementById('chemOutBoiler').textContent = chosen ? fmt(areaOut('BOILER')) : '—';
  document.getElementById('chemOutWtpUnit').textContent = chosen ? chosen.satuan : 'Pilih chemical';
  document.getElementById('chemOutBoilerUnit').textContent = chosen ? chosen.satuan : 'Pilih chemical';

  const daily = {};
  filtered.filter(t=>t.jenis_transaksi==='OUT').forEach(t=>daily[t.tanggal]=(daily[t.tanggal]||0)+Number(t.jumlah||0));
  const labels = Object.keys(daily).sort();
  if (chart) chart.destroy();
  const canvas = document.getElementById('chemTrend');
  if (canvas && window.Chart) {
    chart = new Chart(canvas, {
      type:'line',
      data:{labels,datasets:[{label:chosen?`Pemakaian (${chosen.satuan})`:'Pemakaian',data:labels.map(k=>daily[k]),borderColor:'#2563eb',backgroundColor:'rgba(37,99,235,.12)',fill:true,tension:.28,pointRadius:3}]},
      options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{display:true}},scales:{y:{beginAtZero:true},x:{title:{display:true,text:'Tanggal'}}}}
    });
  }

  document.getElementById('chemStockRows').innerHTML = cache.stocks.length ? cache.stocks.map(s => {
    const low = Number(s.stok_sekarang) <= Number(s.stok_minimum);
    const latest = cache.latestTransactions.find(t => String(t.chemical_id) === String(s.chemical_id));
    return `<tr>
      <td><b>${esc(s.nama_chemical)}</b><br><small>${esc(s.kategori||'')}</small></td>
      <td>${fmt(s.stok_sekarang)} ${esc(s.satuan)}</td>
      <td>${fmt(s.stok_minimum)} ${esc(s.satuan)}</td>
      <td>${fmtDateTime(latest?.waktu_submit)}</td>
      <td>${latest?.shift ? `Shift ${esc(latest.shift)}` : '—'}</td>
      <td>${esc(latest?.pic || '—')}</td>
      <td><span class="chem-pill ${low?'low':'ok'}">${low?'Stok Rendah':'Aman'}</span></td>
    </tr>`;
  }).join('') : `<tr><td colspan="7" class="chem-empty">Belum ada master chemical.</td></tr>`;

  document.getElementById('chemHistoryRows').innerHTML = filtered.length ? filtered.slice().sort((a,b)=>`${b.tanggal}${b.waktu_submit}`.localeCompare(`${a.tanggal}${a.waktu_submit}`)).map(t => {
    const c = cache.chemicals.find(x=>String(x.id)===String(t.chemical_id));
    const label = ({OPENING:'Stok Awal',IN:'Masuk',OUT:'Keluar',ADJUSTMENT:'Penyesuaian (+)'})[t.jenis_transaksi] || t.jenis_transaksi;
    return `<tr><td>${esc(t.tanggal)}</td><td>${esc(c?.nama_chemical||'—')}</td><td>${esc(label)}</td><td>${fmt(t.jumlah)} ${esc(c?.satuan||'')}</td><td>${t.stok_sebelum==null?'—':fmt(t.stok_sebelum)}</td><td>${t.stok_sesudah==null?'—':fmt(t.stok_sesudah)}</td><td>${esc(t.pic)}</td><td>${esc(t.area||'—')}</td><td>${esc(t.keterangan||'—')}</td></tr>`;
  }).join('') : `<tr><td colspan="9" class="chem-empty">Tidak ada transaksi pada filter ini.</td></tr>`;
}

async function loadData(sharedRange, useLocalFilter=false) {
  const status = document.getElementById('chemStatus');
  if (status) status.textContent = 'Memuat data Supabase…';
  try {
    const db = getClient();
    const [chemRes,stockRes,picRes,latestRes] = await Promise.all([
      db.from('master_chemical').select('*').eq('aktif',true).order('nama_chemical'),
      db.from('v_chemical_stock').select('*').order('nama_chemical'),
      db.from('master_pic').select('nama').eq('aktif',true).order('nama'),
      db.from('chemical_transactions').select('chemical_id,waktu_submit,shift,pic')
        .order('waktu_submit',{ascending:false}).limit(5000)
    ]);
    if (chemRes.error) throw chemRes.error;
    if (stockRes.error) throw stockRes.error;
    if (picRes.error) throw picRes.error;
    if (latestRes.error) throw latestRes.error;

    let q = db.from('chemical_transactions').select('*').order('tanggal',{ascending:false}).order('waktu_submit',{ascending:false}).limit(5000);
    const from = useLocalFilter ? document.getElementById('chemFrom').value : sharedRange.from;
    const to = useLocalFilter ? document.getElementById('chemTo').value : sharedRange.to;
    if (from) q = q.gte('tanggal',from);
    if (to) q = q.lte('tanggal',to);
    const txRes = await q;
    if (txRes.error) throw txRes.error;

    cache.chemicals = chemRes.data || [];
    cache.stocks = stockRes.data || [];
    cache.transactions = txRes.data || [];
    cache.pics = [...new Set((picRes.data || []).map(x => x.nama).filter(Boolean))];
    const seenChemical = new Set();
    cache.latestTransactions = (latestRes.data || []).filter(t => {
      const key = String(t.chemical_id);
      if (seenChemical.has(key)) return false;
      seenChemical.add(key);
      return true;
    });
    renderSelectors();
    renderAnalytics();
    if (status) status.textContent = `${cache.transactions.length} transaksi dimuat.`;
  } catch (e) {
    if (status) status.textContent = `Gagal memuat: ${e.message || e}`;
    console.error('Chemical Stock:',e);
  }
}

async function saveTransaction(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const button = document.getElementById('chemSave');
  const msg = document.getElementById('chemTxMessage');
  const fd = new FormData(form);
  const payload = {
    p_chemical_id: Number(fd.get('chemical_id')),
    p_tanggal: fd.get('tanggal'),
    p_shift: Number(fd.get('shift')),
    p_jenis_transaksi: fd.get('jenis_transaksi'),
    p_jumlah: Number(fd.get('jumlah')),
    p_pic: String(fd.get('pic')||'').trim(),
    p_area: fd.get('area'),
    p_keterangan: fd.get('keterangan')
  };
  if (!payload.p_chemical_id) { msg.textContent='Pilih chemical.'; return; }
  if (![1,2,3].includes(payload.p_shift)) { msg.textContent='Pilih shift 1, 2, atau 3.'; return; }
  if (payload.p_jenis_transaksi === 'OUT' && !['WTP','Boiler'].includes(payload.p_area)) { msg.textContent='Untuk transaksi keluar, area WTP atau Boiler wajib dipilih.'; return; }
  if (!Number.isFinite(payload.p_jumlah) || payload.p_jumlah <= 0) { msg.textContent='Jumlah harus lebih dari nol.'; return; }
  button.disabled = true;
  msg.textContent = 'Menyimpan transaksi…';
  try {
    const {error} = await getClient().rpc('record_chemical_transaction',payload);
    if (error) throw error;
    msg.textContent = 'Transaksi berhasil disimpan.';
    form.reset();
    form.elements.tanggal.value = today();
    updateAreaRequirement();
    await loadData(getCurrentRange(), false);
  } catch(e) {
    msg.textContent = `Gagal: ${e.message||e}`;
  } finally { button.disabled = false; }
}

async function saveMaster(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const button = document.getElementById('chemMasterSave');
  const msg = document.getElementById('chemMasterMessage');
  const fd = new FormData(form);
  const payload = {
    nama_chemical:String(fd.get('nama_chemical')||'').trim(),
    kategori:String(fd.get('kategori')||'').trim()||null,
    satuan:String(fd.get('satuan')||'').trim(),
    stok_minimum:Number(fd.get('stok_minimum')||0),
    lokasi_penyimpanan:String(fd.get('lokasi_penyimpanan')||'').trim()||null,
    catatan:String(fd.get('catatan')||'').trim()||null
  };
  if (!payload.nama_chemical || !payload.satuan || !['WTP','Boiler'].includes(payload.kategori)) { msg.textContent='Nama, kategori WTP/Boiler, dan satuan wajib diisi.'; return; }
  button.disabled = true;
  msg.textContent = 'Menyimpan master chemical…';
  try {
    const {error} = await getClient().from('master_chemical').insert(payload);
    if (error) throw error;
    msg.textContent = 'Chemical berhasil ditambahkan.';
    form.reset();
    form.elements.stok_minimum.value='0';
    await loadData(getCurrentRange(),false);
  } catch(e) { msg.textContent = `Gagal: ${e.message||e}`; }
  finally { button.disabled = false; }
}

function getCurrentRange() {
  const from = document.getElementById('dateFrom')?.value || '';
  const to = document.getElementById('dateTo')?.value || '';
  return {from,to};
}
function exportCSV() {
  const rows = activeTransactions();
  const headers = ['tanggal','chemical','jenis_transaksi','jumlah','stok_sebelum','stok_sesudah','pic','area','keterangan'];
  const data = rows.map(t => {
    const c = cache.chemicals.find(x=>String(x.id)===String(t.chemical_id));
    return [t.tanggal,c?.nama_chemical||'',t.jenis_transaksi,t.jumlah,t.stok_sebelum,t.stok_sesudah,t.pic,t.area,t.keterangan];
  });
  const csv = [headers,...data].map(row=>row.map(v=>`"${String(v??'').replace(/"/g,'""')}"`).join(',')).join('\r\n');
  const blob = new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8;'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href=url; a.download='chemical_transactions.csv'; a.click();
  URL.revokeObjectURL(url);
}

export async function refreshChemicalStock(getPeriod) {
  setHeading();
  const root = document.getElementById('pageView');
  if (!root) return;
  const range = getRange(getPeriod);
  renderShell(root,range);
  await loadData(range,false);
}
