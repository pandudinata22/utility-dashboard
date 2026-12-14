
import { getClient, fetchMasterLimits } from '../services/supabase-client.js';

const CFG = {
  table: 'lvmdp',
  title: 'LVMDP & TRANSFORMER',
  desc: 'Monitoring beban feeder, tegangan, arus, power factor, dan kondisi transformer.',
  panels: [
    {
      id: 'l147', title: 'LVMDP 147',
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
      id: 'l197', title: 'LVMDP 197',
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
      id: 'l555', title: 'LVMDP 555',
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
      id: 't630', title: 'TRANSFORMER 630',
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
      id: 't2000', title: 'TRANSFORMER 2000',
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

const ALL_PARAMS = CFG.panels.flatMap(x => x.params);
const ALL_TEXTS = CFG.panels.flatMap(x => x.texts);

let rows = [], limits = [], period = {}, trendChart = null;
let trendField = ALL_PARAMS[0]?.[0] || '';
let trendGroup = 'ALL';

const fmt = v => Number(v).toLocaleString('id-ID', {
  maximumFractionDigits: 2
});

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
}[c]));

const dateOf = r => {
  const raw = r?.waktu_submit ||
    (r?.tanggal && r?.jam ? `${r.tanggal}T${r.jam}` : null);

  if (!raw) return null;

  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? null : d;
};

const formatDate = r => {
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
};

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
    if (r.crit_threshold != null && n > Number(r.crit_threshold)) {
      return 'critical';
    }

    if (r.warn_threshold != null && n > Number(r.warn_threshold)) {
      return 'warning';
    }

    return 'normal';
  }

  if (direction === 'LOW') {
    if (r.crit_threshold != null && n < Number(r.crit_threshold)) {
      return 'critical';
    }

    if (r.warn_threshold != null && n < Number(r.warn_threshold)) {
      return 'warning';
    }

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

// Mengambil satu record update untuk setiap equipment.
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

// Mengambil nilai terakhir yang tidak NULL per parameter.
function latestValue(field) {
  return rows.find(r =>
    r[field] !== null &&
    r[field] !== undefined &&
    r[field] !== ''
  ) || null;
}

// Satu informasi waktu, shift, dan PIC di header kartu.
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

    .um-metric .um-unit {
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

    .um-section {
      margin-top: 14px;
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

      .um-metrics {
        grid-template-columns: repeat(2,minmax(0,1fr));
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
        <select id="umGroup">
          <option value="ALL">Semua Equipment</option>
          ${CFG.panels.map(g =>
            `<option value="${g.id}">${g.title}</option>`
          ).join('')}
        </select>
      </label>

      <label>
        Parameter
        <select id="umField"></select>
      </label>
    </div>

    <div class="um-chart">
      <canvas id="umTrend"></canvas>
      <div class="chart-empty" id="umTrendEmpty">
        Belum ada data historis.
      </div>
    </div>
  </section>

  <section class="um-panel um-section">
    <h3>Operational Condition</h3>
    <p style="font-size:11px;color:var(--muted);margin:5px 0 12px">
      Kondisi terakhir berdasarkan pencatatan balance, level oli, dan kebocoran.
    </p>
    <div class="um-condition" id="umConditions"></div>
  </section>
  `;

  const groupSelect = document.getElementById('umGroup');

  groupSelect.value = trendGroup;

  groupSelect.onchange = e => {
    trendGroup = e.target.value;
    populateTrendFields();
    drawTrend();
  };

  populateTrendFields();

  document.getElementById('umField').onchange = e => {
    trendField = e.target.value;
    drawTrend();
  };

  drawPanels();
  drawTrend();
  drawConditions();
}

function populateTrendFields() {
  const group = CFG.panels.find(g => g.id === trendGroup);
  const fields = group ? group.params : ALL_PARAMS;
  const select = document.getElementById('umField');

  select.innerHTML = fields.map(([f, n]) =>
    `<option value="${f}">${esc(n)}</option>`
  ).join('');

  if (!fields.some(x => x[0] === trendField)) {
    trendField = fields[0]?.[0] || ALL_PARAMS[0][0];
  }

  select.value = trendField;
}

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

      ${group.texts.length ? `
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
      ` : ''}

    </article>
  `).join('');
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
      r[trendField] !== ''
    )
    .slice()
    .sort((a, b) =>
      (dateOf(a)?.getTime() || 0) -
      (dateOf(b)?.getTime() || 0)
    );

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
        labels: list.map(r => {
          const d = dateOf(r);

          return d
            ? d.toLocaleString('id-ID', {
                day: '2-digit',
                month: '2-digit',
                hour: '2-digit',
                minute: '2-digit'
              })
            : `${r.tanggal || ''} ${String(r.jam || '').slice(0,5)}`;
        }),

        datasets: [{
          label: ALL_PARAMS.find(x =>
            x[0] === trendField
          )?.[1] || trendField,

          data: list.map(r => Number(r[trendField])),

          borderColor: '#2563eb',
          backgroundColor: 'rgba(37,99,235,.12)',
          fill: false,
          tension: .25,
          spanGaps: true,
          pointRadius: list.length > 80 ? 0 : 2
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
            position: 'bottom'
          }
        },

        scales: {
          x: {
            ticks: {
              maxTicksLimit: 8,
              maxRotation: 0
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

function conditionState(field, value) {
  const v = String(value ?? '').trim().toLowerCase();

  if (!v) return ['Belum ada data', ''];

  if (field.endsWith('_bocor')) {
    if (/tidak ada|tidak bocor|normal|aman|baik|no leak/.test(v)) {
      return ['Normal', 'normal'];
    }

    if (/ada|bocor|leak/.test(v)) {
      return ['Perlu perhatian', 'warning'];
    }
  }

  if (
    field.endsWith('_balance_v') ||
    field.endsWith('_balance_a')
  ) {
    if (/ya|seimbang|balance|normal|baik/.test(v)) {
      return ['Tercatat: ' + value, ''];
    }

    if (/tidak|unbalance|tidak seimbang/.test(v)) {
      return ['Perlu verifikasi: ' + value, 'warning'];
    }
  }

  if (field.endsWith('_level_oli')) {
    return ['Tercatat: ' + value, ''];
  }

  return ['Tercatat: ' + value, ''];
}

function drawConditions() {
  const el = document.getElementById('umConditions');

  el.innerHTML = `
    <div class="um-textgrid">
      ${ALL_TEXTS.map(([field, label]) => {
        const rec = latestValue(field);
        const value = rec?.[field];
        const [state, cls] = conditionState(field, value);

        return `
          <div class="um-text">
            <b>${esc(label)}</b>

            <div style="margin-top:5px">
              ${esc(state)}
            </div>

            <span class="um-pill ${cls}">
              ${
                value == null
                  ? 'Belum ada data'
                  : cls === 'normal'
                    ? 'Normal'
                    : cls === 'warning'
                      ? 'Perlu perhatian'
                      : 'Tercatat'
              }
            </span>
          </div>
        `;
      }).join('')}
    </div>
  `;
}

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
