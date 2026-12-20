
import { getClient } from '../services/supabase-client.js';

const TABLES = {
  kompresor: {
    title: 'Kompresor', table: 'kompresor',
    fields: ['tanggal','jam','shift','pic','unit','mode','running_hour','tekanan_sistem_bar','flow_nm3_jam','suhu_motor_c','suhu_oli_c','indikator_suhu_oli','bunyi_abnormal','bocor_oli','alarm','indikator_humidity_temp']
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
    fields: ['tanggal','jam','shift','pic','status_wtp','arus_hpp_a','suhu_hpp_c','arus_booster_a','suhu_booster_c','arus_dist_gd4_a','suhu_dist_gd4_c','arus_dist_gd67_a','suhu_dist_gd67_c','mmf_inlet_kgcm2','ph','tds_ppm','konduktivitas_us','permeate_ro_lpm','reject_ro_lpm','ro_pressure_kgcm2','cartridge_pressure_kgcm2','chemical','backwash_mmf','air_backwash_before','air_backwash_after','regenerasi_softener','cip','uv','level_ro1_pct','level_ro2_pct','level_ro_gd4_pct']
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
    fields: ['tanggal','jam','shift','pic','lokasi','lantai_bersih','tidak_ada_genangan','tidak_ada_sarang_laba','tidak_ada_berantakan']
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
  mmf_inlet_kgcm2:['MMF Inlet','kg/cm²'], ph:['pH',''], tds_ppm:['TDS','ppm'], konduktivitas_us:['Konduktivitas','µS/cm'],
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
  indikator_suhu_oli:['Indikator Suhu Oli',''], bunyi_abnormal:['Bunyi Abnormal',''], bocor_oli:['Bocor Oli',''], alarm:['Alarm',''], indikator_humidity_temp:['Indikator Humidity & Temperature',''],
  lokasi:['Lokasi',''], lantai_bersih:['Lantai Bersih',''], tidak_ada_genangan:['Tidak Ada Genangan',''], tidak_ada_sarang_laba:['Tidak Ada Sarang Laba-laba',''], tidak_ada_berantakan:['Tidak Ada Barang Berantakan',''], skor_pct:['Skor Kebersihan','%'], dokumentasi:['Dokumentasi','URL/path']
};

const DERIVED = {
  air: {
    meter:['meter_sibel1','meter_sibel2','meter_sibel3','meter_sibel4','meter_sibel5','meter_sibel6'],
    usage:['pakai_sibel1','pakai_sibel2','pakai_sibel3','pakai_sibel4','pakai_sibel5','pakai_sibel6'],
    total:'total_pakai'
  },
  energi: {
    meter:['kwh_147_wbp','kwh_147_lwbp','kwh_197_wbp','kwh_197_lwbp','kwh_555_wbp','kwh_555_lwbp'],
    usage:['pakai_147_wbp','pakai_147_lwbp','pakai_197_wbp','pakai_197_lwbp','pakai_555_wbp','pakai_555_lwbp']
  },
  gas: {
    meter:['evc_gd67_m3','evc_gd4_m3'],
    usage:['pakai_gd67_m3','pakai_gd4_m3']
  }
};

const human = key => LABELS[key]?.[0] || key.replaceAll('_',' ').replace(/\b\w/g,c=>c.toUpperCase());
const unit = key => LABELS[key]?.[1] || '';
const esc = s => String(s ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

// Daftar field pilihan ditetapkan eksplisit agar tidak divalidasi sebagai angka.
const DROPDOWN_FIELDS = new Set([
  'tanggal','jam','shift','pic','unit','mode','status','status_wtp',
  'cleaning_strainer','chemical','blowdown','backwash_mmf',
  'air_backwash_before','air_backwash_after','regenerasi_softener','cip','uv',
  'indikator_suhu_oli','bunyi_abnormal','bocor_oli','alarm','indikator_humidity_temp',
  'l147_balance_v','l147_balance_a','l197_balance_v','l197_balance_a','l555_balance_v','l555_balance_a',
  't630_level_oli','t630_bocor','t2000_level_oli','t2000_bocor',
  'lokasi','lantai_bersih','tidak_ada_genangan','tidak_ada_sarang_laba','tidak_ada_berantakan','dokumentasi'
]);

const isNumeric = key => !DROPDOWN_FIELDS.has(key);

// Opsi tetap untuk dropdown operasional.
const FIXED_DROPDOWN_OPTIONS = {
  status_wtp: ['Running','Not Running'],
  backwash_mmf: ['Sudah','Belum'],
  air_backwash_before: ['Keruh','Jernih'],
  air_backwash_after: ['Keruh','Jernih'],
  regenerasi_softener: ['Sudah','Belum'],
  cip: ['Sudah','Belum'],
  uv: ['ON','OFF'],
  indikator_suhu_oli: ['Normal','Abnormal'],
  bunyi_abnormal: ['Ada','Tidak Ada'],
  bocor_oli: ['Ada','Tidak Ada'],
  alarm: ['Ada','Tidak Ada'],
  indikator_humidity_temp: ['Normal','Abnormal'],
  cleaning_strainer: ['Sudah','Belum'],
  l147_balance_v: ['Ya','Tidak'],
  l147_balance_a: ['Ya','Tidak'],
  l197_balance_v: ['Ya','Tidak'],
  l197_balance_a: ['Ya','Tidak'],
  l555_balance_v: ['Ya','Tidak'],
  l555_balance_a: ['Ya','Tidak'],
  t630_level_oli: ['Normal','Rendah'],
  t2000_level_oli: ['Normal','Rendah'],
  t630_bocor: ['Ada','Tidak Ada'],
  t2000_bocor: ['Ada','Tidak Ada'],
  lantai_bersih: ['Ya','Tidak'],
  tidak_ada_genangan: ['Ya','Tidak'],
  tidak_ada_sarang_laba: ['Ya','Tidak'],
  tidak_ada_berantakan: ['Ya','Tidak']
};

export async function refreshDataInput() {
  const root = document.getElementById('pageView');
  if (!root) return;

  root.innerHTML = `
    <style>
      .di-form-shell{padding:26px!important;border:1px solid #e5eaf2;box-shadow:0 12px 34px rgba(15,23,42,.06);border-radius:18px}
      .di-form-grid{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));column-gap:18px;row-gap:18px;align-items:start}
      .di-field{display:flex;flex-direction:column;gap:7px;min-width:0;font-size:13px;font-weight:650;color:#344256}
      .di-field-label{display:flex;align-items:baseline;gap:5px;flex-wrap:wrap;min-height:20px;line-height:1.35}
      .di-field input,.di-field select{box-sizing:border-box;width:100%;height:48px;min-height:48px;padding:10px 13px;border:1px solid #d9e1ec;border-radius:11px;background:#fff;color:#172033;font:inherit;transition:border-color .15s,box-shadow .15s}
      .di-field input:focus,.di-field select:focus{outline:none;border-color:#3478d4;box-shadow:0 0 0 3px rgba(52,120,212,.13)}
      .di-field input[readonly]{background:#f1f5f9;color:#475569;cursor:not-allowed}
      .di-field input::placeholder{color:#a0aaba;font-weight:400;opacity:1}
      .di-example-note{display:block;margin-top:3px;color:#9aa5b5;font-size:11px;font-weight:400;line-height:1.3}
      .di-unit{font-size:12px;font-weight:500;color:#718096;white-space:nowrap}
      .di-status{padding:10px 13px;background:#f4f7fb;border-radius:10px;color:#53647a;font-size:13px}
      .di-warning{margin:14px 0 18px;padding:14px 17px;border:1px solid #f2d28b;border-left:4px solid #d99a22;background:#fff9e9;border-radius:11px;color:#654b16;font-size:13px;line-height:1.5}
      .di-warning strong{display:block;margin-bottom:5px;font-size:13px}
      .di-warning ul{margin:5px 0 0;padding-left:19px}
      .di-warning li{margin:2px 0}
      .di-actions .btn-primary{min-height:42px;padding:0 20px;border-radius:10px}
      .di-success-overlay{position:fixed;inset:0;z-index:9999;display:none;align-items:center;justify-content:center;padding:20px;background:rgba(15,23,42,.55);backdrop-filter:blur(4px)}
      .di-success-overlay.is-open{display:flex}
      .di-success-dialog{width:min(100%,420px);padding:30px 26px 24px;background:#fff;border:1px solid #e5eaf2;border-radius:20px;box-shadow:0 24px 70px rgba(15,23,42,.24);text-align:center;animation:diSuccessIn .2s ease-out}
      .di-success-icon{width:68px;height:68px;margin:0 auto 17px;display:grid;place-items:center;border-radius:50%;background:#dcfce7;color:#16a34a;font-size:38px;font-weight:800}
      .di-success-dialog h3{margin:0 0 9px;color:#172033;font-size:21px}
      .di-success-dialog p{margin:0 0 22px;color:#64748b;font-size:14px;line-height:1.55}
      .di-success-dialog button{min-width:130px;min-height:42px;border:0;border-radius:10px;background:#16a34a;color:#fff;font-weight:700;cursor:pointer}
      @keyframes diSuccessIn{from{opacity:0;transform:translateY(8px) scale(.98)}to{opacity:1;transform:translateY(0) scale(1)}}

      /* Tampilan field Air Backwash ketika tidak aktif */
      .di-field select:disabled {
        background:#e5e7eb !important;
        color:#9ca3af !important;
        border-color:#d1d5db !important;
        cursor:not-allowed !important;
        opacity:1;
      }
      .di-field.is-disabled {
        opacity:.5;
      }

      @media(max-width:1200px){.di-form-grid{grid-template-columns:repeat(3,minmax(0,1fr))}}
      @media(max-width:760px){.di-form-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}}
      @media(max-width:480px){.di-form-shell{padding:16px!important}.di-form-grid{grid-template-columns:1fr}}
    </style>

    <section class="card panel di-form-shell">
      <div class="panel-head">
        <div>
          <h3>Form Input Monitoring Utility</h3>
          <p>Form mengikuti kolom pada tabel database masing-masing kategori equipment.</p>
        </div>
      </div>

      <div class="di-warning" role="note">
        <strong>PERHATIAN – ATURAN PENGISIAN</strong>
        <ul>
          <li>Semua kolom wajib diisi, kecuali field yang dinonaktifkan oleh aturan form.</li>
          <li>Validasi minimum dan maksimum seluruh parameter Numeric mengikuti nilai pada Master Batas.</li>
          <li>Angka ribuan ditulis tanpa titik atau pemisah, contoh: <b>1500</b>.</li>
          <li>Angka desimal menggunakan koma, contoh: <b>12,5</b>.</li>
          <li>Jangan gunakan titik sebagai pemisah desimal atau ribuan.</li>
        </ul>
      </div>

      <div style="display:grid;grid-template-columns:minmax(220px,360px) 1fr;gap:14px;margin:18px 0;align-items:end">
        <label>
          Kategori
          <select id="di-category" required style="width:100%;padding:11px;border:1px solid #d5dbe7;border-radius:8px">
            <option value="">Pilih kategori</option>
            ${Object.entries(TABLES).map(([k,v])=>`<option value="${k}">${v.title}</option>`).join('')}
          </select>
        </label>
        <div id="di-status" class="di-status" role="status">Pilih kategori untuk menampilkan field database.</div>
      </div>

      <form id="di-form">
        <div id="di-fields" class="di-form-grid"></div>
        <div class="di-actions" style="margin-top:22px;display:flex;gap:10px;align-items:center">
          <button class="btn-primary" type="submit" id="di-save" disabled>Simpan Data</button>
          <button class="btn-light" type="reset">Reset</button>
        </div>
      </form>
    </section>

    <div class="di-success-overlay" id="di-success-overlay" role="presentation" aria-hidden="true">
      <div class="di-success-dialog" role="dialog" aria-modal="true" aria-labelledby="di-success-title" aria-describedby="di-success-message">
        <div class="di-success-icon" aria-hidden="true">✓</div>
        <h3 id="di-success-title">Data Berhasil Disimpan!</h3>
        <p id="di-success-message">Data monitoring utility Anda telah berhasil tersimpan ke database.</p>
        <button type="button" id="di-success-close">Selesai</button>
      </div>
    </div>
  `;

  const category = root.querySelector('#di-category');
  const fieldsBox = root.querySelector('#di-fields');
  const form = root.querySelector('#di-form');
  const status = root.querySelector('#di-status');
  const save = root.querySelector('#di-save');
  const successOverlay = root.querySelector('#di-success-overlay');
  const successClose = root.querySelector('#di-success-close');

  function closeSuccessPopup() {
    successOverlay.classList.remove('is-open');
    successOverlay.setAttribute('aria-hidden','true');
  }

  function showSuccessPopup(categoryTitle) {
    const message = root.querySelector('#di-success-message');
    if (message) message.textContent = `Data ${categoryTitle} berhasil tersimpan ke database.`;
    successOverlay.classList.add('is-open');
    successOverlay.setAttribute('aria-hidden','false');
    successClose.focus();
  }

  successClose.addEventListener('click', closeSuccessPopup);
  successOverlay.addEventListener('click', event => {
    if (event.target === successOverlay) closeSuccessPopup();
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && successOverlay.classList.contains('is-open')) closeSuccessPopup();
  });

  const periodBar = document.querySelector('.filter-bar');
  if (periodBar) periodBar.style.display = 'none';

  if (!window.__diPeriodVisibilityBound) {
    window.__diPeriodVisibilityBound = true;

    document.addEventListener('click', event => {
      const nav = event.target.closest?.('.nav-link[data-page]');
      if (!nav) return;

      const bar = document.querySelector('.filter-bar');
      if (bar) bar.style.display = nav.dataset.page === 'input' ? 'none' : '';
    });
  }

  category.addEventListener('change', () => buildForm(category.value));

  let clockTimer = null;

  function updateAutoTime() {
    const now = new Date();
    const pad = n => String(n).padStart(2,'0');

    const dateEl = form.elements.tanggal;
    const timeEl = form.elements.jam;
    const shiftEl = form.elements.shift;

    if (!dateEl || !timeEl || !shiftEl) return;

    dateEl.value = `${now.getFullYear()}-${pad(now.getMonth()+1)}-${pad(now.getDate())}`;
    timeEl.value = `${pad(now.getHours())}:${pad(now.getMinutes())}`;

    const h = now.getHours();
    shiftEl.value = h >= 7 && h < 15 ? '1' : h >= 15 && h < 23 ? '2' : '3';
  }

  async function getOptions(client, table, field) {
    const {data,error} = await client
      .from(table)
      .select(field)
      .not(field,'is',null)
      .limit(1000);

    if (error) throw error;

    return [...new Set((data || [])
      .map(r => r[field])
      .filter(v => v !== null && String(v).trim() !== '')
      .map(String))]
      .sort((a,b) => a.localeCompare(b,'id'));
  }

  function n2UnitKey(value) {
    const text = String(value || '').trim().toUpperCase();

    const siteMatch = text.match(/GD\s*\.?\s*([46])/i);
    const generatorMatch = text.match(/GENERATOR\s*0?([12])/i);

    if (siteMatch && generatorMatch) {
      return `GD${siteMatch[1]}_L${generatorMatch[1]}`;
    }

    const compact = text.replace(/[_-]/g, ' ');
    const gd = compact.match(/GD\s*\.?\s*([46])/i)?.[1];
    const line = compact.match(/(?:LINE|L)\s*0?([12])/i)?.[1];

    if (gd && line) return `GD${gd}_L${line}`;

    return null;
  }

  function selectedN2UnitKey(value) {
    return n2UnitKey(value);
  }

  async function updateHistoricalExamples(key, client) {
    const cfg = TABLES[key];
    if (!cfg) return;

    const unitField = form.elements.unit;
    const selectedUnit = unitField?.value || '';
    const numericFields = cfg.fields.filter(field => isNumeric(field));

    await Promise.all(numericFields.map(async field => {
      const input = form.elements[field];
      if (!input) return;

      try {
        let value = null;

        if (key === 'n2_generator' && selectedUnit) {
          const targetUnit = selectedN2UnitKey(selectedUnit);

          const {data,error} = await client
            .from(cfg.table)
            .select(`${field},unit,waktu_submit`)
            .not(field,'is',null)
            .order('waktu_submit', {ascending:false,nullsFirst:false})
            .limit(1000);

          if (error) throw error;

          const match = (data || []).find(row => n2UnitKey(row.unit) === targetUnit);
          value = match?.[field];
        } else {
          let query = client
            .from(cfg.table)
            .select(`${field},waktu_submit`)
            .not(field,'is',null)
            .order('waktu_submit', {ascending:false,nullsFirst:false})
            .limit(1);

          if (selectedUnit && cfg.fields.includes('unit')) {
            query = query.eq('unit', selectedUnit);
          }

          const {data,error} = await query;
          if (error) throw error;

          value = data?.[0]?.[field];
        }

        if (value === null || value === undefined || value === '') {
          input.placeholder = 'Belum ada data historis';
          return;
        }

        const number = Number(value);

        input.placeholder = Number.isFinite(number)
          ? String(number).replace('.', ',')
          : 'Belum ada data historis';

      } catch (error) {
        input.placeholder = 'Gagal memuat contoh';
        console.warn(`Gagal mengambil contoh historis ${cfg.table}.${field}:`, error);
      }
    }));
  }

  async function buildForm(key) {
    fieldsBox.innerHTML = '';
    save.disabled = true;

    if (!key) {
      status.textContent = 'Pilih kategori untuk menampilkan field database.';
      return;
    }

    const cfg = TABLES[key];
    if (!cfg) return;

    status.textContent = 'Menghubungkan ke database dan memuat referensi dropdown…';

    try {
      const client = getClient();

      const {data:picData,error:picError} = await client
        .from('master_pic')
        .select('nama')
        .eq('aktif',true)
        .order('nama');

      if (picError) throw picError;

      const picOptions = (picData || [])
        .map(x => x.nama)
        .filter(Boolean);

      const fields = [];

      for (const field of cfg.fields) {
        let options = null;

        if (field === 'shift') {
          options = ['1','2','3'];
        } else if (field === 'pic') {
          options = picOptions;
        } else if (Object.prototype.hasOwnProperty.call(FIXED_DROPDOWN_OPTIONS, field)) {
          options = FIXED_DROPDOWN_OPTIONS[field];
        } else if (key === 'kompresor' && field === 'unit') {
          options = [
            'Air Compressor 04 GD.4',
            'Air Compressor 01 GD.6',
            'Air Compressor 02 GD.7',
            'Air Compressor 03 GD.7'
          ];
        } else if (key === 'kompresor' && field === 'mode') {
          options = ['IDLE','LOAD','OFF'];
        } else if (key === 'n2_generator' && field === 'unit') {
          options = [
            'N2 GD 4 Line 1',
            'N2 GD 4 Line 2',
            'N2 GD 6 Line 1',
            'N2 GD 6 Line 2'
          ];
        } else if (key === 'n2_generator' && field === 'status') {
          options = ['Running','Idle','Off'];
        } else if (key === 'boiler' && field === 'unit') {
          options = [
            {value:'Boiler 1',label:'Boiler 1 (2 T)'},
            {value:'Boiler 2',label:'Boiler 2 (2.5 T)'}
          ];
        } else if (key === 'boiler' && field === 'status') {
          options = ['Running','Idle','OFF'];
        } else if (field === 'tanggal' || field === 'jam') {
          options = null;
        } else if (!isNumeric(field)) {
          options = await getOptions(client,cfg.table,field);
        }

        fields.push({field,options});
      }

      fieldsBox.innerHTML = fields.map(({field,options}) => {
        const label = human(field);
        const u = unit(field);
        let control = '';

        if (field === 'tanggal') {
          control = `<input name="${field}" type="date" required readonly aria-readonly="true">`;
        } else if (field === 'jam') {
          control = `<input name="${field}" type="time" required readonly aria-readonly="true">`;
        } else if (field === 'shift') {
          control = `<input name="${field}" type="text" required readonly aria-readonly="true">`;
        } else if (options) {
          control = `
            <select name="${field}" required>
              <option value="">Pilih ${esc(label)}</option>
              ${options.map(v => {
                const value = typeof v === 'object' ? v.value : v;

                const optionLabel = typeof v === 'object'
                  ? v.label
                  : (key === 'kompresor' && field === 'unit'
                    ? ({
                        'Air Compressor 04 GD.4':'Comp 4',
                        'Air Compressor 01 GD.6':'Comp 6',
                        'Air Compressor 02 GD.7':'Comp 7.1',
                        'Air Compressor 03 GD.7':'Comp 7.2'
                      }[v] || v)
                    : v);

                return `<option value="${esc(value)}">${esc(optionLabel)}</option>`;
              }).join('')}
            </select>
            ${options.length ? '' : `<small style="color:#b45309">Belum ada opsi tersimpan pada kolom ${esc(field)} di tabel ${esc(cfg.table)}.</small>`}
          `;
        } else {
          control = `<input name="${field}" type="text" inputmode="decimal" autocomplete="off" placeholder="Memuat contoh historis…" required>`;
        }

        return `
          <label class="di-field">
            <span class="di-field-label">
              ${esc(label)}
              ${u ? ` <span class="di-unit">(${esc(u)})</span>` : ''}
            </span>
            ${control}
          </label>
        `;
      }).join('');

      updateAutoTime();

      const unitSelect = form.elements.unit;

      if (unitSelect) {
        unitSelect.addEventListener('change', () => {
          updateHistoricalExamples(key,client);
        });
      }

      // =====================================================
      // BACKWASH MMF - KONTROL AIR BACKWASH SEBELUM/SESUDAH
      // =====================================================
      function syncBackwashFields() {
        if (key !== 'wtp') return;

        const backwashSelect = form.elements.backwash_mmf;
        const beforeSelect = form.elements.air_backwash_before;
        const afterSelect = form.elements.air_backwash_after;

        if (!backwashSelect || !beforeSelect || !afterSelect) return;

        const backwashDone = backwashSelect.value === 'Sudah';

        [beforeSelect, afterSelect].forEach(select => {
          select.disabled = !backwashDone;
          select.required = backwashDone;

          if (!backwashDone) {
            select.value = '';
          }

          const field = select.closest('.di-field');

          if (field) {
            field.classList.toggle('is-disabled', !backwashDone);
          }
        });
      }

      const backwashSelect = form.elements.backwash_mmf;

      if (backwashSelect) {
        backwashSelect.addEventListener('change', syncBackwashFields);
        syncBackwashFields();
      }

      await updateHistoricalExamples(key,client);

      if (clockTimer) clearInterval(clockTimer);
      clockTimer = setInterval(updateAutoTime,30000);

      const noOptions = fields.filter(x =>
        x.options && !x.options.length && !['shift'].includes(x.field)
      );

      save.disabled = noOptions.length > 0;

      status.textContent = noOptions.length
        ? `Belum bisa menyimpan: opsi dropdown belum tersedia untuk ${noOptions.map(x => x.field).join(', ')}.`
        : `${cfg.title}: ${fields.length} field wajib diisi. Dropdown menggunakan data aktual tabel.`;

    } catch (err) {
      status.textContent = `Gagal memuat referensi database: ${err?.message || err}`;
      fieldsBox.innerHTML = '';
    }
  }

  form.addEventListener('submit', async ev => {
    ev.preventDefault();

    const key = category.value;
    const cfg = TABLES[key];

    if (!cfg) {
      status.textContent = 'Pilih kategori terlebih dahulu.';
      return;
    }

    save.disabled = true;
    status.textContent = 'Menghubungkan ke database, memvalidasi, dan menyimpan data…';

    try {
      const client = getClient();
      const payload = {};

      // Nama modul N2 pada master_batas menggunakan kode "n2".
      const MODULE_KEYS = { n2_generator: 'n2' };
      const masterModule = MODULE_KEYS[key] || key;

      const numericFields = cfg.fields.filter(isNumeric);
      const limitsByField = {};

      // Ambil batas seluruh parameter Numeric dari Master Batas.
      if (numericFields.length) {
        const {data:limits,error:limitsError} = await client
          .from('master_batas')
          .select('field,min_valid,max_valid')
          .eq('modul',masterModule)
          .in('field',numericFields);

        if (limitsError) {
          throw new Error(
            `Gagal membaca Master Batas (${masterModule}): ${limitsError.message}`
          );
        }

        for (const limit of (limits || [])) {
          limitsByField[limit.field] = limit;
        }
      }

      // Validasi seluruh field sebelum menyimpan.
      for (const field of cfg.fields) {
        const el = form.elements[field];

        // Jika Backwash MMF = Belum, lewati kedua field Air Backwash.
        if (
          key === 'wtp' &&
          ['air_backwash_before','air_backwash_after'].includes(field) &&
          form.elements.backwash_mmf?.value === 'Belum'
        ) {
          continue;
        }

        if (!el || !String(el.value).trim()) {
          throw new Error(`Field ${human(field)} wajib diisi.`);
        }

        if (isNumeric(field)) {
          const raw = String(el.value).trim();

          if (!/^-?\d+(,\d+)?$/.test(raw)) {
            throw new Error(
              `${human(field)} harus angka. Gunakan koma untuk desimal (contoh 12,5) dan tanpa pemisah ribuan (contoh 1500).`
            );
          }

          payload[field] = Number(raw.replace(',', '.'));

          if (!Number.isFinite(payload[field])) {
            throw new Error(`${human(field)} harus berupa angka valid.`);
          }

          // Batas minimum dan maksimum hanya dari Master Batas.
          const n = payload[field];
          const limit = limitsByField[field];

          if (limit) {
            if (
              limit.min_valid !== null &&
              limit.min_valid !== undefined &&
              n < Number(limit.min_valid)
            ) {
              throw new Error(
                `${human(field)} minimal ${limit.min_valid}${unit(field) ? ` ${unit(field)}` : ''} sesuai Master Batas.`
              );
            }

            if (
              limit.max_valid !== null &&
              limit.max_valid !== undefined &&
              n > Number(limit.max_valid)
            ) {
              throw new Error(
                `${human(field)} maksimal ${limit.max_valid}${unit(field) ? ` ${unit(field)}` : ''} sesuai Master Batas.`
              );
            }
          }

        } else {
          payload[field] = el.value;
        }
      }

      // Perhitungan otomatis pemakaian meter.
      const derived = DERIVED[key];

      if (derived) {
        const selectCols = derived.meter.join(',');

        const {data:prevRows,error} = await client
          .from(cfg.table)
          .select(selectCols)
          .order('waktu_submit',{ascending:false})
          .limit(1);

        if (error) throw error;

        const previous = prevRows?.[0] || null;
        let total = 0;

        derived.meter.forEach((meter,i) => {
          const current = Number(payload[meter]);
          const old = previous
            ? Number(previous[meter] ?? current)
            : current;

          if (previous && current < old) {
            throw new Error(
              `Pembacaan ${human(meter)} (${current}) lebih kecil dari data sebelumnya (${old}). Simpan dibatalkan; periksa kemungkinan reset/rollover meter.`
            );
          }

          const usage = previous ? current - old : 0;

          payload[derived.usage[i]] = usage;
          total += usage;
        });

        if (derived.total) {
          payload[derived.total] = total;
        }

        if (!previous) {
          status.textContent = 'Data pertama dianggap baseline; pemakaian otomatis dicatat 0.';
        }
      }

      // Simpan data ke Supabase.
      const {error} = await client
        .from(cfg.table)
        .insert(payload);

      if (error) throw error;

      status.textContent = 'Data berhasil disimpan.';
      form.reset();
      updateAutoTime();

      // Popup hanya muncul setelah Supabase mengonfirmasi INSERT berhasil.
      showSuccessPopup(cfg.title);

      // Setelah reset, pastikan kondisi awal field Backwash diperbarui.
      const resetBackwash = form.elements.backwash_mmf;
      if (resetBackwash) {
        resetBackwash.dispatchEvent(new Event('change'));
      }

    } catch (err) {
      status.textContent = `Gagal menyimpan: ${err?.message || err}`;

    } finally {
      save.disabled = false;
    }
  });
}
