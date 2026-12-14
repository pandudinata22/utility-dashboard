
import { getClient, fetchMasterLimits } from '../services/supabase-client.js';

const CFG = {
  table: 'lvmdp',
  title: 'LVMDP & TRANSFORMER',
  desc: 'Monitoring beban feeder, tegangan, arus, power factor, dan kondisi transformer.',
  panels: [
    {
      id: 'l147',
      title: 'LVMDP 147',
      type: 'lvmdp',
      params: [
        ['l147_kva', 'Load', 'kVA'],
        ['l147_kw', 'Active Power', 'kW'],
        ['l147_v', 'Voltage', 'V'],
        ['l147_a', 'Current', 'A'],
        ['l147_pf', 'Power Factor', 'PF']
      ],
      texts: [
        ['l147_balance_v', 'Voltage Balance'],
        ['l147_balance_a', 'Current Balance']
      ]
    },
    {
      id: 'l197',
      title: 'LVMDP 197',
      type: 'lvmdp',
      params: [
        ['l197_kva', 'Load', 'kVA'],
        ['l197_kw', 'Active Power', 'kW'],
        ['l197_v', 'Voltage', 'V'],
        ['l197_a', 'Current', 'A'],
        ['l197_pf', 'Power Factor', 'PF']
      ],
      texts: [
        ['l197_balance_v', 'Voltage Balance'],
        ['l197_balance_a', 'Current Balance']
      ]
    },
    {
      id: 'l555',
      title: 'LVMDP 555',
      type: 'lvmdp',
      params: [
        ['l555_kva', 'Load', 'kVA'],
        ['l555_kw', 'Active Power', 'kW'],
        ['l555_v', 'Voltage', 'V'],
        ['l555_a', 'Current', 'A'],
        ['l555_pf', 'Power Factor', 'PF']
      ],
      texts: [
        ['l555_balance_v', 'Voltage Balance'],
        ['l555_balance_a', 'Current Balance']
      ]
    },
    {
      id: 't630',
      title: 'TRANSFORMER 630',
      type: 'transformer',
      params: [
        ['t630_suhu_busbar_c', 'Busbar Temperature', '°C'],
        ['t630_suhu_oli_c', 'Oil Temperature', '°C']
      ],
      texts: [
        ['t630_level_oli', 'Oil Level'],
        ['t630_bocor', 'Leakage']
      ]
    },
    {
      id: 't2000',
      title: 'TRANSFORMER 2000',
      type: 'transformer',
      params: [
        ['t2000_suhu_busbar_c', 'Busbar Temperature', '°C'],
        ['t2000_suhu_oli_c', 'Oil Temperature', '°C']
      ],
      texts: [
        ['t2000_level_oli', 'Oil Level'],
        ['t2000_bocor', 'Leakage']
      ]
    }
  ]
};

// Parameter dropdown LVMDP: masing-masing hanya satu pilihan.
const LVMDP_PARAMETERS = [
  { id: 'kva', label: 'Load', unit: 'kVA', suffix: 'kva' },
  { id: 'kw', label: 'Active Power', unit: 'kW', suffix: 'kw' },
  { id: 'v', label: 'Voltage', unit: 'V', suffix: 'v' },
  { id: 'a', label: 'Current', unit: 'A', suffix: 'a' },
  { id: 'pf', label: 'Power Factor', unit: 'PF', suffix: 'pf' }
];

// Parameter dropdown Transformer.
const TRAFO_PARAMETERS = [
  {
    id: 'busbar',
    label: 'Busbar Temperature',
    unit: '°C',
    suffix: 'suhu_busbar_c'
  },
  {
    id: 'oil',
    label: 'Oil Temperature',
    unit: '°C',
    suffix: 'suhu_oli_c'
  }
];

const COLORS = [
  '#2563eb',
  '#16a34a',
  '#f59e0b',
  '#7c3aed',
  '#0891b2'
];

let rows = [];
let limits = [];
let period = {};
let trendChart = null;

let trendCategory = 'ALL';
let trendParameter = 'v';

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

function dateOf(r) {
  const raw = r?.waktu_submit ||
    (r?.tanggal && r?.jam
      ? `${r.tanggal}T${r.jam}`
      : null);

  if (!raw) return null;

  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? null : d;
}

function formatDate(r) {
  const d = dateOf(r);

  return d
    ? d.toLocaleString('id-ID', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      })
    : 'Waktu —';
}

// ==============================
// MASTER BATAS / STATUS
// ==============================

function rule(field) {
  return limits.find(x =>
    x.modul === CFG.table &&
    x.field === field
  );
}

function status(field, value) {
  const r = rule(field);

  if (
    value === null ||
    value === undefined ||
    value === '' ||
    !r
  ) return 'unknown';

  const n = Number(value);
  const direction = String(r.arah_alarm || '').toUpperCase();

  if (!Number.isFinite(n)) return 'unknown';

  if (direction === 'HIGH') {
    if (
      r.crit_threshold != null &&
      n > Number(r.crit_threshold)
    ) return 'critical';

    if (
      r.warn_threshold != null &&
      n > Number(r.warn_threshold)
    ) return 'warning';

    return 'normal';
  }

  if (direction === 'LOW') {
    if (
      r.crit_threshold != null &&
      n < Number(r.crit_threshold)
    ) return 'critical';

    if (
      r.warn_threshold != null &&
      n < Number(r.warn_threshold)
    ) return 'warning';

    return 'normal';
  }

  if (direction === 'RANGE') {
    let x = r.range_threshold;

    if (typeof x === 'string') {
      try {
        x = JSON.parse(x);
      } catch {
        return 'unknown';
      }
    }

    if (!x) return 'unknown';

    if (
      (x.crit_low != null && n < Number(x.crit_low)) ||
      (x.crit_high != null && n > Number(x.crit_high))
    ) return 'critical';

    if (
      (x.warn_low != null && n < Number(x.warn_low)) ||
      (x.warn_high != null && n > Number(x.warn_high))
    ) return 'warning';

    return 'normal';
  }

  return 'unknown';
}

const statusText = s => ({
  normal: 'Normal',
  warning: 'Warning',
  critical: 'Critical',
  unknown: 'Batas belum diatur'
}[s]);

// ==============================
// LATEST DATA
// ==============================

function latestValue(field) {
  return rows.find(r =>
    r[field] !== null &&
    r[field] !== undefined &&
    r[field] !== ''
  ) || null;
}

function latestRecordFor(group) {
  const fields = [
    ...group.params.map(x => x[0]),
    ...group.texts.map(x => x[0])
  ];

  return rows.find(r =>
    fields.some(f =>
      r[f] !== null &&
      r[f] !== undefined &&
      r[f] !== ''
    )
  ) || null;
}

// Satu informasi update untuk masing-masing kartu.
function updateMeta(group) {
  const r = latestRecordFor(group);

  if (!r) {
    return '<div class="um-update">Belum ada update</div>';
  }

  return `
    <div class="um-update">
      <div>${esc(formatDate(r))}</div>
      <div>Shift ${esc(r.shift ?? '—')} · PIC ${esc(r.pic || '—')}</div>
    </div>
  `;
}

// ==============================
// RENDER DASHBOARD
// ==============================

function render() {
  const pv = document.getElementById('pageView');

  pv.innerHTML = `
  <style>
    .um-panels {
      display: grid;
      grid-template-columns: repeat(2,minmax(0,1fr));
      gap: 12px;
      margin: 14px 0;
    }

    .um-panel {
      background: var(--card,#fff);
      border: 1px solid var(--border,#e2e8f0);
      border-radius: 13px;
      padding: 15px;
      min-width: 0;
    }

    .um-panel-head {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 10px;
      padding-bottom: 10px;
      border-bottom: 1px solid var(--border,#e2e8f0);
    }

    .um-panel-head h3 {
      margin: 0;
      font-size: 15px;
    }

    .um-update {
      text-align: right;
      font-size: 10px;
      line-height: 1.55;
      color: var(--muted,#64748b);
      white-space: nowrap;
    }

    .um-metrics {
      display: grid;
      grid-template-columns: repeat(2,minmax(0,1fr));
      gap: 8px;
      margin-top: 10px;
    }

    .um-metric {
      padding: 9px;
      border: 1px solid var(--border,#e2e8f0);
      border-radius: 9px;
      min-width: 0;
    }

    .um-metric small {
      display: block;
      color: var(--muted,#64748b);
      font-size: 10px;
      margin-bottom: 5px;
    }

    .um-metric strong {
      font-size: 18px;
      overflow-wrap: anywhere;
    }

    .um-unit {
      font-size: 10px;
      font-weight: 500;
      color: var(--muted,#64748b);
    }

    .um-pill {
      display: inline-block;
      padding: 3px 7px;
      border-radius: 20px;
      font-size: 10px;
      margin-top: 6px;
      background: #e2e8f0;
      color: #475569;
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

    .um-texts {
      display: grid;
      grid-template-columns: repeat(2,minmax(0,1fr));
      gap: 7px;
      margin-top: 10px;
    }

    .um-text {
      padding: 8px 9px;
      border-radius: 8px;
      background: var(--surface,#f8fafc);
      font-size: 11px;
      min-width: 0;
    }

    .um-text span {
      display: block;
      color: var(--muted,#64748b);
      font-size: 10px;
      margin-bottom: 3px;
    }

    .um-section {
      margin-top: 14px;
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

    @media(max-width:760px) {
      .um-panels {
        grid-template-columns: 1fr;
      }
    }

    @media(max-width:480px) {
      .um-panel-head {
        flex-direction: column;
      }

      .um-update {
        text-align: left;
        white-space: normal;
      }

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

  <section class="um-panels" id="umPanels"></section>

  <section class="um-panel um-section">
    <h3>Parameter Trend</h3>

    <div class="um-toolbar">
      <label>
        Category
        <select id="umCategory">
          <option value="ALL">Semua Equipment</option>
          <option value="LVMDP">LVMDP</option>
          <option value="TRANSFORMER">Transformer</option>
          <option value="l147">LVMDP 147</option>
          <option value="l197">LVMDP 197</option>
          <option value="l555">LVMDP 555</option>
          <option value="t630">Transformer 630</option>
          <option value="t2000">Transformer 2000</option>
        </select>
      </label>

      <label>
        Parameter
        <select id="umParameter"></select>
      </label>
    </div>

    <div class="um-chart">
      <canvas id="umTrend"></canvas>
      <div class="chart-empty" id="umTrendEmpty">
        Belum ada data historis.
      </div>
    </div>
  </section>
  `;

  const categoryEl = document.getElementById('umCategory');
  const parameterEl = document.getElementById('umParameter');

  categoryEl.value = trendCategory;

  categoryEl.onchange = e => {
    trendCategory = e.target.value;
    populateTrendParameters();
    drawTrend();
  };

  populateTrendParameters();

  parameterEl.onchange = e => {
    trendParameter = e.target.value;
    drawTrend();
  };

  drawPanels();
  drawTrend();
}

// ==============================
// FILTER CATEGORY & PARAMETER
// ==============================

function populateTrendParameters() {
  const select = document.getElementById('umParameter');

  const isTrafo =
    trendCategory === 'TRANSFORMER' ||
    trendCategory === 't630' ||
    trendCategory === 't2000';

  const params = isTrafo
    ? TRAFO_PARAMETERS
    : LVMDP_PARAMETERS;

  // Parameter hanya satu pilihan per jenis.
  select.innerHTML = params.map(p =>
    `<option value="${p.id}">${esc(p.label)}</option>`
  ).join('');

  if (!params.some(p => p.id === trendParameter)) {
    trendParameter = params[0].id;
  }

  select.value = trendParameter;
}

// Tentukan equipment berdasarkan kategori.
function getTrendEquipment() {
  if (
    trendCategory === 'ALL' ||
    trendCategory === 'LVMDP'
  ) {
    return CFG.panels.filter(x => x.type === 'lvmdp');
  }

  if (trendCategory === 'TRANSFORMER') {
    return CFG.panels.filter(x => x.type === 'transformer');
  }

  return CFG.panels.filter(x => x.id === trendCategory);
}

// Tentukan kolom database berdasarkan equipment dan parameter.
function getTrendField(group) {
  const isTrafo = group.type === 'transformer';

  const parameter = isTrafo
    ? TRAFO_PARAMETERS.find(x => x.id === trendParameter)
    : LVMDP_PARAMETERS.find(x => x.id === trendParameter);

  if (!parameter) return null;

  return `${group.id}_${parameter.suffix}`;
}

// ==============================
// PARAMETER TREND
// ==============================

function drawTrend() {
  if (trendChart) {
    trendChart.destroy();
    trendChart = null;
  }

  const equipment = getTrendEquipment();

  const labels = rows
    .filter(r => dateOf(r))
    .slice()
    .sort((a, b) => dateOf(a) - dateOf(b));

  const datasets = equipment.map((group, index) => {
    const field = getTrendField(group);

    if (!field) return null;

    const values = labels.map(r => {
      const value = r[field];

      return value === null ||
        value === undefined ||
        value === ''
          ? null
          : Number(value);
    });

    return {
      label: group.title,
      data: values,
      borderColor: COLORS[index % COLORS.length],
      backgroundColor: COLORS[index % COLORS.length],
      borderWidth: 2,
      pointRadius: labels.length > 80 ? 0 : 2,
      pointHoverRadius: 4,
      tension: 0.2,
      fill: false,
      spanGaps: true
    };
  }).filter(Boolean);

  const hasData = datasets.some(ds =>
    ds.data.some(v => v !== null && Number.isFinite(v))
  );

  const empty = document.getElementById('umTrendEmpty');

  if (!hasData || !window.Chart) {
    empty.style.display = 'grid';
    return;
  }

  empty.style.display = 'none';

  const isTrafo =
    trendCategory === 'TRANSFORMER' ||
    trendCategory === 't630' ||
    trendCategory === 't2000';

  const parameter = isTrafo
    ? TRAFO_PARAMETERS.find(x => x.id === trendParameter)
    : LVMDP_PARAMETERS.find(x => x.id === trendParameter);

  trendChart = new Chart(
    document.getElementById('umTrend'),
    {
      type: 'line',

      data: {
        labels: labels.map(r => {
          const d = dateOf(r);

          return d.toLocaleString('id-ID', {
            day: '2-digit',
            month: '2-digit',
            hour: '2-digit',
            minute: '2-digit'
          });
        }),

        datasets
      },

      options: {
        responsive: true,
        maintainAspectRatio: false,

        interaction: {
          mode: 'index',
          intersect: false
        },

        plugins: {
          legend: {
            display: true,
            position: 'bottom'
          }
        },

        scales: {
          x: {
            ticks: {
              maxTicksLimit: 10,
              maxRotation: 0,
              autoSkip: true
            },
            title: {
              display: true,
              text: 'Waktu'
            }
          },

          y: {
            beginAtZero: false,
            title: {
              display: true,
              text: parameter?.unit || ''
            }
          }
        }
      }
    }
  );
}

// ==============================
// KARTU LVMDP & TRANSFORMER
// ==============================

function drawPanels() {
  const el = document.getElementById('umPanels');

  if (!rows.length) {
    el.innerHTML = `
      <div class="um-panel">
        Belum ada data pada periode ini.
      </div>
    `;
    return;
  }

  el.innerHTML = CFG.panels.map(group => `
    <article class="um-panel">

      <div class="um-panel-head">
        <h3>${group.title}</h3>
        ${updateMeta(group)}
      </div>

      <div class="um-metrics">
        ${group.params.map(([field, label, unit]) => {
          const rec = latestValue(field);
          const value = rec?.[field];
          const s = status(field, value);

          return `
            <div class="um-metric">
              <small>${esc(label)}</small>

              <strong>
                ${value == null ? '—' : fmt(value)}
                <span class="um-unit">${esc(unit)}</span>
              </strong>

              <div>
                <span class="um-pill ${s}">
                  ${statusText(s)}
                </span>
              </div>
            </div>
          `;
        }).join('')}
      </div>

      <div class="um-texts">
        ${group.texts.map(([field, label]) => {
          const rec = latestValue(field);
          const value = rec?.[field];

          return `
            <div class="um-text">
              <span>${esc(label)}</span>
              <b>${esc(value ?? '—')}</b>
            </div>
          `;
        }).join('')}
      </div>

    </article>
  `).join('');
}

// ==============================
// REFRESH DATA
// ==============================

export async function refresh_lvmdp(getPeriod) {
  try {
    period = typeof getPeriod === 'function'
      ? getPeriod()
      : getPeriod || {};

    const db = getClient();

    let q = db
      .from(CFG.table)
      .select('*')
      .order('waktu_submit', { ascending: false })
      .limit(1000);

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

    rows = (res.data || [])
      .slice()
      .sort((a, b) =>
        (dateOf(b)?.getTime() || 0) -
        (dateOf(a)?.getTime() || 0)
      );

    limits = lim || [];

    render();

  } catch (e) {
    const pv = document.getElementById('pageView');

    if (pv) {
      pv.innerHTML = `
        <section class="card panel">
          <h3>Gagal memuat ${CFG.title}</h3>
          <p>${esc(e?.message || e)}</p>
        </section>
      `;
    }

    console.error(e);
  }
}
