
import { getClient, fetchMasterLimits } from '../services/supabase-client.js';

const CFG = {
  table: 'gas',
  title: 'GAS MONITORING',
  desc: 'Monitoring konsumsi gas, pembacaan EVC, tekanan, dan jumlah line aktif.',
  params: [
    ['pakai_gd67_m3', 'Pemakaian Gas GD 6/7', 'm³'],
    ['tekanan_gd67_bar', 'Tekanan Gas GD 6/7', 'bar'],
    ['pakai_gd4_m3', 'Pemakaian Gas GD 4', 'm³'],
    ['tekanan_gd4_bar', 'Tekanan Gas GD 4', 'bar']
  ],
  texts: [
    ['line_aktif', 'Line Aktif'],
    ['jumlah_line', 'Jumlah Line']
  ],
  group: null
};

let rows = [];
let limits = [];
let period = {};
let trendChart = null;
let inspectionChart = null;

let trendField = CFG.params[0]?.[0] || '';
let trendGroup = 'ALL';

const CONSUMPTION_FIELDS = [
  'pakai_gd67_m3',
  'pakai_gd4_m3'
];

const fmt = v =>
  Number(v).toLocaleString('id-ID', {
    maximumFractionDigits: 2
  });

const esc = s =>
  String(s ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[c]));

function rule(field) {
  return limits.find(
    x => x.modul === CFG.table && x.field === field
  );
}

function status(field, value) {
  const r = rule(field);

  if (value == null || !r) return 'unknown';

  const n = Number(value);
  const d = String(r.arah_alarm || '').toUpperCase();

  if (!Number.isFinite(n)) return 'unknown';

  if (d === 'HIGH') {
    return n > Number(r.crit_threshold)
      ? 'critical'
      : n > Number(r.warn_threshold)
        ? 'warning'
        : 'normal';
  }

  if (d === 'LOW') {
    return n < Number(r.crit_threshold)
      ? 'critical'
      : n < Number(r.warn_threshold)
        ? 'warning'
        : 'normal';
  }

  if (d === 'RANGE') {
    let x = r.range_threshold;

    if (typeof x === 'string') {
      try {
        x = JSON.parse(x);
      } catch {
        return 'unknown';
      }
    }

    if (!x) return 'unknown';

    return n < Number(x.crit_low) ||
      n > Number(x.crit_high)
      ? 'critical'
      : n < Number(x.warn_low) ||
        n > Number(x.warn_high)
        ? 'warning'
        : 'normal';
  }

  return 'unknown';
}

const statusText = s => ({
  normal: 'Normal',
  warning: 'Warning',
  critical: 'Critical',
  unknown: 'Belum ada batas'
}[s] || s);


// =====================================================
// RENDER UTAMA
// =====================================================

function render() {
  const pv = document.getElementById('pageView');

  pv.innerHTML = `
    <style>
      .um-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit,minmax(190px,1fr));
        gap: 12px;
        margin: 14px 0;
      }

      .um-kpi,
      .um-panel {
        background: var(--card,#fff);
        border: 1px solid var(--border,#e2e8f0);
        border-radius: 13px;
        padding: 16px;
      }

      .um-kpi small {
        display: block;
        color: var(--muted,#64748b);
        margin-bottom: 8px;
      }

      .um-kpi strong {
        font-size: 24px;
      }

      .um-pill {
        display: inline-block;
        padding: 4px 8px;
        border-radius: 20px;
        font-size: 11px;
        background: #e2e8f0;
      }

      .um-pill.normal {
        background: #dcfce7;
        color: #166534;
      }

      .um-pill.warning {
        background: #fef3c7;
        color: #92400e;
      }

      .um-pill.critical {
        background: #fee2e2;
        color: #991b1b;
      }

      .um-toolbar {
        display: flex;
        gap: 12px;
        flex-wrap: wrap;
        margin: 12px 0;
      }

      .um-toolbar label {
        display: flex;
        flex-direction: column;
        gap: 5px;
        font-size: 12px;
        min-width: 180px;
      }

      .um-toolbar select {
        padding: 9px;
        border: 1px solid var(--border);
        border-radius: 8px;
        background: var(--card);
        color: inherit;
      }

      .um-chart {
        height: 320px;
        position: relative;
      }

      .um-chart canvas {
        width: 100% !important;
        height: 100% !important;
      }

      .um-textgrid {
        display: grid;
        grid-template-columns: repeat(auto-fit,minmax(180px,1fr));
        gap: 10px;
      }

      .um-text {
        padding: 12px;
        border: 1px solid var(--border);
        border-radius: 9px;
      }

      .um-text b {
        display: block;
        font-size: 12px;
        margin-bottom: 6px;
      }

      @media(max-width:640px) {
        .um-chart {
          height: 260px;
        }
      }
    </style>

    <div class="section-head">
      <div>
        <h2>${CFG.title}</h2>
        <p>${CFG.desc}</p>
      </div>
      <span class="tag">LIVE MONITORING</span>
    </div>

    <section class="um-grid" id="umKpis"></section>

    <section class="um-panel">
      <h3>Parameter Trend</h3>

      <div class="um-toolbar">
        <label>
          Parameter
          <select id="umField">
            ${CFG.params.map(([f,n]) =>
              `<option value="${f}">${n}</option>`
            ).join('')}
          </select>
        </label>
      </div>

      <div class="um-chart">
        <canvas id="umTrend"></canvas>
        <div class="chart-empty" id="umTrendEmpty">
          Belum ada data historis.
        </div>
      </div>
    </section>

    <section class="um-panel" style="margin-top:14px">
      <h3>Operational Condition</h3>

      <div class="um-textgrid" id="umTexts"></div>

      <div class="um-toolbar">
        <label>
          Indikator
          <select id="umInspect">
            ${CFG.texts.map(([f,n]) =>
              `<option value="${f}">${n}</option>`
            ).join('')}
          </select>
        </label>
      </div>

      <div class="um-chart">
        <canvas id="umInspectChart"></canvas>
        <div class="chart-empty" id="umInspectEmpty">
          Belum ada data inspeksi.
        </div>
      </div>
    </section>

    <section class="um-panel" style="margin-top:14px">
      <h3>Data History</h3>

      <div class="table-wrap">
        <table>
          <thead id="umHead"></thead>
          <tbody id="umBody"></tbody>
        </table>
      </div>
    </section>
  `;

  document.getElementById('umField').value = trendField;

  document.getElementById('umField').onchange = e => {
    trendField = e.target.value;
    drawTrend();
  };

  drawKpis();
  drawTrend();
  drawTexts();
  drawHistory();
}


// =====================================================
// KPI CARDS
// Nilai negatif pemakaian gas tidak ditampilkan.
// Mengambil record valid terakhir.
// =====================================================

function drawKpis() {
  const el = document.getElementById('umKpis');

  if (!rows.length) {
    el.innerHTML = `
      <div class="um-kpi">
        Belum ada data pada periode ini.
      </div>
    `;
    return;
  }

  el.innerHTML = CFG.params.map(([f, n, u]) => {

    const isConsumption = CONSUMPTION_FIELDS.includes(f);

    const rec = rows.find(r => {
      if (
        r[f] === null ||
        r[f] === undefined ||
        r[f] === ''
      ) {
        return false;
      }

      const value = Number(r[f]);

      if (!Number.isFinite(value)) return false;

      // Abaikan nilai negatif untuk pemakaian gas.
      if (isConsumption && value < 0) return false;

      return true;
    });

    const v = rec ? Number(rec[f]) : null;
    const s = status(f, v);

    return `
      <article class="um-kpi">
        <small>${esc(n)}</small>

        <strong>
          ${v === null ? '—' : fmt(v)}
          <span style="font-size:12px">
            ${esc(u || '')}
          </span>
        </strong>

        <div style="margin-top:8px">
          <span class="um-pill ${v === null ? 'unknown' : s}">
            ${v === null ? 'Belum tersedia' : statusText(s)}
          </span>
        </div>

        ${
          rec
            ? `<div style="font-size:10px;color:var(--muted,#64748b);margin-top:8px">
                 Update: ${esc(rec.tanggal || '—')},
                 ${esc(String(rec.jam || '').slice(0,5))}
                 <br>
                 Shift ${esc(rec.shift ?? '—')} · PIC ${esc(rec.pic ?? '—')}
               </div>`
            : ''
        }
      </article>
    `;
  }).join('');
}


// =====================================================
// PARAMETER TREND
// Nilai negatif pemakaian gas dikeluarkan dari grafik.
// =====================================================

function drawTrend() {
  if (trendChart) {
    trendChart.destroy();
    trendChart = null;
  }

  const isConsumption = CONSUMPTION_FIELDS.includes(trendField);

  const list = rows
    .filter(r => {
      const value = r[trendField];

      if (
        value === null ||
        value === undefined ||
        value === ''
      ) {
        return false;
      }

      const n = Number(value);

      if (!Number.isFinite(n)) return false;

      // Hanya berlaku untuk parameter pemakaian gas.
      if (isConsumption && n < 0) return false;

      return true;
    })
    .slice()
    .reverse();

  const empty = document.getElementById('umTrendEmpty');

  if (!list.length || !window.Chart) {
    empty.style.display = 'grid';
    return;
  }

  empty.style.display = 'none';

  trendChart = new Chart(
    document.getElementById('umTrend'),
    {
      type: 'line',

      data: {
        labels: list.map(r =>
          `${r.tanggal || ''} ${String(r.jam || '').slice(0,5)}`
        ),

        datasets: [{
          label:
            CFG.params.find(x => x[0] === trendField)?.[1] ||
            trendField,

          data: list.map(r => Number(r[trendField])),

          borderColor: '#2563eb',
          backgroundColor: 'rgba(37,99,235,.12)',
          fill: true,
          tension: 0.25
        }]
      },

      options: {
        responsive: true,
        maintainAspectRatio: false,

        plugins: {
          legend: {
            display: true
          },

          tooltip: {
            callbacks: {
              label: context =>
                `${context.dataset.label}: ${fmt(context.parsed.y)}`
            }
          }
        }
      }
    }
  );
}


// =====================================================
// OPERATIONAL CONDITION
// =====================================================

function drawTexts() {
  const r = rows[0] || {};

  document.getElementById('umTexts').innerHTML =
    CFG.texts.length
      ? CFG.texts.map(([f,n]) => `
          <div class="um-text">
            <b>${esc(n)}</b>
            ${esc(r[f] ?? '—')}
          </div>
        `).join('')
      : '<div class="um-text">Tidak ada indikator teks.</div>';

  const field = CFG.texts[0]?.[0];
  const sel = document.getElementById('umInspect');

  if (!field) {
    sel.parentElement.style.display = 'none';
    document.getElementById('umInspectEmpty').style.display = 'grid';
    return;
  }

  sel.value = field;
  sel.onchange = drawInspection;

  drawInspection();
}


// =====================================================
// INSPECTION CHART
// =====================================================

function drawInspection() {
  if (inspectionChart) {
    inspectionChart.destroy();
    inspectionChart = null;
  }

  const field = document.getElementById('umInspect').value;

  const vals = rows.map(r =>
    String(r[field] ?? '').toLowerCase()
  );

  const good = vals.filter(v =>
    /tidak ada|normal|baik|aman|ok|selesai|off/.test(v)
  ).length;

  const bad = vals.filter(v =>
    /bocor|abnormal|alarm|error|rusak|belum|buruk|ada/.test(v)
  ).length;

  const unknown = vals.length - good - bad;

  const empty = document.getElementById('umInspectEmpty');

  if (!rows.length || !window.Chart) {
    empty.style.display = 'grid';
    return;
  }

  empty.style.display = 'none';

  inspectionChart = new Chart(
    document.getElementById('umInspectChart'),
    {
      type: 'bar',

      data: {
        labels: [
          'Baik / Normal',
          'Perlu Perhatian',
          'Tidak Terklasifikasi'
        ],

        datasets: [{
          data: [good, bad, unknown],
          backgroundColor: [
            '#16a34a',
            '#dc2626',
            '#94a3b8'
          ]
        }]
      },

      options: {
        responsive: true,
        maintainAspectRatio: false,

        plugins: {
          legend: {
            display: false
          }
        },

        scales: {
          y: {
            beginAtZero: true,
            ticks: {
              precision: 0
            }
          }
        }
      }
    }
  );
}


// =====================================================
// DATA HISTORY
// Data asli tetap ditampilkan untuk kebutuhan audit.
// =====================================================

function drawHistory() {
  const fields = [
    'waktu_submit',
    'shift',
    'pic',
    ...CFG.params.map(x => x[0]),
    ...CFG.texts.map(x => x[0])
  ];

  document.getElementById('umHead').innerHTML =
    '<tr>' +
    fields.map(f =>
      `<th>${esc(f.replaceAll('_',' ').toUpperCase())}</th>`
    ).join('') +
    '</tr>';

  document.getElementById('umBody').innerHTML =
    rows.length
      ? rows.map(r =>
          '<tr>' +
          fields.map(f =>
            `<td>${esc(r[f] ?? '—')}</td>`
          ).join('') +
          '</tr>'
        ).join('')
      : `
          <tr>
            <td colspan="${fields.length}" class="empty">
              Belum ada data.
            </td>
          </tr>
        `;
}


// =====================================================
// LOAD DATA SUPABASE
// =====================================================

export async function refresh_gas(getPeriod) {
  try {
    period = typeof getPeriod === 'function'
      ? getPeriod()
      : getPeriod || {};

    const db = getClient();

    let q = db
      .from(CFG.table)
      .select('*')
      .order('waktu_submit', { ascending: false })
      .limit(500);

    if (period.from) {
      q = q.gte('tanggal', period.from);
    }

    if (period.to) {
      q = q.lte('tanggal', period.to);
    }

    const [res, lim] = await Promise.all([
      q,
      fetchMasterLimits()
    ]);

    if (res.error) throw res.error;

    rows = res.data || [];
    limits = lim || [];

    render();

  } catch (e) {
    document.getElementById('pageView').innerHTML = `
      <section class="card panel">
        <h3>Gagal memuat ${CFG.title}</h3>
        <p>${esc(e.message || e)}</p>
      </section>
    `;

    console.error(e);
  }
}
