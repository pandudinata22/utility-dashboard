
import { getClient, fetchMasterLimits } from '../services/supabase-client.js';

const TABLE = 'wtp';

const NUMERIC_GROUPS = [
  {
    id: 'arus',
    label: 'Arus',
    fields: [
      ['arus_hpp_a', 'Arus HPP', 'A'],
      ['arus_booster_a', 'Arus Booster', 'A'],
      ['arus_distribusi_gd4', 'Arus Distribusi GD4', 'A'],
      ['arus_distribusi_gd67', 'Arus Distribusi GD6/7', 'A']
    ]
  },
  {
    id: 'suhu',
    label: 'Suhu',
    fields: [
      ['suhu_hpp_c', 'Suhu HPP', '°C'],
      ['suhu_booster_c', 'Suhu Booster', '°C'],
      ['suhu_dist_gd4_c', 'Suhu Distribusi GD4', '°C'],
      ['suhu_dist_gd67_c', 'Suhu Distribusi GD6/7', '°C']
    ]
  },
  {
    id: 'ro',
    label: 'RO & Kualitas Air',
    fields: [
      ['mmf_inlet_kgcm2', 'MMF Inlet', 'kg/cm²'],
      ['ph', 'pH', ''],
      ['tds_ppm', 'TDS', 'ppm'],
      ['konduktivitas_us', 'Konduktivitas', 'µS/cm'],
      ['permeate_ro_lpm', 'RO Permeate', 'LPM'],
      ['reject_ro_lpm', 'RO Reject', 'LPM'],
      ['ro_pressure_kgcm2', 'RO Pressure', 'Bar'],
      ['cartridge_pressure_kgcm2', 'Cartridge Pressure', 'Bar']
    ]
  },
  {
    id: 'level',
    label: 'Level Tandon',
    fields: [
      ['level_ro1_pct', 'Level RO 1', '%'],
      ['level_ro2_pct', 'Level RO 2', '%'],
      ['level_ro_gd4_pct', 'Level RO GD4', '%']
    ]
  }
];

const TEXT_FIELDS = [
  ['chemical', 'Chemical'],
  ['backwash_mmf', 'Backwash MMF'],
  ['air_backwash_before', 'Air Backwash Before'],
  ['air_backwash_after', 'Air Backwash After'],
  ['regenerasi_softener', 'Regenerasi Softener'],
  ['cip', 'CIP'],
  ['uv', 'UV']
];

const COLORS = [
  '#2563eb',
  '#16a34a',
  '#d97706',
  '#7c3aed',
  '#0891b2',
  '#db2777',
  '#64748b'
];

let rows = [];
let limits = [];
let period = {};
let trendChart = null;
let operationChart = null;

let selectedGroup = 'arus';
let selectedField = 'arus_hpp_a';

const esc = v =>
  String(v ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[c]));

const num = v =>
  Number(v).toLocaleString('id-ID', {
    maximumFractionDigits: 2
  });

const dt = r => {
  const t =
    r.waktu_submit ||
    (r.tanggal && r.jam
      ? `${r.tanggal}T${r.jam}`
      : r.tanggal);

  const d = new Date(t);

  return Number.isNaN(d.getTime()) ? null : d;
};

const allFields = NUMERIC_GROUPS.flatMap(g => g.fields);

function latestValue(field) {
  return rows.find(r =>
    r[field] !== null &&
    r[field] !== undefined &&
    r[field] !== ''
  ) || null;
}

function rule(field) {
  return limits.find(x =>
    x.modul === 'wtp' &&
    x.field === field
  ) || null;
}

function evaluate(field, value) {
  const r = rule(field);

  if (
    value === null ||
    value === undefined ||
    value === '' ||
    !r
  ) {
    return 'unknown';
  }

  const n = Number(value);
  const dir = String(r.arah_alarm || '').toUpperCase();

  if (!Number.isFinite(n)) return 'unknown';

  const warn =
    r.warn_threshold == null
      ? null
      : Number(r.warn_threshold);

  const crit =
    r.crit_threshold == null
      ? null
      : Number(r.crit_threshold);

  if (dir === 'HIGH') {
    if (crit !== null && n > crit) return 'critical';
    if (warn !== null && n > warn) return 'warning';
    return 'normal';
  }

  if (dir === 'LOW') {
    if (crit !== null && n < crit) return 'critical';
    if (warn !== null && n < warn) return 'warning';
    return 'normal';
  }

  if (dir === 'RANGE') {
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
    ) {
      return 'critical';
    }

    if (
      (x.warn_low != null && n < Number(x.warn_low)) ||
      (x.warn_high != null && n > Number(x.warn_high))
    ) {
      return 'warning';
    }

    return 'normal';
  }

  return 'unknown';
}

const statusLabel = s => ({
  normal: 'Normal',
  warning: 'Warning',
  critical: 'Critical',
  unknown: 'Batas belum diatur'
}[s]);

const statusClass = s =>
  s === 'unknown' ? '' : s;

function textCondition(field, value) {
  const v = String(value ?? '').trim().toLowerCase();

  if (!v) {
    return {
      label: 'Belum ada data',
      state: 'unknown',
      note: 'Belum ada pencatatan'
    };
  }

  if (field === 'chemical') {
    if (/cukup|normal|tersedia|ok/.test(v)) {
      return {
        label: 'Normal',
        state: 'normal',
        note: value
      };
    }

    if (/habis|kosong|kurang/.test(v)) {
      return {
        label: 'Perlu perhatian',
        state: 'warning',
        note: value
      };
    }
  }

  if (
    field === 'backwash_mmf' ||
    field === 'regenerasi_softener'
  ) {
    if (/sudah|selesai|dilakukan|normal/.test(v)) {
      return {
        label: 'Selesai',
        state: 'normal',
        note: value
      };
    }

    if (/belum|perlu|jadwal/.test(v)) {
      return {
        label: 'Perlu tindakan',
        state: 'warning',
        note: value
      };
    }
  }

  if (field === 'air_backwash_before') {
    if (/jernih|bersih|clear/.test(v)) {
      return {
        label: 'Normal',
        state: 'normal',
        note: value
      };
    }

    if (/keruh|kotor/.test(v)) {
      return {
        label: 'Perlu perhatian',
        state: 'warning',
        note: value
      };
    }
  }

  if (field === 'air_backwash_after') {
    if (/jernih|bersih|clear/.test(v)) {
      return {
        label: 'Normal',
        state: 'normal',
        note: value
      };
    }

    if (/keruh|kotor/.test(v)) {
      return {
        label: 'Perlu perhatian',
        state: 'warning',
        note: value
      };
    }
  }

  if (field === 'cip') {
    if (/tidak perlu|belum perlu|normal|selesai/.test(v)) {
      return {
        label: 'Normal',
        state: 'normal',
        note: value
      };
    }

    if (/perlu|jadwal|proses/.test(v)) {
      return {
        label: 'Perlu tindakan',
        state: 'warning',
        note: value
      };
    }
  }

  if (field === 'uv') {
    if (/on|aktif|running|menyala/.test(v)) {
      return {
        label: 'Aktif',
        state: 'normal',
        note: value
      };
    }

    if (/off|mati|tidak aktif/.test(v)) {
      return {
        label: 'Tidak aktif',
        state: 'warning',
        note: value
      };
    }
  }

  return {
    label: 'Perlu verifikasi',
    state: 'unknown',
    note: value
  };
}

function renderShell() {
  const root = document.getElementById('pageView');

  root.innerHTML = `
  <style>
    .wtp-section {
      background: var(--card,#fff);
      border: 1px solid var(--border,#e2e8f0);
      border-radius: 13px;
      padding: 14px;
      margin-top: 12px;
      min-width: 0;
    }

    .wtp-grid {
      display: grid;
      grid-template-columns: repeat(4,minmax(0,1fr));
      gap: 9px;
      margin-top: 12px;
    }

    .wtp-group {
      border: 1px solid var(--border,#e2e8f0);
      border-radius: 11px;
      padding: 11px;
      min-width: 0;
      background: var(--card,#fff);
    }

    .wtp-group h4 {
      font-size: 13px;
      margin: 0 0 8px;
    }

    .wtp-metric {
      display: flex;
      justify-content: space-between;
      gap: 8px;
      padding: 6px 0;
      border-top: 1px solid var(--border,#e2e8f0);
      font-size: 11px;
    }

    .wtp-metric span:first-child {
      color: var(--muted,#64748b);
      min-width: 0;
    }

    .wtp-metric strong {
      white-space: nowrap;
      font-size: 11px;
    }

    .wtp-toolbar {
      display: flex;
      gap: 10px;
      flex-wrap: wrap;
      margin: 10px 0;
    }

    .wtp-toolbar label {
      display: flex;
      flex-direction: column;
      gap: 5px;
      font-size: 11px;
      color: var(--muted,#64748b);
      min-width: 160px;
    }

    .wtp-toolbar select {
      padding: 8px 10px;
      border: 1px solid var(--border,#e2e8f0);
      border-radius: 8px;
      background: var(--card,#fff);
      color: inherit;
    }

    .wtp-chart {
      height: 285px;
      position: relative;
    }

    .wtp-chart canvas {
      width: 100% !important;
      height: 100% !important;
    }

    .wtp-textgrid {
      display: grid;
      grid-template-columns: repeat(4,minmax(0,1fr));
      gap: 8px;
      margin-top: 10px;
    }

    .wtp-indicator {
      border: 1px solid var(--border,#e2e8f0);
      border-radius: 10px;
      padding: 10px;
      min-width: 0;
    }

    .wtp-indicator h4 {
      font-size: 11px;
      margin: 0 0 6px;
    }

    .wtp-indicator p {
      font-size: 12px;
      margin: 0 0 7px;
      overflow-wrap: anywhere;
    }

    .wtp-pill {
      display: inline-block;
      border-radius: 20px;
      padding: 3px 7px;
      font-size: 10px;
      font-weight: 700;
      background: #e2e8f0;
      color: #475569;
    }

    .wtp-pill.normal {
      background: #dcfce7;
      color: #166534;
    }

    .wtp-pill.warning {
      background: #fef3c7;
      color: #92400e;
    }

    .wtp-pill.critical {
      background: #fee2e2;
      color: #991b1b;
    }

    .wtp-threshold {
      display: grid;
      grid-template-columns: repeat(2,minmax(0,1fr));
      gap: 10px;
      margin-top: 10px;
    }

    .wtp-update-meta {
      font-size: 10px;
      color: var(--muted,#64748b);
      text-align: right;
      white-space: nowrap;
    }

    .wtp-table {
      width: 100%;
      table-layout: fixed;
      border-collapse: collapse;
      font-size: 11px;
    }

    .wtp-table th,
    .wtp-table td {
      padding: 7px 5px;
      border-bottom: 1px solid var(--border,#e2e8f0);
      text-align: left;
      overflow-wrap: anywhere;
    }

    .wtp-table th {
      font-size: 10px;
      color: var(--muted,#64748b);
      background: var(--surface,#f8fafc);
    }

    .wtp-table th:nth-child(1) { width: 29%; }
    .wtp-table th:nth-child(2) { width: 17%; }
    .wtp-table th:nth-child(3) { width: 32%; }
    .wtp-table th:nth-child(4) { width: 22%; }

    .wtp-op-summary {
      display: grid;
      grid-template-columns: repeat(2,minmax(0,1fr));
      gap: 10px;
      margin-top: 10px;
    }

    .wtp-op-box {
      padding: 10px;
      border: 1px solid var(--border,#e2e8f0);
      border-radius: 9px;
      font-size: 12px;
    }

    .wtp-check-note {
      font-size: 11px;
      color: var(--muted,#64748b);
      padding: 8px 10px;
      background: var(--surface,#f8fafc);
      border-radius: 8px;
      margin: 8px 0;
    }

    @media(max-width:900px) {
      .wtp-grid,
      .wtp-textgrid {
        grid-template-columns: repeat(2,minmax(0,1fr));
      }
    }

    @media(max-width:560px) {
      .wtp-grid,
      .wtp-textgrid,
      .wtp-threshold {
        grid-template-columns: minmax(0,1fr);
      }

      .wtp-chart {
        height: 240px;
      }

      .wtp-table {
        font-size: 10px;
      }

      .wtp-table td,
      .wtp-table th {
        padding: 6px 3px;
      }
    }
  </style>

  <div class="section-head">
    <div>
      <h2>WTP Monitoring</h2>
      <p>Monitoring arus, suhu, filtrasi, RO, kualitas air, dan level tandon.</p>
    </div>
    <span class="tag">LIVE MONITORING</span>
  </div>

  <section class="wtp-section">
    <h3>Ringkasan Parameter WTP</h3>
    <p style="color:var(--muted);font-size:11px">
      Parameter dikelompokkan agar ringkas dan mudah dibaca.
    </p>
    <div class="wtp-grid" id="wtpGroups"></div>
  </section>

  <section class="wtp-section">
    <div class="panel-head">
      <div>
        <h3>Parameter Trend</h3>
        <p>Tren satu sistem WTP berdasarkan periode dan kategori.</p>
      </div>
    </div>

    <div class="wtp-toolbar">
      <label>
        Kategori
        <select id="wtpCategory">
          ${NUMERIC_GROUPS.map(g =>
            `<option value="${g.id}">${g.label}</option>`
          ).join('')}
        </select>
      </label>

      <label>
        Parameter
        <select id="wtpField"></select>
      </label>
    </div>

    <div class="wtp-chart">
      <canvas id="wtpTrend"></canvas>
      <div class="chart-empty" id="wtpTrendEmpty">
        Belum ada data tren pada periode ini.
      </div>
    </div>
  </section>

  <section class="wtp-section">
    <div class="panel-head">
      <div>
        <h3>Perbandingan Waktu Operasional</h3>
        <p>Durasi berdasarkan perubahan status WTP Running dan Not Running.</p>
      </div>
    </div>

    <div class="wtp-chart">
      <canvas id="wtpOperation"></canvas>
      <div class="chart-empty" id="wtpOperationEmpty">
        Belum ada data status operasional.
      </div>
    </div>

    <div class="wtp-op-summary" id="wtpOperationSummary"></div>
  </section>

  <section class="wtp-section">
    <div class="panel-head">
      <div>
        <h3>Operational Indicator</h3>
        <p>Aktivitas terakhir, tanggal, shift, PIC, dan kondisi proses.</p>
      </div>
    </div>

    <div id="wtpLatestUpdate" class="wtp-check-note"></div>
    <div class="wtp-textgrid" id="wtpIndicators"></div>
  </section>

  <section class="wtp-section">
    <div class="panel-head">
      <div>
        <h3>Equipment Threshold & Condition</h3>
        <p>Status parameter numerik berdasarkan data terakhir yang memiliki nilai dan master_batas.</p>
      </div>
    </div>

    <div class="wtp-threshold" id="wtpThreshold"></div>
  </section>
  `;

  document.getElementById('wtpCategory').value = selectedGroup;

  populateFieldSelect();

  document.getElementById('wtpCategory').onchange = e => {
    selectedGroup = e.target.value;
    populateFieldSelect();
    drawTrend();
  };

  document.getElementById('wtpField').onchange = e => {
    selectedField = e.target.value;
    drawTrend();
  };
}

function populateFieldSelect() {
  const g =
    NUMERIC_GROUPS.find(x => x.id === selectedGroup) ||
    NUMERIC_GROUPS[0];

  const el = document.getElementById('wtpField');

  el.innerHTML = g.fields.map(([f, n]) =>
    `<option value="${f}">${n}</option>`
  ).join('');

  if (!g.fields.some(x => x[0] === selectedField)) {
    selectedField = g.fields[0][0];
  }

  el.value = selectedField;
}

function renderGroups() {
  const el = document.getElementById('wtpGroups');

  el.innerHTML = NUMERIC_GROUPS.map(g => `
    <article class="wtp-group">
      <h4>${g.label}</h4>

      ${g.fields.map(([f, n, u]) => {
        const r = latestValue(f);
        const v = r?.[f];

        return `
          <div class="wtp-metric">
            <span>${esc(n)}</span>
            <strong>
              ${v == null ? '—' : num(v)} ${esc(u)}
            </strong>
          </div>
        `;
      }).join('')}
    </article>
  `).join('');
}

function drawTrend() {
  if (trendChart) {
    trendChart.destroy();
    trendChart = null;
  }

  const field =
    document.getElementById('wtpField')?.value ||
    selectedField;

  const list = rows
    .filter(r =>
      r[field] !== null &&
      r[field] !== undefined &&
      r[field] !== '' &&
      Number.isFinite(Number(r[field]))
    )
    .map(r => ({
      t: dt(r),
      v: Number(r[field])
    }))
    .filter(x => x.t)
    .sort((a, b) => a.t - b.t);

  const empty = document.getElementById('wtpTrendEmpty');

  if (!list.length || !window.Chart) {
    empty.style.display = 'grid';
    return;
  }

  empty.style.display = 'none';

  trendChart = new Chart(
    document.getElementById('wtpTrend'),
    {
      type: 'line',
      data: {
        labels: list.map(x =>
          x.t.toLocaleString('id-ID', {
            day: '2-digit',
            month: '2-digit',
            hour: '2-digit',
            minute: '2-digit'
          })
        ),

        datasets: [{
          label:
            NUMERIC_GROUPS
              .flatMap(g => g.fields)
              .find(x => x[0] === field)?.[1] || field,

          data: list.map(x => x.v),
          borderColor: '#2563eb',
          backgroundColor: 'rgba(37,99,235,.12)',
          borderWidth: 2,
          pointRadius: list.length > 80 ? 0 : 2,
          pointHoverRadius: 4,
          tension: 0.25,
          fill: false,
          spanGaps: true
        }]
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
              maxTicksLimit: 8,
              maxRotation: 0,
              autoSkip: true
            },
            title: {
              display: true,
              text: 'Waktu'
            }
          },

          y: {
            beginAtZero: false
          }
        }
      }
    }
  );
}

function operationDurations() {
  const list = rows
    .map(r => ({
      r,
      t: dt(r)
    }))
    .filter(x =>
      x.t &&
      String(x.r.status_wtp || '').trim()
    )
    .sort((a, b) => a.t - b.t);

  let running = 0;
  let notRunning = 0;

  for (let i = 0; i < list.length - 1; i++) {
    const mins = Math.max(
      0,
      (list[i + 1].t - list[i].t) / 60000
    );

    const s = String(
      list[i].r.status_wtp
    ).trim().toLowerCase();

    if (s === 'running') {
      running += mins;
    } else if (s === 'not running') {
      notRunning += mins;
    }
  }

  return {
    running,
    notRunning,
    count: list.length
  };
}

function drawOperation() {
  if (operationChart) {
    operationChart.destroy();
    operationChart = null;
  }

  const s = operationDurations();

  const empty =
    document.getElementById('wtpOperationEmpty');

  if (!s.count || !window.Chart) {
    empty.style.display = 'grid';

    document.getElementById(
      'wtpOperationSummary'
    ).innerHTML = '';

    return;
  }

  empty.style.display = 'none';

  operationChart = new Chart(
    document.getElementById('wtpOperation'),
    {
      type: 'bar',

      data: {
        labels: ['WTP'],

        datasets: [
          {
            label: 'Running (jam)',
            data: [s.running / 60],
            backgroundColor: '#16a34a',
            stack: 'time'
          },
          {
            label: 'Not Running (jam)',
            data: [s.notRunning / 60],
            backgroundColor: '#94a3b8',
            stack: 'time'
          }
        ]
      },

      options: {
        responsive: true,
        maintainAspectRatio: false,

        plugins: {
          legend: {
            position: 'bottom'
          }
        },

        scales: {
          x: {
            stacked: true
          },

          y: {
            stacked: true,
            beginAtZero: true,
            title: {
              display: true,
              text: 'Jam'
            }
          }
        }
      }
    }
  );

  document.getElementById(
    'wtpOperationSummary'
  ).innerHTML = `
    <div class="wtp-op-box">
      <b>RUNNING</b><br>
      ${num(s.running / 60)} jam
    </div>

    <div class="wtp-op-box">
      <b>NOT RUNNING</b><br>
      ${num(s.notRunning / 60)} jam
    </div>
  `;
}

function fmtDateTime(r) {
  const d = dt(r);

  return d
    ? d.toLocaleString('id-ID', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      })
    : 'Waktu tidak tersedia';
}

function latestActivity(field, predicate = () => true) {
  return rows.find(r =>
    r[field] !== null &&
    r[field] !== undefined &&
    String(r[field]).trim() !== '' &&
    predicate(r[field], r)
  ) || null;
}

function picLine(r) {
  if (!r) return 'PIC: —';

  return `Shift ${r.shift ?? '—'} · PIC ${r.pic || '—'}`;
}

function renderIndicators() {
  const latestRecord = rows[0] || null;

  const updateEl =
    document.getElementById('wtpLatestUpdate');

  if (updateEl) {
    updateEl.innerHTML = latestRecord
      ? `
        <strong>Update data terakhir:</strong>
        ${esc(fmtDateTime(latestRecord))}
        · Shift ${esc(latestRecord.shift ?? '—')}
        · PIC ${esc(latestRecord.pic || '—')}
      `
      : 'Belum ada data WTP.';
  }

  const specs = [
    {
      title: 'Backwash MMF',
      field: 'backwash_mmf',
      find: v =>
        /sudah|selesai|dilakukan|backwash/i.test(String(v)),
      detail: r => String(r.backwash_mmf)
    },

    {
      title: 'Air Backwash Before & After',
      field: 'air_backwash_before',
      find: (v, r) =>
        String(v ?? '').trim() !== '' &&
        String(r.air_backwash_after ?? '').trim() !== '',
      detail: r =>
        `${r.air_backwash_before} → ${r.air_backwash_after}`
    },

    {
      title: 'Regenerasi Softener',
      field: 'regenerasi_softener',
      find: v =>
        /sudah|selesai|dilakukan|regenerasi/i.test(String(v)),
      detail: r => String(r.regenerasi_softener)
    },

    {
      title: 'CIP Membran',
      field: 'cip',

      find: v =>
        String(v ?? '').trim() !== '',

      detail: r => {
        const pressureRecord =
          r.ro_pressure_kgcm2 !== null &&
          r.ro_pressure_kgcm2 !== undefined &&
          r.ro_pressure_kgcm2 !== ''
            ? r
            : latestValue('ro_pressure_kgcm2');

        const pressure =
          pressureRecord?.ro_pressure_kgcm2;

        return `
          ${r.cip} · Tekanan RO
          ${pressure == null
            ? '—'
            : num(pressure) + ' kg/cm²'}
        `;
      }
    }
  ];

  const cards = specs.map(s => {
    const r = latestActivity(s.field, s.find);

    const value = r
      ? s.detail(r)
      : 'Belum ada aktivitas tercatat';

    const state = r ? 'normal' : 'unknown';

    return `
      <article class="wtp-indicator">
        <h4>${esc(s.title)}</h4>

        <p>${esc(value)}</p>

        <span class="wtp-pill ${statusClass(state)}">
          ${
            r
              ? (
                  s.title === 'CIP Membran'
                    ? 'Update tercatat'
                    : 'Aktivitas tercatat'
                )
              : 'Belum ada catatan aktivitas'
          }
        </span>

        <div style="font-size:10px;color:var(--muted);margin-top:6px">
          ${
            r
              ? `${esc(fmtDateTime(r))}<br>${esc(picLine(r))}`
              : 'Perlu verifikasi jadwal/kebutuhan'
          }
        </div>
      </article>
    `;
  }).join('');

  const latest = rows[0] || null;

  const monitoring = `
    <article class="wtp-indicator">
      <h4>Monitoring WTP Terakhir</h4>

      <p>
        ${latest
          ? esc(latest.status_wtp || 'Status tidak diisi')
          : 'Belum ada data'}
      </p>

      <span class="wtp-pill ${latest ? 'normal' : ''}">
        ${latest ? 'Data tercatat' : 'Belum ada laporan'}
      </span>

      <div style="font-size:10px;color:var(--muted);margin-top:6px">
        ${
          latest
            ? `${esc(fmtDateTime(latest))}<br>${esc(picLine(latest))}`
            : '—'
        }
      </div>
    </article>
  `;

  document.getElementById(
    'wtpIndicators'
  ).innerHTML = monitoring + cards;
}

function renderThreshold() {
  const el = document.getElementById('wtpThreshold');

  el.innerHTML = NUMERIC_GROUPS.map(g => `
    <article class="wtp-group">
      <h4>${g.label}</h4>

      <div style="overflow:hidden">
        <table class="wtp-table">
          <thead>
            <tr>
              <th>Parameter</th>
              <th>Nilai</th>
              <th>Update Terakhir</th>
              <th>Status</th>
            </tr>
          </thead>

          <tbody>
            ${g.fields.map(([f, n, u]) => {
              const rec = latestValue(f);
              const v = rec?.[f];
              const s = evaluate(f, v);

              return `
                <tr>
                  <td>${esc(n)}</td>

                  <td>
                    ${v == null
                      ? '—'
                      : `${num(v)} ${esc(u)}`}
                  </td>

                  <td>
                    ${rec ? esc(fmtDateTime(rec)) : '—'}
                  </td>

                  <td>
                    <span class="wtp-pill ${statusClass(s)}">
                      ${statusLabel(s)}
                    </span>
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    </article>
  `).join('');
}

async function refresh_wtp(getPeriod) {
  try {
    period =
      typeof getPeriod === 'function'
        ? getPeriod()
        : getPeriod || {};

    const db = getClient();

    let q = db
      .from(TABLE)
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
        (dt(b)?.getTime() || 0) -
        (dt(a)?.getTime() || 0)
      );

    limits = lim || [];

    renderShell();
    renderGroups();
    drawTrend();
    drawOperation();
    renderIndicators();
    renderThreshold();

  } catch (e) {
    const root = document.getElementById('pageView');

    if (root) {
      root.innerHTML = `
        <section class="card panel">
          <h3>Gagal memuat WTP</h3>
          <p>${esc(e?.message || e)}</p>
        </section>
      `;
    }

    console.error(e);
  }
}

// Named export untuk app.js
export { refresh_wtp };

// Default export untuk kompatibilitas
export default refresh_wtp;
