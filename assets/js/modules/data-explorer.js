import { getClient } from '../services/supabase-client.js';

const TABLES = {
  kompresor: { label:'Kompresor', cols:['id','waktu_submit','tanggal','jam','shift','pic','unit','mode','running_hour','tekanan_sistem_bar','flow_nm3_jam','suhu_motor_c','suhu_oli_c','indikator_suhu_oli','bunyi_abnormal','bocor_oli','alarm','indikator_humidity_temp'] },
  n2_generator: { label:'N2 Generator', cols:['id','waktu_submit','tanggal','jam','shift','pic','unit','status','running_hour','suhu_unit_c','freq_min_hz','freq_max_hz','power_min_kw','power_max_kw','suhu_h_c','suhu_l_c','purity_pct','flow_purify_lpm','p_compressor_mpa','p_dryer_mpa','p_absa_mpa','p_absb_mpa','p_nitrogen_mpa','p_filter_mpa','suhu_area_c','tekanan_output_mpa'] },
  boiler: { label:'Boiler', cols:['id','waktu_submit','tanggal','jam','shift','pic','unit','status','steam_pressure_mpa','flue_gas_c','feed_water_c','scale_monitor_c','header_pressure_kgcm2','gas_pressure_mpa','cleaning_strainer','chemical','blowdown','steam_output_ton'] },
  wtp: { label:'WTP', cols:['id','waktu_submit','tanggal','jam','shift','pic','status_wtp','arus_hpp_a','suhu_hpp_c','arus_booster_a','suhu_booster_c','arus_dist_gd4_a','suhu_dist_gd4_c','arus_dist_gd67_a','suhu_dist_gd67_c','mmf_inlet_kgcm2','ph','tds_ppm','konduktivitas_us','permeate_ro_lpm','reject_ro_lpm','ro_pressure_kgcm2','cartridge_pressure_kgcm2','chemical','backwash_mmf','air_backwash_before','air_backwash_after','regenerasi_softener','cip','uv','level_ro1_pct','level_ro2_pct','level_ro_gd4_pct'] },
  lvmdp: { label:'LVMDP & Trafo', cols:['id','waktu_submit','tanggal','jam','shift','pic','l147_kva','l147_kw','l147_v','l147_a','l147_pf','l147_balance_v','l147_balance_a','l197_kva','l197_kw','l197_v','l197_a','l197_pf','l197_balance_v','l197_balance_a','l555_kva','l555_kw','l555_v','l555_a','l555_pf','l555_balance_v','l555_balance_a','t630_suhu_busbar_c','t630_suhu_oli_c','t630_level_oli','t630_bocor','t2000_suhu_busbar_c','t2000_suhu_oli_c','t2000_level_oli','t2000_bocor'] },
  energi: { label:'Energy Monitoring', cols:['id','waktu_submit','tanggal','jam','shift','pic','kwh_147_wbp','kwh_147_lwbp','kwh_197_wbp','kwh_197_lwbp','kwh_555_wbp','kwh_555_lwbp','pakai_147_wbp','pakai_147_lwbp','pakai_197_wbp','pakai_197_lwbp','pakai_555_wbp','pakai_555_lwbp','line_aktif','jumlah_line','pf_cap125','pf_cap150','pf_cap300'] },
  gas: { label:'Gas Monitoring', cols:['id','waktu_submit','tanggal','jam','shift','pic','evc_gd67_m3','pakai_gd67_m3','tekanan_gd67_bar','evc_gd4_m3','pakai_gd4_m3','tekanan_gd4_bar','line_aktif','jumlah_line'] },
  air: { label:'Water Monitoring', cols:['id','waktu_submit','tanggal','jam','shift','pic','meter_sibel1','meter_sibel2','meter_sibel3','meter_sibel4','meter_sibel5','meter_sibel6','pakai_sibel1','pakai_sibel2','pakai_sibel3','pakai_sibel4','pakai_sibel5','pakai_sibel6','total_pakai'] },
  kebersihan: { label:'Area Cleanliness', cols:['id','waktu_submit','tanggal','jam','shift','pic','lokasi','lantai_bersih','tidak_ada_genangan','tidak_ada_sarang_laba','tidak_ada_berantakan','skor_pct','dokumentasi'] }
};

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pretty = s => s.replaceAll('_',' ').replace(/\b\w/g, c=>c.toUpperCase());
const PAGE_SIZE = 100;
let lastEquipment = 'kompresor';

export async function refreshDataExplorer(getPeriod) {
  const root = document.getElementById('pageView');
  if (!root) return;
  root.innerHTML = `
    <style>
      .dx-card{background:#fff;border:1px solid #e5eaf1;border-radius:16px;padding:18px;box-shadow:0 8px 28px rgba(15,23,42,.045)}
      .dx-toolbar{display:flex;gap:12px;align-items:end;flex-wrap:wrap;margin:14px 0}
      .dx-control{display:flex;flex-direction:column;gap:6px;min-width:210px;font-size:11px;font-weight:700;color:#475569}
      .dx-control select{height:40px;padding:8px 12px;border:1px solid #dbe3ee;border-radius:9px;background:#fff;color:#172033}
      .dx-meta{font-size:11px;color:#718096;margin-left:auto}
      .dx-table-wrap{overflow:auto;border:1px solid #e8edf4;border-radius:11px;max-height:65vh}
      .dx-table{width:100%;border-collapse:separate;border-spacing:0;font-size:11px;white-space:nowrap}
      .dx-table th{position:sticky;top:0;background:#f4f7fb;color:#475569;text-align:left;font-size:10px;letter-spacing:.02em;padding:11px 12px;border-bottom:1px solid #e5eaf1;z-index:1}
      .dx-table td{padding:10px 12px;border-bottom:1px solid #eef2f7;color:#334155}
      .dx-table tbody tr:hover{background:#f8fbff}
      .dx-empty{text-align:center!important;color:#94a3b8!important;padding:30px!important}
      .dx-footer{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-top:14px}
      .dx-btn{height:36px;padding:0 13px;border-radius:9px;border:1px solid #dbe3ee;background:#fff;color:#475569;font-size:11px;font-weight:700;cursor:pointer}
      .dx-btn.primary{border:0;background:#176bd6;color:#fff}
      .dx-btn:disabled{opacity:.4;cursor:not-allowed}
      .dx-note{font-size:11px;color:#94a3b8}
      @media(max-width:640px){.dx-card{padding:12px}.dx-control{min-width:100%}.dx-meta{margin-left:0}}
    </style>
    <section class="dx-card">
      <div class="panel-head"><div><h3>Data History Explorer</h3><p>Periksa seluruh riwayat input berdasarkan equipment dan periode yang dipilih.</p></div></div>
      <div class="dx-toolbar">
        <label class="dx-control">FILTER EQUIPMENT
          <select id="dx-equipment">${Object.entries(TABLES).map(([k,v])=>`<option value="${k}" ${k===lastEquipment?'selected':''}>${v.label}</option>`).join('')}</select>
        </label>
        <button class="dx-btn primary" id="dx-load">Tampilkan Data</button>
        <button class="dx-btn" id="dx-export">Export Excel (.xlsx)</button>
        <span class="dx-meta" id="dx-count">Menunggu data…</span>
      </div>
      <div id="dx-status" class="dx-note">Periode mengikuti filter tanggal di bagian atas dashboard.</div>
      <div class="dx-table-wrap" style="margin-top:12px">
        <table class="dx-table"><thead id="dx-head"></thead><tbody id="dx-body"><tr><td class="dx-empty">Pilih equipment untuk menampilkan data history.</td></tr></tbody></table>
      </div>
      <div class="dx-footer">
        <span class="dx-note" id="dx-page-label">—</span>
        <div style="display:flex;gap:8px"><button class="dx-btn" id="dx-prev" disabled>← Sebelumnya</button><button class="dx-btn" id="dx-next" disabled>Berikutnya →</button></div>
      </div>
    </section>`;
  const equipment = root.querySelector('#dx-equipment');
  const head = root.querySelector('#dx-head');
  const body = root.querySelector('#dx-body');
  const countEl = root.querySelector('#dx-count');
  const statusEl = root.querySelector('#dx-status');
  const pageLabel = root.querySelector('#dx-page-label');
  const prev = root.querySelector('#dx-prev');
  const next = root.querySelector('#dx-next');
  const loadBtn = root.querySelector('#dx-load');
  const exportBtn = root.querySelector('#dx-export');
  let page = 0, total = 0, cachedRows = [], currentKey = equipment.value;

  function range() {
    const p = typeof getPeriod === 'function' ? getPeriod() : {};
    return {from:p?.from || '', to:p?.to || ''};
  }
  function queryBase(client, key, from, to, count=false) {
    let q = client.from(key).select('*', count ? {count:'exact'} : {});
    if (from) q = q.gte('tanggal', from);
    if (to) q = q.lte('tanggal', to);
    return q;
  }
  function renderRows(rows) {
    const cols = TABLES[currentKey].cols;
    head.innerHTML = `<tr>${cols.map(c=>`<th>${esc(pretty(c))}</th>`).join('')}</tr>`;
    if (!rows.length) {
      body.innerHTML = `<tr><td class="dx-empty" colspan="${cols.length}">Tidak ada data pada periode ini.</td></tr>`;
      return;
    }
    body.innerHTML = rows.map(row=>`<tr>${cols.map(col=>`<td>${esc(row[col] === null || row[col] === undefined || row[col] === '' ? '—' : row[col])}</td>`).join('')}</tr>`).join('');
  }
  async function loadPage() {
    const client = getClient();
    currentKey = equipment.value;
    lastEquipment = currentKey;
    const {from,to} = range();
    const cfg = TABLES[currentKey];
    statusEl.textContent = `Periode: ${from || 'Semua tanggal'} s/d ${to || 'Hari ini'}. Data diurutkan dari yang terbaru.`;
    loadBtn.disabled = true; exportBtn.disabled = true;
    statusEl.textContent += ' Memuat data…';
    try {
      let q = queryBase(client,currentKey,from,to,true)
        .order('waktu_submit',{ascending:false})
        .range(page*PAGE_SIZE,(page+1)*PAGE_SIZE-1);
      const {data,error,count:rowCount} = await q;
      if(error) throw error;
      cachedRows = data || [];
      total = rowCount || 0;
      renderRows(cachedRows);
      countEl.textContent = `${total.toLocaleString('id-ID')} record`;
      pageLabel.textContent = total ? `Halaman ${page+1} · Menampilkan ${page*PAGE_SIZE+1}–${page*PAGE_SIZE+cachedRows.length} dari ${total}` : 'Belum ada record';
      prev.disabled = page===0;
      next.disabled = (page+1)*PAGE_SIZE>=total;
      statusEl.textContent = `Menampilkan ${cfg.label} · ${from || 'awal data'} s/d ${to || 'terbaru'} · urutan terbaru ke terlama.`;
      exportBtn.disabled = total===0;
    } catch(err) {
      body.innerHTML = `<tr><td class="dx-empty" colspan="${cfg.cols.length}">Gagal memuat data: ${esc(err.message)}</td></tr>`;
      countEl.textContent='Gagal memuat';
      pageLabel.textContent='—'; prev.disabled=true; next.disabled=true;
      statusEl.textContent='Periksa koneksi, hak akses SELECT, dan nama kolom database.';
    } finally { loadBtn.disabled=false; }
  }
  async function exportExcel() {
    if (!window.XLSX) {
      statusEl.textContent='Library Excel belum tersedia. Periksa koneksi internet/CDN lalu refresh halaman.';
      return;
    }
    const client=getClient(), {from,to}=range(), key=equipment.value, cfg=TABLES[key];
    exportBtn.disabled=true; statusEl.textContent='Menyiapkan file Excel seluruh data sesuai filter…';
    try {
      let all=[], start=0, more=true;
      while(more) {
        let q=queryBase(client,key,from,to)
          .order('waktu_submit',{ascending:false})
          .range(start,start+999);
        const {data,error}=await q;
        if(error) throw error;
        const batch=data||[];
        all=all.concat(batch);
        more=batch.length===1000; start+=1000;
      }
      if(!all.length) throw new Error('Tidak ada data untuk diekspor.');
      const ordered=all.map(row=>{
        const out={};
        cfg.cols.forEach(col=>out[pretty(col)]=row[col] ?? '');
        return out;
      });
      const sheet=window.XLSX.utils.json_to_sheet(ordered);
      const book=window.XLSX.utils.book_new();
      window.XLSX.utils.book_append_sheet(book,sheet,cfg.label.slice(0,31));
      const file=`Data_History_${key}_${from||'all'}_${to||'latest'}.xlsx`;
      window.XLSX.writeFile(book,file);
      statusEl.textContent=`Export berhasil: ${all.length.toLocaleString('id-ID')} record.`;
    } catch(err) {
      statusEl.textContent=`Export gagal: ${err.message}`;
    } finally { exportBtn.disabled=total===0; }
  }
  loadBtn.addEventListener('click',()=>{page=0;loadPage();});
  equipment.addEventListener('change',()=>{page=0;loadPage();});
  prev.addEventListener('click',()=>{if(page>0){page--;loadPage();}});
  next.addEventListener('click',()=>{if((page+1)*PAGE_SIZE<total){page++;loadPage();}});
  exportBtn.addEventListener('click',exportExcel);
  await loadPage();
}
