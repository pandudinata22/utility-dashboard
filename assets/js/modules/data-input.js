import { getClient } from '../services/supabase-client.js';

const TABLES = {
  kompresor: {
    title: 'Kompresor', table: 'kompresor',
    fields: ['tanggal','jam','shift','pic','unit','mode','running_hour','tekanan_sistem_bar','flow_nm3_jam','suhu_motor_c','suhu_oli_c']
  },
  n2_generator: {
    title: 'N2 Generator', table: 'n2_generator',
    fields: ['tanggal','jam','shift','pic','unit','status','running_hour','suhu_unit_c','freq_min_hz','freq_max_hz','power_min_kw','power_max_kw','suhu_h_c','suhu_l_c','purity_pct','flow_purify_lpm','p_compressor_mpa','p_dryer_mpa','p_absa_mpa','p_absb_mpa','p_nitrogen_mpa','p_filter_mpa','suhu_area_c','tekanan_output_mpa']
  },
  boiler: {
    title: 'Boiler', table: 'boiler',
    fields: ['tanggal','jam','shift','pic','unit','status','steam_pressure_mpa','flue_gas_c','feed_water_c','scale_monitor_c','header_pressure_kgcm2','gas_pressure_mpa','cleaning_strainer','chemical','blowdown','steam_output_ton']
  },
  wtp: {
    title: 'WTP', table: 'wtp',
    fields: ['tanggal','jam','shift','pic','status_wtp','arus_hpp_a','suhu_hpp_c','arus_booster_a','suhu_booster_c','arus_dist_gd4_a','suhu_dist_gd4_c','arus_dist_gd67_a','suhu_dist_gd67_c','mmf_inlet_kgcm2','tds_ppm','konduktivitas_us','permeate_ro_lpm','reject_ro_lpm','ro_pressure_kgcm2','cartridge_pressure_kgcm2','chemical','backwash_mmf','air_backwash_before','air_backwash_after','regenerasi_softener','cip','uv','level_ro1_pct','level_ro2_pct','level_ro_gd4_pct']
  },
  lvmdp: {
    title: 'LVMDP & Trafo', table: 'lvmdp',
    fields: ['tanggal','jam','shift','pic','l147_kva','l147_kw','l147_v','l147_a','l147_pf','l147_balance_v','l147_balance_a','l197_kva','l197_kw','l197_v','l197_a','l197_pf','l197_balance_v','l197_balance_a','l555_kva','l555_kw','l555_v','l555_a','l555_pf','l555_balance_v','l555_balance_a','t630_suhu_busbar_c','t630_suhu_oli_c','t630_level_oli','t630_bocor','t2000_suhu_busbar_c','t2000_suhu_oli_c','t2000_level_oli','t2000_bocor']
  },
  energi: {
    title: 'Energy Monitoring', table: 'energi',
    fields: ['tanggal','jam','shift','pic','kwh_147_wbp','kwh_147_lwbp','kwh_197_wbp','kwh_197_lwbp','kwh_555_wbp','kwh_555_lwbp','pf_cap125','pf_cap150','pf_cap300']
  },
  gas: {
    title: 'Gas Monitoring', table: 'gas',
    fields: ['tanggal','jam','shift','pic','evc_gd67_m3','tekanan_gd67_bar','evc_gd4_m3','tekanan_gd4_bar']
  },
  air: {
    title: 'Water Monitoring', table: 'air',
    fields: ['tanggal','jam','shift','pic','meter_sibel1','meter_sibel2','meter_sibel3','meter_sibel4','meter_sibel5','meter_sibel6']
  },
  kebersihan: {
    title: 'Area Cleanliness', table: 'kebersihan',
    fields: ['tanggal','jam','shift','pic','lokasi','lantai_bersih','tidak_ada_genangan','tidak_ada_sarang_laba','tidak_ada_berantakan','skor_pct','dokumentasi']
  }
};

const LABELS = {
  tanggal:['Tanggal','date'], jam:['Jam','time'], shift:['Shift',''], pic:['PIC',''],
  unit:['Unit',''], mode:['Mode',''], status:['Status',''], status_wtp:['Status WTP',''],
  running_hour:['Running Hour','jam'], tekanan_sistem_bar:['Tekanan Sistem','bar'], flow_nm3_jam:['Flow','Nm³/jam'],
  suhu_motor_c:['Suhu Motor','°C'], suhu_oli_c:['Suhu Oli','°C'], suhu_unit_c:['Suhu Unit','°C'],
  freq_min_hz:['Frekuensi Minimum','Hz'], freq_max_hz:['Frekuensi Maksimum','Hz'],
  power_min_kw:['Power Minimum','kW'], power_max_kw:['Power Maksimum','kW'],
  suhu_h_c:['Suhu H','°C'], suhu_l_c:['Suhu L','°C'], purity_pct:['Purity','%'],
  flow_purify_lpm:['Flow Purify','LPM'], p_compressor_mpa:['Pressure Compressor','MPa'],
  p_dryer_mpa:['Pressure Dryer','MPa'], p_absa_mpa:['Pressure Absorber A','MPa'], p_absb_mpa:['Pressure Absorber B','MPa'],
  p_nitrogen_mpa:['Pressure Nitrogen','MPa'], p_filter_mpa:['Pressure Filter','MPa'], suhu_area_c:['Suhu Area','°C'], tekanan_output_mpa:['Tekanan Output','MPa'],
  steam_pressure_mpa:['Steam Pressure','MPa'], flue_gas_c:['Flue Gas','°C'], feed_water_c:['Feed Water','°C'],
  scale_monitor_c:['Scale Monitor','°C'], header_pressure_kgcm2:['Header Pressure','kg/cm²'], gas_pressure_mpa:['Gas Pressure','MPa'],
  cleaning_strainer:['Cleaning Strainer',''], chemical:['Chemical',''], blowdown:['Blowdown',''], steam_output_ton:['Steam Output','ton'],
  arus_hpp_a:['Arus HPP','A'], suhu_hpp_c:['Suhu HPP','°C'], arus_booster_a:['Arus Booster','A'], suhu_booster_c:['Suhu Booster','°C'],
  arus_dist_gd4_a:['Arus Distribusi GD4','A'], suhu_dist_gd4_c:['Suhu Distribusi GD4','°C'], arus_dist_gd67_a:['Arus Distribusi GD6/7','A'], suhu_dist_gd67_c:['Suhu Distribusi GD6/7','°C'],
  mmf_inlet_kgcm2:['MMF Inlet','kg/cm²'], tds_ppm:['TDS','ppm'], konduktivitas_us:['Konduktivitas','µS/cm'],
  permeate_ro_lpm:['RO Permeate','LPM'], reject_ro_lpm:['RO Reject','LPM'], ro_pressure_kgcm2:['RO Pressure','kg/cm²'],
  cartridge_pressure_kgcm2:['Cartridge Pressure','kg/cm²'], backwash_mmf:['Backwash MMF',''], air_backwash_before:['Air Backwash Sebelum',''], air_backwash_after:['Air Backwash Sesudah',''],
  regenerasi_softener:['Regenerasi Softener',''], cip:['CIP',''], uv:['UV',''], level_ro1_pct:['Level RO 1','%'], level_ro2_pct:['Level RO 2','%'], level_ro_gd4_pct:['Level RO GD4','%'],
  l147_kva:['L147 Apparent Power','kVA'], l147_kw:['L147 Active Power','kW'], l147_v:['L147 Voltage','V'], l147_a:['L147 Current','A'], l147_pf:['L147 Power Factor','PF'], l147_balance_v:['L147 Voltage Balance','%'], l147_balance_a:['L147 Current Balance','%'],
  l197_kva:['L197 Apparent Power','kVA'], l197_kw:['L197 Active Power','kW'], l197_v:['L197 Voltage','V'], l197_a:['L197 Current','A'], l197_pf:['L197 Power Factor','PF'], l197_balance_v:['L197 Voltage Balance','%'], l197_balance_a:['L197 Current Balance','%'],
  l555_kva:['L555 Apparent Power','kVA'], l555_kw:['L555 Active Power','kW'], l555_v:['L555 Voltage','V'], l555_a:['L555 Current','A'], l555_pf:['L555 Power Factor','PF'], l555_balance_v:['L555 Voltage Balance','%'], l555_balance_a:['L555 Current Balance','%'],
  t630_suhu_busbar_c:['Trafo 630 - Suhu Busbar','°C'], t630_suhu_oli_c:['Trafo 630 - Suhu Oli','°C'], t630_level_oli:['Trafo 630 - Level Oli',''], t630_bocor:['Trafo 630 - Kebocoran',''],
  t2000_suhu_busbar_c:['Trafo 2000 - Suhu Busbar','°C'], t2000_suhu_oli_c:['Trafo 2000 - Suhu Oli','°C'], t2000_level_oli:['Trafo 2000 - Level Oli',''], t2000_bocor:['Trafo 2000 - Kebocoran',''],
  pf_cap125:['PF Cap Bank 125 kVAr','PF'], pf_cap150:['PF Cap Bank 150 kVAr','PF'], pf_cap300:['PF Cap Bank 300 kVAr','PF'],
  evc_gd67_m3:['EVC GD6/7','m³'], tekanan_gd67_bar:['Tekanan Gas GD6/7','bar'], evc_gd4_m3:['EVC GD4','m³'], tekanan_gd4_bar:['Tekanan Gas GD4','bar'],
  meter_sibel1:['Meter Sibel 1','m³'], meter_sibel2:['Meter Sibel 2','m³'], meter_sibel3:['Meter Sibel 3','m³'], meter_sibel4:['Meter Sibel 4','m³'], meter_sibel5:['Meter Sibel 5','m³'], meter_sibel6:['Meter Sibel 6','m³'],
  lokasi:['Lokasi',''], lantai_bersih:['Lantai Bersih',''], tidak_ada_genangan:['Tidak Ada Genangan',''], tidak_ada_sarang_laba:['Tidak Ada Sarang Laba-laba',''], tidak_ada_berantakan:['Tidak Ada Barang Berantakan',''], skor_pct:['Skor Kebersihan','%'], dokumentasi:['Dokumentasi','URL/path']
};

const DERIVED = {
  air: { meter:['meter_sibel1','meter_sibel2','meter_sibel3','meter_sibel4','meter_sibel5','meter_sibel6'], usage:['pakai_sibel1','pakai_sibel2','pakai_sibel3','pakai_sibel4','pakai_sibel5','pakai_sibel6'], total:'total_pakai' },
  energi: { meter:['kwh_147_wbp','kwh_147_lwbp','kwh_197_wbp','kwh_197_lwbp','kwh_555_wbp','kwh_555_lwbp'], usage:['pakai_147_wbp','pakai_147_lwbp','pakai_197_wbp','pakai_197_lwbp','pakai_555_wbp','pakai_555_lwbp'] },
  gas: { meter:['evc_gd67_m3','evc_gd4_m3'], usage:['pakai_gd67_m3','pakai_gd4_m3'] }
};

const human = key => LABELS[key]?.[0] || key.replaceAll('_',' ').replace(/\b\w/g,c=>c.toUpperCase());
const unit = key => LABELS[key]?.[1] || '';
const esc = s => String(s ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const isNumeric = key => !['tanggal','jam','shift','pic','unit','mode','status','status_wtp','cleaning_strainer','chemical','blowdown','backwash_mmf','regenerasi_softener','cip','uv','lokasi','lantai_bersih','tidak_ada_genangan','tidak_ada_sarang_laba','tidak_ada_berantakan','dokumentasi','t630_level_oli','t630_bocor','t2000_level_oli','t2000_bocor'].includes(key);

export async function refreshDataInput() {
  const root = document.getElementById('pageView');
  if (!root) return;
  root.innerHTML = `
    <section class="card panel" style="padding:22px">
      <div class="panel-head"><div><h3>Form Input Monitoring Utility</h3><p>Form mengikuti kolom pada tabel database masing-masing kategori equipment.</p></div></div>
      <div style="display:grid;grid-template-columns:minmax(220px,360px) 1fr;gap:14px;margin:18px 0">
        <label>Kategori<select id="di-category" required style="width:100%;padding:11px;border:1px solid #d5dbe7;border-radius:8px"><option value="">Pilih kategori</option>${Object.entries(TABLES).map(([k,v])=>`<option value="${k}">${v.title}</option>`).join('')}</select></label>
        <div id="di-status" role="status" style="align-self:end;color:#64748b">Pilih kategori untuk menampilkan field database.</div>
      </div>
      <form id="di-form"><div id="di-fields" class="kpi-grid"></div><div style="margin-top:18px;display:flex;gap:10px;align-items:center"><button class="btn-primary" type="submit" id="di-save" disabled>Simpan Data</button><button class="btn-light" type="reset">Reset</button></div></form>
    </section>`;
  const category = root.querySelector('#di-category');
  const fieldsBox = root.querySelector('#di-fields');
  const form = root.querySelector('#di-form');
  const status = root.querySelector('#di-status');
  const save = root.querySelector('#di-save');
  category.addEventListener('change', () => buildForm(category.value));
  async function getOptions(client, table, field) {
    const {data,error}=await client.from(table).select(field).not(field,'is',null).limit(1000);
    if(error) throw error;
    return [...new Set((data||[]).map(r=>r[field]).filter(v=>v!==null && String(v).trim()!=='' ).map(String))].sort((a,b)=>a.localeCompare(b,'id'));
  }
  async function buildForm(key) {
    fieldsBox.innerHTML=''; save.disabled=true;
    if(!key) return;
    const cfg=TABLES[key], client=getClient();
    status.textContent='Memuat referensi dropdown dari database…';
    try {
      let picOptions=[];
      const {data:picData,error:picError}=await client.from('master_pic').select('nama').eq('aktif',true).order('nama');
      if(picError) throw picError;
      picOptions=(picData||[]).map(x=>x.nama).filter(Boolean);
      const fields=[];
      for(const field of cfg.fields) {
        let options=null;
        if(field==='shift') options=['1','2','3'];
        else if(field==='pic') options=picOptions;
        else if(field==='tanggal' || field==='jam') options=null;
        else if(!isNumeric(field)) options=await getOptions(client,cfg.table,field);
        fields.push({field,options});
      }
      fieldsBox.innerHTML=fields.map(({field,options})=>{
        const label=human(field), u=unit(field);
        let control='';
        if(field==='tanggal') control=`<input name="${field}" type="date" required>`;
        else if(field==='jam') control=`<input name="${field}" type="time" required>`;
        else if(options) control=`<select name="${field}" required><option value="">Pilih ${esc(label)}</option>${options.map(v=>`<option value="${esc(v)}">${esc(v)}</option>`).join('')}</select>${options.length?'':`<small style="color:#b45309">Belum ada opsi tersimpan pada kolom ${esc(field)} di tabel ${esc(cfg.table)}.</small>`}`;
        else control=`<input name="${field}" type="number" step="any" required>`;
        return `<label style="display:flex;flex-direction:column;gap:6px;font-size:13px;font-weight:600">${esc(label)}${u?` (${esc(u)})`:''}${control}</label>`;
      }).join('');
      const noOptions=fields.filter(x=>x.options && !x.options.length && !['shift'].includes(x.field));
      save.disabled=noOptions.length>0;
      status.textContent=noOptions.length?`Belum bisa menyimpan: opsi dropdown belum tersedia untuk ${noOptions.map(x=>x.field).join(', ')}.`:`${cfg.title}: ${fields.length} field wajib diisi. Dropdown menggunakan data aktual tabel.`;
    } catch(err) {
      status.textContent=`Gagal memuat referensi database: ${err.message}`;
      fieldsBox.innerHTML='';
    }
  }
  form.addEventListener('submit', async ev=>{
    ev.preventDefault();
    const key=category.value, cfg=TABLES[key], client=getClient();
    if(!cfg) return;
    save.disabled=true; status.textContent='Memvalidasi dan menyimpan data…';
    try {
      const payload={};
      for(const field of cfg.fields) {
        const el=form.elements[field];
        if(!el || !String(el.value).trim()) throw new Error(`Field ${human(field)} wajib diisi.`);
        payload[field]=isNumeric(field)?Number(el.value):el.value;
        if(isNumeric(field) && !Number.isFinite(payload[field])) throw new Error(`Nilai ${human(field)} tidak valid.`);
      }
      const derived=DERIVED[key];
      if(derived) {
        const selectCols=derived.meter.join(',');
        const {data:prevRows,error}=await client.from(cfg.table).select(selectCols).order('waktu_submit',{ascending:false}).limit(1);
        if(error) throw error;
        const previous=prevRows?.[0]||null;
        let total=0;
        derived.meter.forEach((meter,i)=>{
          const current=Number(payload[meter]);
          const old=previous?Number(previous[meter] ?? current):current;
          if(previous && current<old) throw new Error(`Pembacaan ${human(meter)} (${current}) lebih kecil dari data sebelumnya (${old}). Simpan dibatalkan; periksa kemungkinan reset/rollover meter.`);
          const usage=previous?current-old:0;
          payload[derived.usage[i]]=usage; total+=usage;
        });
        if(derived.total) payload[derived.total]=total;
        if(!previous) status.textContent='Data pertama dianggap baseline; pemakaian otomatis dicatat 0.';
      }
      const {error}=await client.from(cfg.table).insert(payload);
      if(error) throw error;
      status.textContent='Data berhasil disimpan.';
      form.reset();
    } catch(err) {
      status.textContent=`Gagal menyimpan: ${err.message}`;
    } finally { save.disabled=false; }
  });
}
