import { getClient } from '../services/supabase-client.js';

const EQUIPMENT = [
  ['kompresor', 'Kompresor', 'Air compressor'],
  ['n2', 'N2 Generator', 'Nitrogen system'],
  ['boiler', 'Boiler', 'Steam system'],
  ['wtp', 'WTP', 'Water treatment'],
  ['lvmdp', 'LVMDP', 'Electrical distribution'],
  ['energi', 'Energi', 'Energy monitoring'],
  ['gas', 'Gas', 'Gas monitoring'],
  ['air', 'Air', 'Water monitoring'],
  ['kebersihan', 'Kebersihan', 'Area cleanliness']
];

let selectedModule = 'kompresor';
let allRows = [];
let searchText = '';

const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[c]));
const val = value => value == null ? '' : String(value);
const parseRange = value => {
  if (!value) return {};
  if (typeof value === 'string') {
    try { return JSON.parse(value); } catch { return {}; }
  }
  return value;
};
const numberOrNull = value => value === '' ? null : Number(value);

function rangeInputs(range = {}) {
  return `
    <div class="mb-range-grid">
      ${fieldInput('crit_low', 'Critical min', range.crit_low)}
      ${fieldInput('warn_low', 'Warning min', range.warn_low)}
      ${fieldInput('warn_high', 'Warning max', range.warn_high)}
      ${fieldInput('crit_high', 'Critical max', range.crit_high)}
    </div>`;
}
function fieldInput(name, label, value) {
  return `<label class="mb-field"><span>${label}</span><input data-key="${name}" type="number" step="any" value="${esc(val(value))}" placeholder="—"></label>`;
}

function thresholdEditor(row) {
  const direction = String(row.arah_alarm || 'NONE').toUpperCase();
  const range = parseRange(row.range_threshold);
  let controls = '';
  if (direction === 'HIGH' || direction === 'LOW') {
    controls = `<div class="mb-threshold-grid">${fieldInput('warn_threshold', 'Warning', row.warn_threshold)}${fieldInput('crit_threshold', 'Critical', row.crit_threshold)}</div>`;
  } else if (direction === 'RANGE') {
    controls = rangeInputs(range);
  } else {
    controls = '<p class="mb-muted mb-no-threshold">Pilih arah alarm untuk mengatur ambang Warning dan Critical.</p>';
  }
  return `<div class="mb-threshold-editor">
    <label class="mb-field"><span>Mode evaluasi</span><select data-key="arah_alarm">
      <option value="NONE" ${direction === 'NONE' ? 'selected' : ''}>Tidak menggunakan alarm</option>
      <option value="HIGH" ${direction === 'HIGH' ? 'selected' : ''}>HIGH · alarm jika nilai terlalu tinggi</option>
      <option value="LOW" ${direction === 'LOW' ? 'selected' : ''}>LOW · alarm jika nilai terlalu rendah</option>
      <option value="RANGE" ${direction === 'RANGE' ? 'selected' : ''}>RANGE · alarm di luar rentang</option>
    </select></label>
    <div class="mb-threshold-fields">${controls}</div>
  </div>`;
}

function renderRows() {
  const host = document.getElementById('mbRows');
  if (!host) return;
  const rows = allRows.filter(row => row.modul === selectedModule &&
    `${row.label || ''} ${row.field || ''}`.toLowerCase().includes(searchText));
  const count = allRows.filter(row => row.modul === selectedModule).length;
  document.getElementById('mbCount').textContent = `${rows.length} dari ${count} parameter`;
  if (!rows.length) {
    host.innerHTML = '<div class="mb-empty"><span>⌕</span><b>Parameter tidak ditemukan</b><small>Coba kata kunci lain atau pilih equipment berbeda.</small></div>';
    return;
  }
  const rowsHtml = rows.map(row => {
    const mode = String(row.arah_alarm || 'NONE').toUpperCase();
    const range = parseRange(row.range_threshold);
    let thresholdCells = '';
    if (mode === 'HIGH' || mode === 'LOW') {
      thresholdCells = `<td>${fieldInput('warn_threshold', 'Warning', row.warn_threshold)}</td><td>${fieldInput('crit_threshold', 'Critical', row.crit_threshold)}</td>`;
    } else if (mode === 'RANGE') {
      thresholdCells = `<td colspan="2"><div class="mb-inline-range">${fieldInput('crit_low', 'Critical min', range.crit_low)}${fieldInput('warn_low', 'Warning min', range.warn_low)}${fieldInput('warn_high', 'Warning max', range.warn_high)}${fieldInput('crit_high', 'Critical max', range.crit_high)}</div></td>`;
    } else {
      thresholdCells = '<td colspan="2"><span class="mb-table-muted">Ambang alarm tidak digunakan</span></td>';
    }
    return `<tr class="mb-parameter" data-field="${esc(row.field)}">
      <td class="mb-name-cell"><b>${esc(row.label || row.field)}</b><small>${esc(row.field)}</small></td>
      <td class="mb-unit-cell">${esc(row.unit || '—')}</td>
      <td>${fieldInput('min_valid', 'Minimum', row.min_valid)}</td>
      <td>${fieldInput('max_valid', 'Maksimum', row.max_valid)}</td>
      <td><select class="mb-mode-select" data-key="arah_alarm">
        <option value="NONE" ${mode === 'NONE' ? 'selected' : ''}>NONE</option>
        <option value="HIGH" ${mode === 'HIGH' ? 'selected' : ''}>HIGH</option>
        <option value="LOW" ${mode === 'LOW' ? 'selected' : ''}>LOW</option>
        <option value="RANGE" ${mode === 'RANGE' ? 'selected' : ''}>RANGE</option>
      </select></td>
      <td class="mb-threshold-cells" colspan="2">${mode === 'HIGH' || mode === 'LOW' ? `<div class="mb-inline-threshold">${fieldInput('warn_threshold', 'Warning', row.warn_threshold)}${fieldInput('crit_threshold', 'Critical', row.crit_threshold)}</div>` : mode === 'RANGE' ? `<div class="mb-inline-range">${fieldInput('crit_low', 'Critical min', range.crit_low)}${fieldInput('warn_low', 'Warning min', range.warn_low)}${fieldInput('warn_high', 'Warning max', range.warn_high)}${fieldInput('crit_high', 'Critical max', range.crit_high)}</div>` : '<span class="mb-table-muted">Ambang alarm tidak digunakan</span>'}</td>
      <td><button class="mb-save-btn" data-save="${esc(row.field)}">✓ Simpan</button></td>
    </tr>`;
  }).join('');
  host.innerHTML = `<div class="mb-table-wrap"><table class="mb-parameter-table"><thead><tr>
    <th>Parameter</th><th>Unit</th><th>Min validasi</th><th>Max validasi</th><th>Mode alarm</th><th colspan="2">Warning / Critical</th><th>Aksi</th>
  </tr></thead><tbody>${rowsHtml}</tbody></table></div>`;

  host.querySelectorAll('[data-key="arah_alarm"]').forEach(select => {
    select.addEventListener('change', () => {
      const tr = select.closest('.mb-parameter');
      const row = allRows.find(item => item.modul === selectedModule && item.field === tr.dataset.field);
      const mode = select.value;
      const cell = tr.querySelector('.mb-threshold-cells');
      if (mode === 'HIGH' || mode === 'LOW') {
        cell.colSpan = 2;
        cell.innerHTML = `<div class="mb-inline-threshold">${fieldInput('warn_threshold', 'Warning', row.warn_threshold)}${fieldInput('crit_threshold', 'Critical', row.crit_threshold)}</div>`;
      } else if (mode === 'RANGE') {
        cell.colSpan = 2;
        cell.innerHTML = `<div class="mb-inline-range">${fieldInput('crit_low', 'Critical min', parseRange(row.range_threshold).crit_low)}${fieldInput('warn_low', 'Warning min', parseRange(row.range_threshold).warn_low)}${fieldInput('warn_high', 'Warning max', parseRange(row.range_threshold).warn_high)}${fieldInput('crit_high', 'Critical max', parseRange(row.range_threshold).crit_high)}</div>`;
      } else {
        cell.colSpan = 2;
        cell.innerHTML = '<span class="mb-table-muted">Ambang alarm tidak digunakan</span>';
      }
    });
  });
  host.querySelectorAll('[data-save]').forEach(button => button.addEventListener('click', () => saveRow(button)));
}

function readDraft(card, row) {
  const get = key => card.querySelector(`[data-key="${key}"]`)?.value ?? '';
  const direction = get('arah_alarm') || 'NONE';
  const min = numberOrNull(get('min_valid'));
  const max = numberOrNull(get('max_valid'));
  if (min != null && !Number.isFinite(min)) throw new Error('Minimum validasi harus berupa angka.');
  if (max != null && !Number.isFinite(max)) throw new Error('Maksimum validasi harus berupa angka.');
  if (min != null && max != null && min > max) throw new Error('Minimum validasi tidak boleh lebih besar dari maksimum.');

  const payload = {
    min_valid: min,
    max_valid: max,
    arah_alarm: direction,
    warn_threshold: null,
    crit_threshold: null,
    range_threshold: null
  };
  if (direction === 'HIGH' || direction === 'LOW') {
    const warning = numberOrNull(get('warn_threshold'));
    const critical = numberOrNull(get('crit_threshold'));
    if (warning == null) throw new Error('Ambang Warning wajib diisi untuk mode HIGH/LOW.');
    if (!Number.isFinite(warning) || (critical != null && !Number.isFinite(critical))) throw new Error('Ambang alarm harus berupa angka.');
    if (critical != null && direction === 'HIGH' && critical < warning) throw new Error('Mode HIGH: Critical harus sama dengan atau lebih besar dari Warning.');
    if (critical != null && direction === 'LOW' && critical > warning) throw new Error('Mode LOW: Critical harus sama dengan atau lebih kecil dari Warning.');
    payload.warn_threshold = warning;
    payload.crit_threshold = critical;
  } else if (direction === 'RANGE') {
    const range = {
      crit_low: numberOrNull(get('crit_low')),
      warn_low: numberOrNull(get('warn_low')),
      warn_high: numberOrNull(get('warn_high')),
      crit_high: numberOrNull(get('crit_high'))
    };
    if (Object.values(range).some(v => v == null || !Number.isFinite(v))) throw new Error('Semua empat batas RANGE wajib diisi.');
    if (!(range.crit_low <= range.warn_low && range.warn_low < range.warn_high && range.warn_high <= range.crit_high)) {
      throw new Error('Urutan RANGE harus Critical min ≤ Warning min < Warning max ≤ Critical max.');
    }
    payload.range_threshold = range;
  }
  return payload;
}

async function saveRow(button) {
  const card = button.closest('.mb-parameter');
  const row = allRows.find(item => item.modul === selectedModule && item.field === card.dataset.field);
  if (!row) return;
  let payload;
  try { payload = readDraft(card, row); }
  catch (error) { alert(`Data belum dapat disimpan\n\n${error.message}`); return; }
  button.disabled = true;
  button.innerHTML = '<span>◌</span> Menyimpan…';
  try {
    const { error } = await getClient().from('master_batas')
      .update(payload)
      .eq('modul', row.modul)
      .eq('field', row.field);
    if (error) throw error;
    Object.assign(row, payload);
    button.innerHTML = '<span>✓</span> Tersimpan';
    button.classList.add('saved');
    const status = document.getElementById('mbStatus');
    status.textContent = `${row.label || row.field} berhasil diperbarui di Supabase.`;
    status.className = 'mb-feedback success';
    renderSummary();
    setTimeout(() => {
      if (button.isConnected) {
        button.disabled = false;
        button.innerHTML = '<span>✓</span> Simpan perubahan';
        button.classList.remove('saved');
      }
    }, 1800);
  } catch (error) {
    button.disabled = false;
    button.innerHTML = '<span>✓</span> Simpan perubahan';
    const status = document.getElementById('mbStatus');
    status.textContent = `Gagal menyimpan: ${error.message || 'Periksa izin UPDATE/RLS tabel master_batas.'}`;
    status.className = 'mb-feedback error';
  }
}

function renderSummary() {
  const rows = allRows.filter(row => row.modul === selectedModule);
  const configured = rows.filter(row => ['HIGH', 'LOW', 'RANGE'].includes(String(row.arah_alarm || '').toUpperCase())).length;
  document.getElementById('mbTotal').textContent = rows.length;
  document.getElementById('mbConfigured').textContent = configured;
  document.getElementById('mbUnconfigured').textContent = rows.length - configured;
}

function renderPage() {
  const page = document.getElementById('pageView');
  page.innerHTML = `
    <section class="mb-intro"><div><div class="mb-eyebrow"><span></span> CONFIGURATION CENTER</div><h2>Parameter Control Center</h2><p>Kelola batas validasi dan ambang alarm berdasarkan kondisi aktual equipment.</p></div><div class="mb-live"><i></i> LIVE · MASTER SUPABASE</div></section>
    <section class="mb-toolbar"><div class="mb-category-wrap"><label for="mbCategory">FILTER EQUIPMENT</label><select id="mbCategory" class="mb-equipment-select">${EQUIPMENT.map(([key, label]) => `<option value="${key}" ${key === selectedModule ? 'selected' : ''}>${label}</option>`).join('')}</select></div><div class="mb-search-wrap"><label for="mbSearch">CARI PARAMETER</label><div class="mb-search"><span>⌕</span><input id="mbSearch" type="search" placeholder="Cari nama atau kode parameter…" value="${esc(searchText)}"></div></div><button id="mbReload" class="mb-reload">↻ Muat ulang</button></section>
    <section class="mb-stat-grid"><article><span>Total parameter</span><strong id="mbTotal">—</strong><small>Terdaftar pada equipment</small></article><article><span>Alarm terkonfigurasi</span><strong id="mbConfigured">—</strong><small>Memiliki mode Warning/Critical</small></article><article><span>Belum dikonfigurasi</span><strong id="mbUnconfigured">—</strong><small>Perlu evaluasi kebutuhan alarm</small></article></section>
    <div class="mb-section-head"><div><h3>Batas parameter saat ini</h3><p id="mbCount">Memuat konfigurasi…</p></div><span class="mb-edit-hint">✎ Nilai dapat diedit langsung</span></div>
    <div id="mbStatus" class="mb-feedback" role="status">Perubahan disimpan ke tabel <b>master_batas</b> setelah tombol Simpan ditekan.</div>
    <div id="mbRows" class="mb-list"><div class="mb-loading"><span></span> Mengambil konfigurasi master_batas…</div></div>
    <div class="mb-footnote">Catatan: sesuaikan nilai dengan manual equipment, spesifikasi teknis, hasil pengukuran, dan kondisi operasi aktual. Batas yang ditampilkan merupakan konfigurasi monitoring, bukan pengganti interlock atau proteksi keselamatan.</div>`;

  document.getElementById('mbCategory').addEventListener('change', event => {
    selectedModule = event.target.value;
    renderRows(); renderSummary();
    document.getElementById('mbStatus').textContent = 'Pilih parameter dan simpan setelah penyesuaian selesai.';
    document.getElementById('mbStatus').className = 'mb-feedback';
  });
  document.getElementById('mbSearch').addEventListener('input', event => {
    searchText = event.target.value.toLowerCase().trim();
    renderRows();
  });
  document.getElementById('mbReload').addEventListener('click', loadData);
}

async function loadData() {
  const host = document.getElementById('mbRows');
  if (!host) return;
  host.innerHTML = '<div class="mb-loading"><span></span> Mengambil konfigurasi master_batas…</div>';
  try {
    const { data, error } = await getClient().from('master_batas').select('*').order('modul').order('label');
    if (error) throw error;
    allRows = data || [];
    const available = EQUIPMENT.filter(([key]) => allRows.some(row => row.modul === key));
    const category = document.getElementById('mbCategory');
    if (category) {
      category.innerHTML = available.map(([key, label]) => `<option value="${key}">${label}</option>`).join('');
      if (!available.some(([key]) => key === selectedModule)) selectedModule = available[0]?.[0] || '';
      category.value = selectedModule;
    }
    renderRows(); renderSummary();
    const status = document.getElementById('mbStatus');
    status.textContent = `Berhasil memuat ${allRows.length} parameter dari Supabase.`;
    status.className = 'mb-feedback success';
  } catch (error) {
    host.innerHTML = `<div class="mb-error"><b>Gagal mengambil master_batas</b><p>${esc(error.message || 'Periksa koneksi Supabase dan izin SELECT.')}</p></div>`;
    document.getElementById('mbStatus').textContent = 'Data belum dapat dimuat. Periksa koneksi dan policy RLS.';
    document.getElementById('mbStatus').className = 'mb-feedback error';
  }
}

export async function refreshMasterBatas() {
  renderPage();
  await loadData();
}
