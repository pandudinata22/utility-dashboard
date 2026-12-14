import { getClient, fetchMasterLimits } from '../services/supabase-client.js';

const TABLE = 'n2_generator';
const MODULE = 'n2';

const EQUIPMENT = [
  { id: 'GD4_L1', label: 'N2 GD4 Line 1', aliases: [/GD\s*4.*(?:L(?:INE)?\s*1|L1)/i, /GD\s*4.*1/i] },
  { id: 'GD4_L2', label: 'N2 GD4 Line 2', aliases: [/GD\s*4.*(?:L(?:INE)?\s*2|L2)/i, /GD\s*4.*2/i] },
  { id: 'GD6_L1', label: 'N2 GD6 Line 1', aliases: [/GD\s*6.*(?:L(?:INE)?\s*1|L1)/i, /GD\s*6.*1/i] },
  { id: 'GD6_L2', label: 'N2 GD6 Line 2', aliases: [/GD\s*6.*(?:L(?:INE)?\s*2|L2)/i, /GD\s*6.*2/i] }
];

const PARAMS = [
  ['running_hour', 'Running Hour', 'h'],
  ['suhu_unit_c', 'Suhu Unit', '°C'],
  ['freq_min_hz', 'Frequency Min', 'Hz'],
  ['freq_max_hz', 'Frequency Max', 'Hz'],
  ['power_min_kw', 'Power Min', 'kW'],
  ['power_max_kw', 'Power Max', 'kW'],
  ['suhu_h_c', 'Suhu H', '°C'],
  ['suhu_l_c', 'Suhu L', '°C'],
  ['purity_pct', 'Nitrogen Purity', '%'],
  ['flow_purify_lpm', 'Flow Purify', 'LPM'],
  ['p_compressor_mpa', 'Pressure Compressor', 'MPa'],
  ['p_dryer_mpa', 'Pressure Dryer', 'MPa'],
  ['p_absa_mpa', 'Pressure Absorber A', 'MPa'],
  ['p_absb_mpa', 'Pressure Absorber B', 'MPa'],
  ['p_nitrogen_mpa', 'Pressure Nitrogen', 'MPa'],
  ['p_filter_mpa', 'Pressure Filter', 'MPa'],
  ['suhu_area_c', 'Suhu Area', '°C'],
  ['tekanan_output_mpa', 'Output Pressure', 'MPa']
];

const TREND_PARAMS = PARAMS.filter(([field]) => field !== 'running_hour');
const SUMMARY_PARAMS = [
  ['running_hour', 'Running Hour', 'h'],
  ['flow_purify_lpm', 'Purify', 'LPM'],
  ['suhu_unit_c', 'Suhu Unit', '°C'],
  ['tekanan_output_mpa', 'Output Pressure', 'MPa']
];

const COLORS = ['#2563eb', '#16a34a', '#d97706', '#9333ea'];
let rows = [];
let limits = [];
let period = {};
let trendField = 'purity_pct';
let trendUnit = 'ALL';
let trendChart = null;

const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[ch]));

const fmt = value => {
  if (value === null || value === undefined || value === '') return '—';
  const n = Number(value);
  return Number.isFinite(n) ? n.toLocaleString('id-ID', { maximumFractionDigits: 2 }) : '—';
};

const timestamp = row => row.waktu_submit || `${row.tanggal || ''}T${row.jam || '00:00:00'}`;

function equipmentOf(row) {
  // Format aktual database:
  // N2 Generator 01 GD.4 -> GD4 Line 1
  // N2 Generator 02 GD.4 -> GD4 Line 2
  // N2 Generator 01 GD.6 -> GD6 Line 1
  // N2 Generator 02 GD.6 -> GD6 Line 2
  const value = String(row.unit || '').trim().toUpperCase();
  const siteMatch = value.match(/GD\s*\.?\s*([46])/i);
  const generatorMatch = value.match(/GENERATOR\s*0?([12])/i);
  if (siteMatch && generatorMatch) {
    return `GD${siteMatch[1]}_L${generatorMatch[1]}`;
  }

  // Fallback untuk format alternatif, misalnya "GD4 L1" atau "N2 GD6 Line 2".
  const compact = value.replace(/[_-]/g, ' ');
  const gd = compact.match(/GD\s*\.?\s*([46])/i)?.[1];
  const line = compact.match(/(?:LINE|L)\s*0?([12])/i)?.[1];
  if (gd && line) return `GD${gd}_L${line}`;
  return null;
}

function recordsFor(id) {
  return rows.filter(row => equipmentOf(row) === id);
}

function latestFor(id) {
  return recordsFor(id)
    .slice()
    .sort((a, b) => new Date(timestamp(b)) - new Date(timestamp(a)))[0] || null;
}

function latestValue(record, field) {
  return record && record[field] !== null && record[field] !== undefined && record[field] !== ''
    ? record[field] : null;
}

function getRule(field) {
  return limits.find(item => item.modul === MODULE && item.field === field) || null;
}

function parseRange(value) {
  if (typeof value === 'string') {
    try { value = JSON.parse(value); } catch { return null; }
  }
  return value && typeof value === 'object' ? value : null;
}

function evaluate(value, rule) {
  if (value === null || value === undefined || value === '' || !rule) return 'unconfigured';
  const n = Number(value);
  if (!Number.isFinite(n)) return 'unconfigured';
  const direction = String(rule.arah_alarm || '').toUpperCase();

  if (direction === 'HIGH' || direction === 'LOW') {
    const warning = Number(rule.warn_threshold);
    const critical = Number(rule.crit_threshold);
    if (
      rule.warn_threshold == null || !Number.isFinite(warning) ||
      (rule.crit_threshold != null && (!Number.isFinite(critical) ||
        (direction === 'HIGH' ? critical < warning : critical > warning)))
    ) return 'unconfigured';
    if (direction === 'HIGH') {
      return rule.crit_threshold != null && n > critical
        ? 'critical' : n > warning ? 'warning' : 'normal';
    }
    return rule.crit_threshold != null && n < critical
      ? 'critical' : n < warning ? 'warning' : 'normal';
  }

  if (direction === 'RANGE') {
    const range = parseRange(rule.range_threshold);
    if (!range) return 'unconfigured';
    const cl = Number(range.crit_low), wl = Number(range.warn_low);
    const wh = Number(range.warn_high), ch = Number(range.crit_high);
    if (![cl, wl, wh, ch].every(Number.isFinite)) return 'unconfigured';
    if (n < cl || n > ch) return 'critical';
    if (n < wl || n > wh) return 'warning';
    return 'normal';
  }
  return 'unconfigured';
}

function statusLabel(status) {
  return ({
    normal: 'Normal',
    warning: 'Warning',
    critical: 'Critical',
    unconfigured: 'Batas belum diatur'
  })[status] || 'Batas belum diatur';
}

function statusClass(status) {
  return status === 'unconfigured' ? 'n2-unconfigured' : `n2-${status}`;
}

function overallStatus(record) {
  if (!record) return 'unconfigured';
  const states = PARAMS
    .filter(([field]) => latestValue(record, field) !== null)
    .map(([field]) => evaluate(record[field], getRule(field)))
    .filter(state => state !== 'unconfigured');
  if (states.includes('critical')) return 'critical';
  if (states.includes('warning')) return 'warning';
  return states.length ? 'normal' : 'unconfigured';
}

function renderShell() {
  const root = document.getElementById('pageView');
  root.innerHTML = `
    <style>
      .n2-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px;margin:16px 0}
      .n2-card,.n2-panel{box-sizing:border-box;max-width:100%;background:var(--card,#fff);border:1px solid var(--border,#e2e8f0);border-radius:14px;padding:16px;min-width:0}
      .n2-card-head{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:14px}
      .n2-card-head h3{font-size:15px;margin:0}
      .n2-overall{font-size:11px;font-weight:700;padding:5px 9px;border-radius:20px}
      .n2-metrics{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
      .n2-metric{min-width:0;border-top:1px solid var(--border,#e2e8f0);padding-top:10px}
      .n2-metric small{display:block;color:var(--muted,#64748b);font-size:12px;margin-bottom:5px}
      .n2-metric strong{font-size:20px;white-space:nowrap}
      .n2-metric em{font-size:11px;font-style:normal;color:var(--muted,#64748b);margin-left:3px}
      .n2-status{display:inline-block;border-radius:20px;padding:4px 8px;font-size:11px;font-weight:700}
      .n2-normal{background:#dcfce7;color:#166534}.n2-warning{background:#fef3c7;color:#92400e}
      .n2-critical{background:#fee2e2;color:#991b1b}.n2-unconfigured{background:#e2e8f0;color:#475569}
      .n2-toolbar{display:flex;gap:12px;flex-wrap:wrap;margin:14px 0}
      .n2-filter{display:flex;flex-direction:column;gap:6px;min-width:190px}
      .n2-filter label{font-size:12px;color:var(--muted,#64748b);font-weight:600}
      .n2-filter select{padding:10px 12px;border:1px solid var(--border,#dbe1e8);border-radius:9px;background:var(--card,#fff);color:inherit;font:inherit}
      .n2-chart{height:350px;position:relative;width:100%}.n2-chart canvas{width:100%!important;height:100%!important}
      /* Threshold cards: tighter spacing so all three columns fit without horizontal scrolling */
      #n2ThresholdCards{gap:8px;margin-top:10px;width:100%;max-width:100%}
      #n2ThresholdCards>.n2-card{padding:8px;min-width:0;width:100%;max-width:100%;box-sizing:border-box}
      #n2ThresholdCards .n2-card-head{gap:6px;margin-bottom:6px;align-items:flex-start;flex-wrap:wrap}
      #n2ThresholdCards .n2-card-head h3{font-size:12px;white-space:normal;line-height:1.25}
      #n2ThresholdCards .n2-card-head .n2-muted{font-size:9px;text-align:left;white-space:normal}
      .n2-table-wrap{width:100%;max-width:100%;overflow:hidden}
      .n2-table{width:100%;max-width:100%;table-layout:fixed;border-collapse:collapse;font-size:10px;min-width:0}
      .n2-table th,.n2-table td{text-align:left;padding:6px 3px;border-bottom:1px solid var(--border,#e2e8f0);white-space:normal;overflow-wrap:anywhere;word-break:normal;box-sizing:border-box}
      .n2-table th{color:var(--muted,#64748b);font-weight:700;background:var(--surface,#f8fafc);font-size:9px}
      .n2-table th:nth-child(1),.n2-table td:nth-child(1){width:40%;padding-right:2px}
      .n2-table th:nth-child(2),.n2-table td:nth-child(2){width:30%;padding-left:2px;padding-right:2px}
      .n2-table th:nth-child(3),.n2-table td:nth-child(3){width:30%;padding-left:2px}
      .n2-table td:nth-child(2){font-weight:700;font-size:9px}
      #n2ThresholdCards .n2-status{font-size:9px;padding:3px 5px;white-space:normal;display:inline-block;line-height:1.15}
      #n2ThresholdCards .n2-card, #n2ThresholdCards *{min-width:0}
      @media(max-width:600px){
        #n2ThresholdCards{grid-template-columns:minmax(0,1fr)!important;gap:8px}
        #n2ThresholdCards .n2-table th:nth-child(1),#n2ThresholdCards .n2-table td:nth-child(1){width:42%}
        #n2ThresholdCards .n2-table th:nth-child(2),#n2ThresholdCards .n2-table td:nth-child(2){width:29%}
        #n2ThresholdCards .n2-table th:nth-child(3),#n2ThresholdCards .n2-table td:nth-child(3){width:29%}
      }
      .n2-section-title{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:8px}
      .n2-section-title h3{margin:0;font-size:16px}
      .n2-muted{color:var(--muted,#64748b);font-size:12px}
      @media(max-width:1100px){.n2-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
      @media(max-width:600px){.n2-grid{grid-template-columns:1fr}.n2-metrics{grid-template-columns:repeat(2,minmax(0,1fr))}.n2-chart{height:280px}}
    </style>
    <div class="section-head">
      <div><h2>N2 GENERATOR</h2><p>Monitoring performa nitrogen generator, purity, tekanan, temperatur, dan flow.</p></div>
      <span class="tag">LIVE MONITORING</span>
    </div>
    <section class="n2-grid" id="n2EquipmentCards"></section>
    <section class="n2-panel">
      <div class="n2-section-title"><h3>Parameter Trend</h3><span class="n2-muted">Perbandingan empat equipment</span></div>
      <div class="n2-toolbar">
        <div class="n2-filter"><label for="n2TrendField">Parameter</label><select id="n2TrendField">${TREND_PARAMS.map(([field,label]) => `<option value="${field}">${label}</option>`).join('')}</select></div>
        <div class="n2-filter"><label for="n2TrendUnit">Unit</label><select id="n2TrendUnit"><option value="ALL">Semua Equipment</option>${EQUIPMENT.map(item => `<option value="${item.id}">${item.label}</option>`).join('')}</select></div>
      </div>
      <div class="n2-chart"><canvas id="n2TrendChart"></canvas><div class="chart-empty" id="n2TrendEmpty">Belum ada data trend untuk filter ini.</div></div>
    </section>
    <section class="n2-panel" style="margin-top:14px">
      <div class="n2-section-title"><h3>Equipment Threshold & Condition</h3><span class="n2-muted">Berdasarkan data terakhir setiap equipment</span></div>
      <div class="n2-grid" id="n2ThresholdCards"></div>
    </section>
  `;

  document.getElementById('n2TrendField').value = trendField;
  document.getElementById('n2TrendUnit').value = trendUnit;
  document.getElementById('n2TrendField').addEventListener('change', event => {
    trendField = event.target.value;
    drawTrend();
  });
  document.getElementById('n2TrendUnit').addEventListener('change', event => {
    trendUnit = event.target.value;
    drawTrend();
  });
}

function drawEquipmentCards() {
  const target = document.getElementById('n2EquipmentCards');
  target.innerHTML = EQUIPMENT.map((equipment, index) => {
    const record = latestFor(equipment.id);
    const overall = overallStatus(record);
    const metrics = SUMMARY_PARAMS.map(([field, label, unit]) => {
      const value = latestValue(record, field);
      return `<div class="n2-metric"><small>${label}</small><strong>${fmt(value)}</strong><em>${unit}</em></div>`;
    }).join('');
    const time = record ? new Date(timestamp(record)).toLocaleString('id-ID') : 'Belum ada data';
    return `<article class="n2-card">
      <div class="n2-card-head"><h3>${equipment.label}</h3><span class="n2-status ${statusClass(overall)}">${statusLabel(overall)}</span></div>
      <div class="n2-metrics">${metrics}</div>
      <div class="n2-muted" style="margin-top:12px">Update: ${esc(time)}</div>
    </article>`;
  }).join('');
}

function drawTrend() {
  if (trendChart) { trendChart.destroy(); trendChart = null; }
  const empty = document.getElementById('n2TrendEmpty');
  const selected = trendUnit === 'ALL' ? EQUIPMENT : EQUIPMENT.filter(item => item.id === trendUnit);
  const allTimes = [...new Set(rows
    .filter(row => selected.some(item => item.id === equipmentOf(row)) &&
      row[trendField] !== null && row[trendField] !== undefined &&
      row[trendField] !== '' && Number.isFinite(Number(row[trendField])))
    .map(timestamp))]
    .sort((a, b) => new Date(a) - new Date(b));

  if (!allTimes.length || !window.Chart) {
    empty.style.display = 'grid';
    return;
  }
  empty.style.display = 'none';

  const labels = allTimes.map(value => {
    const date = new Date(value);
    return date.toLocaleDateString('id-ID', { day: '2-digit', month: 'short' }) +
      ' ' + date.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', hour12: false });
  });

  const datasets = selected.map(equipment => {
    const byTime = new Map(recordsFor(equipment.id)
      .filter(row => row[trendField] !== null && row[trendField] !== undefined &&
        row[trendField] !== '' && Number.isFinite(Number(row[trendField])))
      .map(row => [timestamp(row), Number(row[trendField])]));
    const color = COLORS[EQUIPMENT.findIndex(item => item.id === equipment.id)];
    return {
      label: equipment.label,
      data: allTimes.map(time => byTime.has(time) ? byTime.get(time) : null),
      borderColor: color,
      backgroundColor: color,
      pointBackgroundColor: color,
      pointRadius: byTime.size > 60 ? 0 : 2,
      pointHoverRadius: 4,
      borderWidth: 2,
      spanGaps: true,
      fill: false,
      tension: 0.25
    };
  });

  trendChart = new Chart(document.getElementById('n2TrendChart'), {
    type: 'line',
    data: { labels, datasets },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: { legend: { display: true, position: 'bottom' } },
      scales: {
        x: { ticks: { autoSkip: true, maxTicksLimit: 7, maxRotation: 0, minRotation: 0 } },
        y: { beginAtZero: false }
      }
    }
  });
}

function thresholdMarkup(field, label, unit, record) {
  const value = latestValue(record, field);
  const rule = getRule(field);
  const state = value === null ? 'unconfigured' : evaluate(value, rule);
  return `<tr>
    <td>${label}</td><td>${fmt(value)} ${unit}</td>
    <td><span class="n2-status ${statusClass(state)}">${statusLabel(state)}</span></td>
  </tr>`;
}

function drawThresholdCards() {
  const target = document.getElementById('n2ThresholdCards');
  target.innerHTML = EQUIPMENT.map(equipment => {
    const record = latestFor(equipment.id);
    const time = record ? new Date(timestamp(record)).toLocaleString('id-ID') : 'Belum ada data';
    const body = record
      ? PARAMS.map(([field, label, unit]) => thresholdMarkup(field, label, unit, record)).join('')
      : `<tr><td colspan="3">Belum ada data pengukuran untuk equipment ini.</td></tr>`;
    return `<article class="n2-card">
      <div class="n2-card-head"><h3>${equipment.label}</h3><span class="n2-muted">${esc(time)}</span></div>
      <div class="n2-table-wrap"><table class="n2-table">
        <thead><tr><th>Parameter</th><th>Nilai</th><th>Status</th></tr></thead>
        <tbody>${body}</tbody>
      </table></div>
    </article>`;
  }).join('');
}

function render() {
  renderShell();
  drawEquipmentCards();
  drawTrend();
  drawThresholdCards();
}

export async function refresh_n2_generator(getPeriod) {
  try {
    period = typeof getPeriod === 'function' ? getPeriod() : (getPeriod || {});
    const db = getClient();
    let query = db.from(TABLE).select('*').order('waktu_submit', { ascending: false }).limit(2000);
    if (period.from) query = query.gte('tanggal', period.from);
    if (period.to) query = query.lte('tanggal', period.to);

    const [result, masterLimits] = await Promise.all([query, fetchMasterLimits()]);
    if (result.error) throw result.error;
    rows = result.data || [];
    limits = masterLimits || [];
    render();
  } catch (error) {
    const root = document.getElementById('pageView');
    if (root) root.innerHTML = `<section class="card panel"><h3>Gagal memuat N2 Generator</h3><p>${esc(error.message || error)}</p></section>`;
    console.error(error);
  }
}
