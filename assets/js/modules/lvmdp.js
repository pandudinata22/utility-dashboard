import { getClient, fetchMasterLimits } from '../services/supabase-client.js';

const TABLE = 'lvmdp';

const PANELS = [
  {
    id: '147',
    title: 'LVMDP 147',
    fields: [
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
    id: '197',
    title: 'LVMDP 197',
    fields: [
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
    id: '555',
    title: 'LVMDP 555',
    fields: [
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
  }
];

const TRANSFORMERS = [
  {
    id: '630',
    title: 'Trafo 630',
    fields: [
      ['t630_suhu_busbar_c', 'Suhu Busbar', '°C'],
      ['t630_suhu_oli_c', 'Suhu Oli', '°C']
    ],
    texts: [
      ['t630_level_oli', 'Level Oli'],
      ['t630_bocor', 'Kebocoran']
    ]
  },
  {
    id: '2000',
    title: 'Trafo 2000',
    fields: [
      ['t2000_suhu_busbar_c', 'Suhu Busbar', '°C'],
      ['t2000_suhu_oli_c', 'Suhu Oli', '°C']
    ],
    texts: [
      ['t2000_level_oli', 'Level Oli'],
      ['t2000_bocor', 'Kebocoran']
    ]
  }
];

const TREND_GROUPS = [
  { id: '147', label: 'LVMDP 147', fields: PANELS[0].fields },
  { id: '197', label: 'LVMDP 197', fields: PANELS[1].fields },
  { id: '555', label: 'LVMDP 555', fields: PANELS[2].fields },
  { id: '630', label: 'Trafo 630', fields: TRANSFORMERS[0].fields },
  { id: '2000', label: 'Trafo 2000', fields: TRANSFORMERS[1].fields }
];

let rows = [];
let limits = [];
let trendChart = null;
let inspectionChart = null;

let trendGroup = '147';
let trendField = 'l147_kva';
let inspectField = 'l147_balance_v';

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
}[c]));

const fmt = v => Number(v).toLocaleString('id-ID', {
  maximumFractionDigits: 2
});

const dateOf = r => {
  const d = new Date(
    r?.waktu_submit ||
    `${r?.tanggal || ''}T${r?.jam || '00:00:00'}`
  );

  return Number.isNaN(d.getTime()) ? null : d;
};

const dateText = r => {
  const d = dateOf(r);

  return d
    ? d.toLocaleString('id-ID', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      })
    : '—';
};

const latest = field =>
  rows.find(r =>
    r[field] !== null &&
    r[field] !== undefined &&
    r[field] !== ''
  ) || null;

const rule = field =>
  limits.find(x =>
    x.modul === 'lvmdp' &&
    x.field === field
  ) || null;

function evaluate(field, value) {
  const r = rule(field);

  if (
    value === null ||
    value === undefined ||
    value === '' ||
    !r
  ) return 'unknown';

  const n = Number(value);
  const dir = String(r.arah_alarm || '').toUpperCase();

  if (!Number.isFinite(n)) return 'unknown';

  const warn = r.warn_threshold == null
    ? null
    : Number(r.warn_threshold);

  const crit = r.crit_threshold == null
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
    ) return 'critical';

    if (
      (x.warn_low != null && n < Number(x.warn_low)) ||
      (x.warn_high != null && n > Number(x.warn_high))
    ) return 'warning';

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

const pill = s =>
  `<span class="lv-pill ${s === 'unknown' ? '' : s}">
    ${statusLabel(s)}
  </span>`;

function render() {
  const root = document.getElementById('pageView');

  root.innerHTML = `
  <style>
    .lv-section {
      background:var(--card,#fff);
      border:1px solid var(--border,#e2e8f0);
      border-radius:13px;
      padding:14px;
      margin-top:12px;
      min-width:0
    }

    .lv-card-grid {
      display:grid;
      grid-template-columns:repeat(3,minmax(0,1fr));
      gap:10px;
      margin-top:10px
    }

    .lv-card {
      border:1px solid var(--border,#e2e8f0);
      border-radius:11px;
      padding:12px;
      min-width:0;
      background:var(--card,#fff)
    }

    .lv-card h3 {
      font-size:14px;
      margin:0 0 9px
    }

    .lv-metrics {
      display:grid;
      grid-template-columns:repeat(2,minmax(0,1fr));
      gap:8px
    }

    .lv-metric {
      padding:8px;
      border-radius:8px;
      background:var(--surface,#f8fafc);
      min-width:0
    }

    .lv-metric small {
      display:block;
      color:var(--muted,#64748b);
      font-size:10px;
      margin-bottom:4px
    }

    .lv-metric strong {
      font-size:15px;
      overflow-wrap:anywhere
    }

    .lv-metric .lv-pill {
      display:inline-block;
      margin-top:5px
    }

    .lv-textline {
      font-size:11px;
      color:var(--muted,#64748b);
      margin-top:9px;
      padding-top:8px;
      border-top:1px solid var(--border,#e2e8f0);
      line-height:1.6
    }

    .lv-pill {
      display:inline-block;
      padding:3px 7px;
      border-radius:20px;
      font-size:10px;
      font-weight:600;
      background:#e2e8f0;
      color:#475569;
      white-space:nowrap
    }

    .lv-pill.normal {
      background:#dcfce7;
      color:#166534
    }

    .lv-pill.warning {
      background:#fef3c7;
      color:#92400e
    }

    .lv-pill.critical {
      background:#fee2e2;
      color:#991b1b
    }

    .lv-toolbar {
      display:flex;
      gap:10px;
      flex-wrap:wrap;
      margin:10px 0
    }

    .lv-toolbar label {
      display:flex;
      flex-direction:column;
      gap:5px;
      font-size:11px;
      color:var(--muted,#64748b);
      min-width:170px
    }

    .lv-toolbar select {
      padding:8px 10px;
      border:1px solid var(--border,#e2e8f0);
      border-radius:8px;
      background:var(--card,#fff);
      color:inherit
    }

    .lv-chart {
      height:285px;
      position:relative
    }

    .lv-chart canvas {
      width:100%!important;
      height:100%!important
    }

    .lv-condition-grid {
      display:grid;
      grid-template-columns:repeat(3,minmax(0,1fr));
      gap:9px;
      margin-top:10px
    }

    .lv-condition {
      border:1px solid var(--border,#e2e8f0);
      border-radius:9px;
      padding:10px;
      min-width:0
    }

    .lv-condition b {
      display:block;
      font-size:11px;
      margin-bottom:5px
    }

    .lv-condition p {
      font-size:12px;
      margin:0 0 5px;
      overflow-wrap:anywhere
    }

    .lv-muted {
      font-size:10px;
      color:var(--muted,#64748b)
    }

    .lv-table-wrap {
      overflow:hidden
    }

    .lv-table {
      width:100%;
      border-collapse:collapse;
      table-layout:fixed;
      font-size:11px
    }

    .lv-table th,
    .lv-table td {
      padding:7px 5px;
      text-align:left;
      border-bottom:1px solid var(--border,#e2e8f0);
      overflow-wrap:anywhere
    }

    .lv-table th {
      font-size:10px;
      color:var(--muted,#64748b);
      background:var(--surface,#f8fafc)
    }

    .lv-table th:nth-child(1) {width:31%}
    .lv-table th:nth-child(2) {width:17%}
    .lv-table th:nth-child(3) {width:30%}
    .lv-table th:nth-child(4) {width:22%}

    @media(max-width:850px) {
      .lv-card-grid {
        grid-template-columns:repeat(2,minmax(0,1fr))
      }

      .lv-condition-grid {
        grid-template-columns:repeat(2,minmax(0,1fr))
      }
    }

    @media(max-width:560px) {
      .lv-card-grid,
      .lv-condition-grid {
        grid-template-columns:minmax(0,1fr)
      }

      .lv-chart {
        height:240px
      }

      .lv-table {
        font-size:10px
      }

      .lv-table th,
      .lv-table td {
        padding:6px 3px
      }
    }
  </style>

  <div class="section-head">
    <div>
      <h2>LVMDP Monitoring</h2>
      <p>Monitoring parameter kelistrikan LVMDP dan kondisi transformer.</p>
    </div>
    <span class="tag">LIVE MONITORING</span>
  </div>

  <section class="lv-section">
    <h3>LVMDP & Transformer</h3>
    <p class="lv-muted">
      Nilai terakhir yang tersedia untuk setiap parameter, beserta statusnya.
    </p>

    <div class="lv-card-grid" id="lvPanelCards"></div>
    <div class="lv-card-grid" id="lvTransformerCards"></div>
  </section>

  <section class="lv-section">
    <h3>Parameter Trend</h3>

    <div class="lv-toolbar">
      <label>
        Kategori
        <select id="lvTrendGroup">
          ${TREND_GROUPS.map(g =>
            `<option value="${g.id}">${g.label}</option>`
          ).join('')}
        </select>
      </label>

      <label>
        Parameter
        <select id="lvTrendField"></select>
      </label>
    </div>

    <div class="lv-chart">
      <canvas id="lvTrend"></canvas>
      <div class="chart-empty" id="lvTrendEmpty">
        Belum ada data tren pada periode ini.
      </div>
    </div>
  </section>

  <section class="lv-section">
    <h3>Operational Condition</h3>
    <p class="lv-muted">
      Kondisi inspeksi berdasarkan catatan terakhir setiap indikator,
      termasuk waktu dan PIC.
    </p>

    <div id="lvLastUpdate" class="lv-muted" style="margin:9px 0"></div>
    <div class="lv-condition-grid" id="lvConditions"></div>

    <div class="lv-toolbar">
      <label>
        Indikator
        <select id="lvInspectField"></select>
      </label>
    </div>

    <div class="lv-chart">
      <canvas id="lvInspect"></canvas>
      <div class="chart-empty" id="lvInspectEmpty">
        Belum ada data inspeksi.
      </div>
    </div>
  </section>

  <section class="lv-section">
    <h3>Equipment Threshold & Condition</h3>
    <p class="lv-muted">
      Batas alarm diambil dari master_batas untuk modul lvmdp.
    </p>
    <div id="lvThreshold"></div>
  </section>
  `;

  document.getElementById('lvTrendGroup').value = trendGroup;

  fillTrendFields();

  document.getElementById('lvTrendGroup').onchange = e => {
    trendGroup = e.target.value;
    fillTrendFields();
    drawTrend();
  };

  document.getElementById('lvTrendField').onchange = e => {
    trendField = e.target.value;
    drawTrend();
  };

  fillInspectFields();

  drawCards();
  drawTrend();
  drawOperational();
  drawThreshold();
}

function fillTrendFields() {
  const group =
    TREND_GROUPS.find(g => g.id === trendGroup) ||
    TREND_GROUPS[0];

  const sel = document.getElementById('lvTrendField');

  sel.innerHTML = group.fields.map(([f,n,u]) =>
    `<option value="${f}">${n} (${u})</option>`
  ).join('');

  if (!group.fields.some(x => x[0] === trendField)) {
    trendField = group.fields[0][0];
  }

  sel.value = trendField;
}

function fillInspectFields() {
  const fields = [
    ...PANELS.flatMap(p => p.texts),
    ...TRANSFORMERS.flatMap(t => t.texts)
  ];

  const sel = document.getElementById('lvInspectField');

  sel.innerHTML = fields.map(([f,n]) =>
    `<option value="${f}">${n}</option>`
  ).join('');

  if (!fields.some(x => x[0] === inspectField)) {
    inspectField = fields[0][0];
  }

  sel.value = inspectField;

  sel.onchange = e => {
    inspectField = e.target.value;
    drawInspection();
  };
}

function metricHtml([field,label,unit]) {
  const rec = latest(field);
  const value = rec?.[field];
  const s = evaluate(field,value);

  return `
    <div class="lv-metric">
      <small>${esc(label)}</small>
      <strong>
        ${value == null ? '—' : fmt(value)}
        <span style="font-size:10px">${esc(unit)}</span>
      </strong>
      <br>
      ${pill(s)}
      <div class="lv-muted">
        ${rec ? esc(dateText(rec)) : 'Belum ada data'}
      </div>
    </div>
  `;
}

function textHtml([field,label]) {
  const rec = latest(field);
  const value = rec?.[field];

  return `
    <div class="lv-textline">
      <b>${esc(label)}:</b>
      ${value == null ? '—' : esc(value)}
      <span class="lv-muted">
        ${rec ? `· ${esc(dateText(rec))}` : ''}
      </span>
    </div>
  `;
}

function drawCards() {
  const renderGroup = g => `
    <article class="lv-card">
      <h3>${g.title}</h3>
      <div class="lv-metrics">
        ${g.fields.map(metricHtml).join('')}
      </div>
      ${g.texts.map(textHtml).join('')}
    </article>
  `;

  document.getElementById('lvPanelCards').innerHTML =
    PANELS.map(renderGroup).join('');

  document.getElementById('lvTransformerCards').innerHTML =
    TRANSFORMERS.map(renderGroup).join('');
}

function drawTrend() {
  if (trendChart) {
    trendChart.destroy();
    trendChart = null;
  }

  const list = rows
    .filter(r =>
      r[trendField] !== null &&
      r[trendField] !== undefined &&
      r[trendField] !== '' &&
      Number.isFinite(Number(r[trendField]))
    )
    .map(r => ({
      r,
      d: dateOf(r),
      v: Number(r[trendField])
    }))
    .filter(x => x.d)
    .sort((a,b) => a.d - b.d);

  const empty = document.getElementById('lvTrendEmpty');

  if (!list.length || !window.Chart) {
    empty.style.display = 'grid';
    return;
  }

  empty.style.display = 'none';

  const fieldInfo = TREND_GROUPS
    .flatMap(g => g.fields)
    .find(x => x[0] === trendField);

  trendChart = new Chart(
    document.getElementById('lvTrend'),
    {
      type: 'line',

      data: {
        labels: list.map(x =>
          x.d.toLocaleString('id-ID', {
            day: '2-digit',
            month: '2-digit',
            hour: '2-digit',
            minute: '2-digit'
          })
        ),

        datasets: [{
          label: fieldInfo?.[1] || trendField,
          data: list.map(x => x.v),
          borderColor: '#2563eb',
          backgroundColor: 'rgba(37,99,235,.10)',
          borderWidth: 2,
          pointRadius: list.length > 80 ? 0 : 2,
          tension: .25,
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
              maxTicksLimit: 9,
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

const textFields = [
  ...PANELS.flatMap(p => p.texts),
  ...TRANSFORMERS.flatMap(t => t.texts)
];

function textState(field,value) {
  if (value == null || String(value).trim() === '') {
    return 'unknown';
  }

  const v = String(value).trim().toLowerCase();

  if (field.endsWith('_bocor')) {
    return /tidak ada|tidak|no|normal|aman/.test(v)
      ? 'normal'
      : /ada|bocor|leak/.test(v)
        ? 'warning'
        : 'unknown';
  }

  return 'unknown';
}

function drawOperational() {
  const newest = rows[0];

  document.getElementById('lvLastUpdate').innerHTML = newest
    ? `
      <b>Update data terakhir:</b>
      ${esc(dateText(newest))}
      · Shift ${esc(newest.shift ?? '—')}
      · PIC ${esc(newest.pic || '—')}
    `
    : 'Belum ada data.';

  document.getElementById('lvConditions').innerHTML =
    textFields.map(([field,label]) => {
      const rec = latest(field);
      const value = rec?.[field];
      const s = textState(field,value);

      return `
        <article class="lv-condition">
          <b>${esc(label)}</b>
          <p>${value == null ? '—' : esc(value)}</p>
          ${
            s === 'unknown'
              ? '<span class="lv-pill">Tercatat</span>'
              : pill(s)
          }
          <div class="lv-muted" style="margin-top:6px">
            ${
              rec
                ? `${esc(dateText(rec))}<br>
                   Shift ${esc(rec.shift ?? '—')}
                   · PIC ${esc(rec.pic || '—')}`
                : 'Belum ada data'
            }
          </div>
        </article>
      `;
    }).join('');

  drawInspection();
}

function drawInspection() {
  if (inspectionChart) {
    inspectionChart.destroy();
    inspectionChart = null;
  }

  const recs = rows.filter(r =>
    r[inspectField] !== null &&
    r[inspectField] !== undefined &&
    String(r[inspectField]).trim() !== ''
  );

  const good = recs.filter(r =>
    textState(inspectField,r[inspectField]) === 'normal'
  ).length;

  const attention = recs.filter(r => {
    const s = textState(inspectField,r[inspectField]);
    return s === 'warning' || s === 'critical';
  }).length;

  const unknown = recs.length - good - attention;

  const empty = document.getElementById('lvInspectEmpty');

  if (!recs.length || !window.Chart) {
    empty.style.display = 'grid';
    return;
  }

  empty.style.display = 'none';

  inspectionChart = new Chart(
    document.getElementById('lvInspect'),
    {
      type: 'bar',

      data: {
        labels: [
          'Normal',
          'Perlu Perhatian',
          'Belum diklasifikasikan'
        ],

        datasets: [{
          label: 'Jumlah catatan',
          data: [good,attention,unknown],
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

function drawThreshold() {
  const groups = [
    {
      title: 'LVMDP 147',
      fields: PANELS[0].fields
    },
    {
      title: 'LVMDP 197',
      fields: PANELS[1].fields
    },
    {
      title: 'LVMDP 555',
      fields: PANELS[2].fields
    },
    {
      title: 'Trafo 630',
      fields: TRANSFORMERS[0].fields
    },
    {
      title: 'Trafo 2000',
      fields: TRANSFORMERS[1].fields
    }
  ];

  document.getElementById('lvThreshold').innerHTML =
    groups.map(g => `
      <div style="margin-top:12px">
        <h4 style="font-size:12px;margin:0 0 7px">
          ${g.title}
        </h4>

        <div class="lv-table-wrap">
          <table class="lv-table">
            <thead>
              <tr>
                <th>Parameter</th>
                <th>Nilai</th>
                <th>Update Terakhir</th>
                <th>Status</th>
              </tr>
            </thead>

            <tbody>
              ${g.fields.map(([field,label,unit]) => {
                const rec = latest(field);
                const value = rec?.[field];
                const s = evaluate(field,value);

                return `
                  <tr>
                    <td>${esc(label)}</td>
                    <td>
                      ${value == null ? '—' : `${fmt(value)} ${esc(unit)}`}
                    </td>
                    <td>${rec ? esc(dateText(rec)) : '—'}</td>
                    <td>${pill(s)}</td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `).join('');
}

export async function refresh_lvmdp(getPeriod) {
  try {
    const period = typeof getPeriod === 'function'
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

    const [res,lim] = await Promise.all([
      q,
      fetchMasterLimits()
    ]);

    if (res.error) throw res.error;

    rows = (res.data || [])
      .slice()
      .sort((a,b) =>
        (new Date(b.waktu_submit).getTime() || 0) -
        (new Date(a.waktu_submit).getTime() || 0)
      );

    limits = lim || [];

    render();

  } catch (e) {
    const root = document.getElementById('pageView');

    if (root) {
      root.innerHTML = `
        <section class="card panel">
          <h3>Gagal memuat LVMDP</h3>
          <p>${esc(e?.message || e)}</p>
        </section>
      `;
    }

    console.error(e);
  }
}
