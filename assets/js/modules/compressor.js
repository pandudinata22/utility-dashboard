import { getClient, fetchMasterLimits } from '../services/supabase-client.js';

const UNITS = ['GD4', 'GD6', 'GD7.1', 'GD7.2'];
const FIELDS = [
  ['tekanan_sistem_bar', 'System Pressure', 'bar'],
  ['flow_nm3_jam', 'Flow Rate', 'Nm³/jam'],
  ['running_hour', 'Running Hour', 'jam'],
  ['suhu_motor_c', 'Motor Temperature', '°C'],
  ['suhu_oli_c', 'Oil Temperature', '°C']
];
let selectedUnit = UNITS[0];
let historyChart;
let cachedRows = [];
let cachedLimits = [];
const fmt = v => Number(v).toLocaleString('id-ID', { maximumFractionDigits: 2 });
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

function parseRange(value) {
  if (!value) return null;
  if (typeof value === 'string') { try { value = JSON.parse(value); } catch { return null; } }
  return value && typeof value === 'object' ? value : null;
}

function evaluate(value, rule) {
  if (value == null || value === '' || !rule) return 'unknown';
  const n = Number(value);
  if (!Number.isFinite(n)) return 'unknown';
  const dir = String(rule.arah_alarm || '').toUpperCase();
  if (dir === 'HIGH') {
    if (rule.warn_threshold == null) return 'unknown';
    const w = Number(rule.warn_threshold), c = Number(rule.crit_threshold);
    if (!Number.isFinite(w) || (rule.crit_threshold != null && (!Number.isFinite(c) || c < w))) return 'unknown';
    return rule.crit_threshold != null && n > c ? 'critical' : n > w ? 'warning' : 'normal';
  }
  if (dir === 'LOW') {
    if (rule.warn_threshold == null) return 'unknown';
    const w = Number(rule.warn_threshold), c = Number(rule.crit_threshold);
    if (!Number.isFinite(w) || (rule.crit_threshold != null && (!Number.isFinite(c) || c > w))) return 'unknown';
    return rule.crit_threshold != null && n < c ? 'critical' : n < w ? 'warning' : 'normal';
  }
  if (dir === 'RANGE') {
    const r = parseRange(rule.range_threshold);
    if (!r) return 'unknown';
    const [cl, wl, wh, ch] = [r.crit_low, r.warn_low, r.warn_high, r.crit_high].map(Number);
    if (![cl, wl, wh, ch].every(Number.isFinite) || !(cl <= wl && wl < wh && wh <= ch)) return 'unknown';
    return n < cl || n > ch ? 'critical' : n < wl || n > wh ? 'warning' : 'normal';
  }
  return 'unknown';
}

function latestNonNull(rows, field) {
  return rows.find(r => r[field] !== null && r[field] !== undefined && r[field] !== '') || null;
}

function statusLabel(s) { return ({normal:'Normal',warning:'Warning',critical:'Critical',unknown:'No Data'})[s] || 'No Data'; }

function renderShell() {
  const root = document.getElementById('pageView');
  root.innerHTML = `
    <div class="section-head"><div><h2>COMPRESSOR FLEET MONITORING</h2><p>Monitoring empat unit compressor berdasarkan pembacaan terakhir yang valid.</p></div><span class="tag">4 UNITS</span></div>
    <section class="compressor-unit-grid" id="compressorUnitCards"></section>
    <section class="card panel compressor-detail">
      <div class="panel-head"><div><h3 id="compressorSelectedTitle">Detail Unit</h3><p>Nilai parameter terakhir yang tidak NULL, termasuk ketika record terbaru sedang IDLE.</p></div><span id="compressorHealth" class="status unknown">No Data</span></div>
      <div class="compressor-metric-grid" id="compressorMetrics"></div>
      <div class="compressor-inspection" id="compressorInspection"></div>
    </section>
    <section class="card panel compressor-trend">
      <div class="panel-head"><div><h3>Parameter Trend</h3><p>Riwayat pembacaan unit terpilih.</p></div><select id="compressorTrendField" class="compressor-select"><option value="tekanan_sistem_bar">System Pressure</option><option value="flow_nm3_jam">Flow Rate</option><option value="suhu_motor_c">Motor Temperature</option><option value="suhu_oli_c">Oil Temperature</option><option value="running_hour">Running Hour</option></select></div>
      <div class="chart-wrap"><canvas id="compressorHistoryChart"></canvas><div id="compressorChartEmpty" class="chart-empty">Belum ada data historis.</div></div>
    </section>
    <section class="card panel compressor-history"><div class="panel-head"><div><h3>Monitoring History</h3><p>100 record terbaru per unit, sesuai periode yang dipilih.</p></div></div>
      <div class="table-wrap"><table><thead><tr><th>TANGGAL</th><th>JAM</th><th>SHIFT</th><th>MODE</th><th>PRESSURE</th><th>FLOW</th><th>MOTOR</th><th>OIL</th><th>PIC</th></tr></thead><tbody id="compressorHistoryRows"><tr><td colspan="9" class="empty">Memuat data…</td></tr></tbody></table></div>
    </section>`;
  root.querySelector('#compressorTrendField').addEventListener('change', renderTrend);
}

function unitRows(unit) { return cachedRows.filter(r => String(r.unit || '').trim() === unit); }
function unitSummary(unit) {
  const rows = unitRows(unit);
  const values = {};
  for (const [field] of FIELDS) values[field] = latestNonNull(rows, field);
  const rules = cachedLimits.filter(r => r.modul === 'kompresor');
  const states = [];
  for (const [field] of FIELDS) {
    const rec = values[field];
    if (!rec) continue;
    const rule = rules.find(r => r.field === field);
    if (rule) states.push(evaluate(rec[field], rule));
  }
  const health = states.includes('critical') ? 'critical' : states.includes('warning') ? 'warning' : states.length && states.every(s => s === 'normal') ? 'normal' : 'unknown';
  return { rows, values, health };
}

function renderUnits() {
  const host = document.getElementById('compressorUnitCards');
  host.innerHTML = UNITS.map(unit => {
    const s = unitSummary(unit);
    const pressure = s.values.tekanan_sistem_bar;
    const flow = s.values.flow_nm3_jam;
    return `<button class="compressor-unit-card ${unit === selectedUnit ? 'selected' : ''}" data-unit="${esc(unit)}">
      <div class="compressor-unit-head"><strong>${esc(unit)}</strong><span class="status ${s.health}">${statusLabel(s.health)}</span></div>
      <div class="compressor-unit-values"><div><small>System Pressure</small><b>${pressure ? fmt(pressure.tekanan_sistem_bar) : '—'} <i>bar</i></b></div><div><small>Flow Rate</small><b>${flow ? fmt(flow.flow_nm3_jam) : '—'} <i>Nm³/jam</i></b></div></div>
      <small class="compressor-last-update">${s.rows[0] ? `Update ${esc(s.rows[0].tanggal || '—')} ${esc(String(s.rows[0].jam || '').slice(0,5))}` : 'Belum ada data unit'}</small>
    </button>`;
  }).join('');
  host.querySelectorAll('[data-unit]').forEach(btn => btn.addEventListener('click', () => {
    selectedUnit = btn.dataset.unit;
    renderUnits(); renderDetail(); renderHistory(); renderTrend();
  }));
}

function renderDetail() {
  const s = unitSummary(selectedUnit);
  document.getElementById('compressorSelectedTitle').textContent = `${selectedUnit} · Parameter Monitoring`;
  const health = document.getElementById('compressorHealth');
  health.className = `status ${s.health}`; health.textContent = statusLabel(s.health);
  const rules = cachedLimits.filter(r => r.modul === 'kompresor');
  document.getElementById('compressorMetrics').innerHTML = FIELDS.map(([field,label,unit]) => {
    const rec = s.values[field]; const value = rec ? rec[field] : null;
    const rule = rules.find(r => r.field === field);
    const state = rec && rule ? evaluate(value, rule) : 'unknown';
    return `<article class="compressor-metric"><small>${label}</small><strong>${value == null ? '—' : fmt(value)}</strong><span>${unit} · <em class="status ${state}">${statusLabel(state)}</em></span><small class="metric-time">${rec ? `Terakhir valid: ${esc(rec.tanggal)} ${esc(String(rec.jam || '').slice(0,5))}` : 'Belum ada pembacaan valid'}</small></article>`;
  }).join('');
  const latest = s.rows[0] || {};
  const checks = [ ['Oil Temperature Indicator', latest.indikator_suhu_oli], ['Abnormal Noise', latest.bunyi_abnormal], ['Oil Leakage', latest.bocor_oli], ['Alarm', latest.alarm], ['Humidity & Temperature Indicator', latest.indikator_humidity_temp] ];
  document.getElementById('compressorInspection').innerHTML = `<h4>Latest Inspection Record</h4><div class="compressor-inspection-grid">${checks.map(([k,v]) => `<div><small>${k}</small><b>${v == null || v === '' ? '—' : esc(v)}</b></div>`).join('')}<div><small>Current Mode</small><b>${latest.mode == null ? '—' : esc(latest.mode)}</b></div><div><small>Running Hour (latest non-NULL)</small><b>${s.values.running_hour ? `${fmt(s.values.running_hour.running_hour)} jam` : '—'}</b></div></div>`;
}

function renderHistory() {
  const rows = unitRows(selectedUnit).slice(0,100);
  const body = document.getElementById('compressorHistoryRows');
  if (!rows.length) { body.innerHTML = '<tr><td colspan="9" class="empty">Belum ada data untuk unit ini.</td></tr>'; return; }
  body.innerHTML = rows.map(r => `<tr><td>${esc(r.tanggal)}</td><td>${esc(String(r.jam || '').slice(0,5))}</td><td>${esc(r.shift ?? '—')}</td><td>${esc(r.mode ?? '—')}</td><td>${r.tekanan_sistem_bar == null ? '—' : fmt(r.tekanan_sistem_bar)}</td><td>${r.flow_nm3_jam == null ? '—' : fmt(r.flow_nm3_jam)}</td><td>${r.suhu_motor_c == null ? '—' : fmt(r.suhu_motor_c)}</td><td>${r.suhu_oli_c == null ? '—' : fmt(r.suhu_oli_c)}</td><td>${esc(r.pic ?? '—')}</td></tr>`).join('');
}

function renderTrend() {
  const field = document.getElementById('compressorTrendField')?.value || 'tekanan_sistem_bar';
  const rows = unitRows(selectedUnit).filter(r => r[field] != null).slice().reverse();
  const empty = document.getElementById('compressorChartEmpty');
  if (historyChart) { historyChart.destroy(); historyChart = null; }
  if (!rows.length || !window.Chart) { empty.style.display = 'grid'; empty.textContent = rows.length ? 'Chart.js tidak tersedia.' : 'Belum ada data historis untuk parameter ini.'; return; }
  empty.style.display = 'none';
  const unit = FIELDS.find(x => x[0] === field)?.[2] || '';
  historyChart = new Chart(document.getElementById('compressorHistoryChart'), {
    type:'line', data:{ labels:rows.map(r => `${r.tanggal} ${String(r.jam || '').slice(0,5)}`), datasets:[{label:field,data:rows.map(r => Number(r[field])),borderColor:'#2563eb',backgroundColor:'#2563eb18',fill:true,tension:.3,pointRadius:2}] },
    options:{responsive:true,maintainAspectRatio:false,interaction:{mode:'index',intersect:false},plugins:{legend:{display:false},tooltip:{callbacks:{label:c=>`${fmt(c.parsed.y)} ${unit}`}}},scales:{x:{ticks:{maxTicksLimit:8,maxRotation:0}},y:{beginAtZero:false}}}
  });
}

export async function refreshCompressor(getPeriod) {
  renderShell();
  const status = document.getElementById('databaseStatus');
  status.className = 'connection pending'; status.textContent = 'Memuat Compressor…';
  try {
    const db = getClient();
    const { from, to } = getPeriod ? getPeriod() : {};
    const unitQueries = UNITS.map(async unit => {
      let q = db.from('kompresor').select('*').eq('unit', unit)
        .order('waktu_submit', { ascending: false }).limit(100);
      if (from) q = q.gte('tanggal', from);
      if (to) q = q.lte('tanggal', to);
      const { data, error } = await q;
      if (error) throw new Error(`Baca data ${unit}: ${error.message}`);
      return data || [];
    });
    const [unitData, limits] = await Promise.all([
      Promise.all(unitQueries),
      fetchMasterLimits()
    ]);
    cachedRows = unitData.flat().sort((a, b) =>
      new Date(b.waktu_submit) - new Date(a.waktu_submit)
    );
    cachedLimits = limits;
    renderUnits(); renderDetail(); renderHistory(); renderTrend();
    status.className = 'connection connected'; status.textContent = 'Supabase terhubung';
  } catch (err) {
    console.error('Compressor refresh failed:', err);
    status.className = 'connection error'; status.textContent = `Gagal memuat Compressor: ${err.message}`;
    document.getElementById('pageView').insertAdjacentHTML('beforeend', `<div class="note">${esc(err.message)}</div>`);
  }
}
