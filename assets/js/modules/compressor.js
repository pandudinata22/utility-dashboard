
import { getClient, fetchMasterLimits } from '../services/supabase-client.js';

const UNITS = ['GD4', 'GD6', 'GD7.1', 'GD7.2'];

const UNIT_DATABASE_NAMES = {
  GD4: 'Air Compressor 04 GD.4',
  GD6: 'Air Compressor 01 GD.6',
  'GD7.1': 'Air Compressor 02 GD.7',
  'GD7.2': 'Air Compressor 03 GD.7'
};

const PARAMS = [
  ['tekanan_sistem_bar', 'System Pressure', 'bar'],
  ['suhu_motor_c', 'Motor Temp', '°C'],
  ['flow_nm3_jam', 'Flow Rate', 'Nm³/jam'],
  ['suhu_oli_c', 'Oil Temp', '°C']
];

const TEXT_FIELDS = [
  ['indikator_suhu_oli', 'Indikator Suhu Oli'],
  ['bunyi_abnormal', 'Bunyi Abnormal'],
  ['bocor_oli', 'Kebocoran Oli'],
  ['alarm', 'Alarm'],
  ['indikator_humidity_temp', 'Humidity & Temperature']
];

let rows = [];
let limits = [];
let period = {};

let trendUnit = 'ALL';
let trendField = PARAMS[0][0];
let inspectionUnit = 'ALL';
let inspectionField = TEXT_FIELDS[0][0];

let trendChart = null;
let inspectionChart = null;
let runtimeChart = null;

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

const parseRange = v => {
  if (typeof v === 'string') {
    try {
      v = JSON.parse(v);
    } catch {
      return null;
    }
  }
  return v && typeof v === 'object' ? v : null;
};

function evaluate(v, rule) {
  if (v == null || v === '' || !rule) return 'unknown';

  const n = Number(v);
  if (!Number.isFinite(n)) return 'unknown';

  const d = String(rule.arah_alarm || '').toUpperCase();

  if (d === 'HIGH') {
    const w = Number(rule.warn_threshold);
    const c = Number(rule.crit_threshold);

    if (
      rule.warn_threshold == null ||
      !Number.isFinite(w) ||
      (rule.crit_threshold != null && (!Number.isFinite(c) || c < w))
    ) return 'unknown';

    return rule.crit_threshold != null && n > c
      ? 'critical'
      : n > w
        ? 'warning'
        : 'normal';
  }

  if (d === 'LOW') {
    const w = Number(rule.warn_threshold);
    const c = Number(rule.crit_threshold);

    if (
      rule.warn_threshold == null ||
      !Number.isFinite(w) ||
      (rule.crit_threshold != null && (!Number.isFinite(c) || c > w))
    ) return 'unknown';

    return rule.crit_threshold != null && n < c
      ? 'critical'
      : n < w
        ? 'warning'
        : 'normal';
  }

  if (d === 'RANGE') {
    const r = parseRange(rule.range_threshold);
    if (!r) return 'unknown';

    const [cl, wl, wh, ch] = [
      r.crit_low,
      r.warn_low,
      r.warn_high,
      r.crit_high
    ].map(Number);

    if (
      ![cl, wl, wh, ch].every(Number.isFinite) ||
      !(cl <= wl && wl < wh && wh <= ch)
    ) return 'unknown';

    return n < cl || n > ch
      ? 'critical'
      : n < wl || n > wh
        ? 'warning'
        : 'normal';
  }

  return 'unknown';
}

function labelStatus(s) {
  return ({
    normal: 'Normal',
    warning: 'Warning',
    critical: 'Critical',
    unknown: 'No Data'
  })[s] || 'No Data';
}

function unitRows(unit) {
  if (unit === 'ALL') return rows;

  const dbName = UNIT_DATABASE_NAMES[unit];

  return rows.filter(r =>
    String(r.unit || '').trim() === dbName
  );
}

function latestValid(list, field) {
  return list.find(r =>
    r[field] !== null &&
    r[field] !== undefined &&
    r[field] !== ''
  ) || null;
}

function unitSummary(unit) {
  const list = unitRows(unit);
  const rules = limits.filter(r => r.modul === 'kompresor');
  const values = {};

  for (const [f] of PARAMS) {
    values[f] = latestValid(list, f);
  }

  const run = latestValid(list, 'running_hour');

  const states = PARAMS.map(([f]) => {
    const rec = values[f];
    const rule = rules.find(x => x.field === f);

    return rec && rule
      ? evaluate(rec[f], rule)
      : 'unknown';
  }).filter(x => x !== 'unknown');

  const health = states.includes('critical')
    ? 'critical'
    : states.includes('warning')
      ? 'warning'
      : states.length
        ? 'normal'
        : 'unknown';

  return { list, values, run, health };
}


function classifyInspection(field, value) {
  if (value == null || String(value).trim() === '') {
    return 'unknown';
  }

  const v = String(value).trim().toLowerCase();

  // Indikator dengan nilai Green dan Red
  if (
    field === 'indikator_suhu_oli' ||
    field === 'indikator_humidity_temp'
  ) {
    if (v === 'green') return 'good';
    if (v === 'red') return 'bad';
    return 'unknown';
  }

  // Indikator Bunyi Abnormal, Kebocoran Oli, dan Alarm
  const negativeField = [
    'bunyi_abnormal',
    'bocor_oli',
    'alarm'
  ].includes(field);

  const badWords =
    /(abnormal|bocor|leak|alarm|fault|error|rusak|high|overheat|panas berlebih|ada|yes|true|aktif|trip)/i;

  const goodWords =
    /(normal|baik|bagus|aman|ok|okay|tidak ada|tidak|no|false|clear|off|non.?aktif|tidak bocor)/i;

  if (negativeField) {
    if (goodWords.test(v)) return 'good';
    if (badWords.test(v)) return 'bad';
  } else {
    if (badWords.test(v)) return 'bad';
    if (goodWords.test(v)) return 'good';
  }

  return 'unknown';
}


  const v = String(value).trim().toLowerCase();

  const negativeField = [
    'bunyi_abnormal',
    'bocor_oli',
    'alarm'
  ].includes(field);

  const badWords =
    /(abnormal|bocor|leak|alarm|fault|error|rusak|high|overheat|panas berlebih|ada|yes|true|aktif|trip)/i;

  const goodWords =
    /(normal|baik|bagus|aman|ok|okay|tidak ada|tidak|no|false|clear|off|non.?aktif|tidak bocor)/i;

  if (negativeField) {
    if (goodWords.test(v)) return 'good';
    if (badWords.test(v)) return 'bad';
  } else {
    if (badWords.test(v)) return 'bad';
    if (goodWords.test(v)) return 'good';
  }

  return 'unknown';
}

function renderShell() {
  document.getElementById('pageView').innerHTML = `
    <style>
      .compressor-filter-row {
        display: flex;
        flex-wrap: wrap;
        gap: 12px;
        align-items: end;
        margin: 14px 0 18px;
      }

      .compressor-filter {
        display: flex;
        flex-direction: column;
        gap: 6px;
        min-width: 190px;
        flex: 1;
      }

      .compressor-filter label {
        font-size: 12px;
        font-weight: 600;
        color: var(--muted, #64748b);
      }

      .compressor-filter select {
        width: 100%;
        padding: 10px 12px;
        border: 1px solid var(--border, #dbe1e8);
        border-radius: 9px;
        background: var(--card, #fff);
        color: inherit;
        font: inherit;
      }

      .compressor-single-chart {
        height: 390px;
        min-height: 300px;
        position: relative;
        width: 100%;
      }

      .compressor-single-chart canvas {
        width: 100% !important;
        height: 100% !important;
      }

      .compressor-filter-card {
        margin-bottom: 18px;
      }

      .inspection-legend {
        display: flex;
        gap: 16px;
        flex-wrap: wrap;
        font-size: 12px;
        margin: 10px 0 0;
      }

      .inspection-legend span {
        display: inline-flex;
        align-items: center;
        gap: 6px;
      }

      .inspection-dot {
        width: 10px;
        height: 10px;
        border-radius: 50%;
        display: inline-block;
      }

      .inspection-dot.good {
        background: #16a34a;
      }

      .inspection-dot.bad {
        background: #dc2626;
      }

      .inspection-dot.unknown {
        background: #94a3b8;
      }

      .compressor-unit-grid {
        display: grid;
        grid-template-columns: repeat(
          auto-fit,
          minmax(210px, 1fr)
        );
        gap: 12px;
      }

      @media(max-width:640px) {
        .compressor-single-chart {
          height: 320px;
        }

        .compressor-filter {
          min-width: 140px;
        }
      }
    </style>

    <div class="section-head compressor-heading">
      <div>
        <h2>COMPRESSOR</h2>
        <p>Monitoring 4 compressor berdasarkan pembacaan terakhir yang valid dari database.</p>
      </div>
      <span class="tag">4 UNIT</span>
    </div>

    <section class="compressor-unit-grid" id="compressorUnitCards"></section>

    <section class="card panel compressor-trend-block compressor-filter-card">
      <div class="panel-head">
        <div>
          <h3>Parameter Trend</h3>
          <p>Grafik historis berdasarkan unit dan parameter yang dipilih.</p>
        </div>
      </div>

      <div class="compressor-filter-row">
        <div class="compressor-filter">
          <label for="trendUnitFilter">Filter Unit</label>
          <select id="trendUnitFilter">
            <option value="ALL">Semua</option>
            ${UNITS.map(u => `
              <option value="${u}">Comp ${u.replace('GD', '')}</option>
            `).join('')}
          </select>
        </div>

        <div class="compressor-filter">
          <label for="trendParamFilter">Filter Parameter</label>
          <select id="trendParamFilter">
            ${PARAMS.map(([f, n]) => `
              <option value="${f}">${n}</option>
            `).join('')}
          </select>
        </div>
      </div>

      <div class="compressor-single-chart">
        <canvas id="compressorTrendChart"></canvas>
        <div class="chart-empty" id="trendEmpty">
          Belum ada data historis.
        </div>
      </div>
    </section>

    <section class="card panel compressor-runtime">
      <div class="panel-head">
        <div>
          <h3>Perbandingan Waktu Operasional</h3>
          <p>Estimasi durasi RUNNING dan IDLE/OFF berdasarkan perubahan mode pada record monitoring dalam periode terpilih.</p>
        </div>
      </div>

      <div class="chart-wrap runtime-wrap">
        <canvas id="compressorRuntimeChart"></canvas>
        <div class="chart-empty" id="runtimeEmpty">
          Belum ada data mode yang cukup.
        </div>
      </div>

      <div class="runtime-summary" id="runtimeSummary"></div>
    </section>

    <section class="card panel compressor-text-status compressor-filter-card">
      <div class="panel-head">
        <div>
          <h3>Inspection & Alarm Indicator</h3>
          <p>Status hasil pencatatan inspeksi berdasarkan unit dan indikator yang dipilih.</p>
        </div>
      </div>

      <div class="compressor-filter-row">
        <div class="compressor-filter">
          <label for="inspectionUnitFilter">Filter Unit</label>
          <select id="inspectionUnitFilter">
            <option value="ALL">Semua</option>
            ${UNITS.map(u => `
              <option value="${u}">Comp ${u.replace('GD', '')}</option>
            `).join('')}
          </select>
        </div>

        <div class="compressor-filter">
          <label for="inspectionParamFilter">Filter Indikator</label>
          <select id="inspectionParamFilter">
            ${TEXT_FIELDS.map(([f, n]) => `
              <option value="${f}">${n}</option>
            `).join('')}
          </select>
        </div>
      </div>

      <div class="compressor-single-chart">
        <canvas id="compressorInspectionChart"></canvas>
        <div class="chart-empty" id="inspectionEmpty">
          Belum ada data inspeksi.
        </div>
      </div>

      <div class="inspection-legend">
        <span><i class="inspection-dot good"></i>Bagus / Normal</span>
        <span><i class="inspection-dot bad"></i>Jelek / Abnormal</span>
        <span><i class="inspection-dot unknown"></i>Kosong / Tidak dikenali</span>
      </div>
    </section>
  `;

  document.getElementById('trendUnitFilter').value = trendUnit;
  document.getElementById('trendParamFilter').value = trendField;
  document.getElementById('inspectionUnitFilter').value = inspectionUnit;
  document.getElementById('inspectionParamFilter').value = inspectionField;

  document.getElementById('trendUnitFilter')
    .addEventListener('change', e => {
      trendUnit = e.target.value;
      renderTrendChart();
    });

  document.getElementById('trendParamFilter')
    .addEventListener('change', e => {
      trendField = e.target.value;
      renderTrendChart();
    });

  document.getElementById('inspectionUnitFilter')
    .addEventListener('change', e => {
      inspectionUnit = e.target.value;
      renderInspectionChart();
    });

  document.getElementById('inspectionParamFilter')
    .addEventListener('change', e => {
      inspectionField = e.target.value;
      renderInspectionChart();
    });
}

function renderUnits() {
  const host = document.getElementById('compressorUnitCards');

  host.innerHTML = UNITS.map(u => {
    const s = unitSummary(u);
    const p = s.values.tekanan_sistem_bar;
    const f = s.values.flow_nm3_jam;
    const rh = s.run;

    return `
      <div class="compressor-unit-card">
        <div class="compressor-unit-head">
          <strong>${u}</strong>
          <span class="status ${s.health}">
            ${labelStatus(s.health)}
          </span>
        </div>

        <div class="compressor-unit-values">
          <div>
            <small>System Pressure</small>
            <b>${p ? fmt(p.tekanan_sistem_bar) : '—'} <i>bar</i></b>
          </div>

          <div>
            <small>Flow Rate</small>
            <b>${f ? fmt(f.flow_nm3_jam) : '—'} <i>Nm³/jam</i></b>
          </div>
        </div>

        <div class="compressor-running-card">
          <small>Running Hour Terakhir</small>
          <b>${rh ? `${fmt(rh.running_hour)} jam` : '—'}</b>
        </div>

        <small class="compressor-last-update">
          ${s.list[0]
            ? `Update ${esc(s.list[0].tanggal)} ${esc(String(s.list[0].jam || '').slice(0, 5))}`
            : 'Belum ada data unit'}
        </small>
      </div>
    `;
  }).join('');
}

function renderTrendChart() {
  if (trendChart) {
    trendChart.destroy();
    trendChart = null;
  }

  const [field, title, unit] =
    PARAMS.find(x => x[0] === trendField) || PARAMS[0];

  const selected = trendUnit === 'ALL'
    ? UNITS
    : [trendUnit];

  const series = selected.map(u => ({
    unit: u,
    data: unitRows(u)
      .filter(r => r[field] != null)
      .slice()
      .sort((a, b) =>
        new Date(a.waktu_submit) - new Date(b.waktu_submit)
      )
  }));

  const hasData = series.some(s => s.data.length);
  const empty = document.getElementById('trendEmpty');

  if (!hasData || !window.Chart) {
    empty.style.display = 'grid';
    return;
  }

  empty.style.display = 'none';

  const labels = [...new Set(
    series.flatMap(s =>
      s.data.map(r =>
        `${r.tanggal} ${String(r.jam || '').slice(0, 5)}`
      )
    )
  )].sort();

  const datasets = series.map(s => ({
    label: s.unit,
    data: labels.map(l => {
      const r = s.data.find(x =>
        `${x.tanggal} ${String(x.jam || '').slice(0, 5)}` === l
      );

      return r ? Number(r[field]) : null;
    }),
    spanGaps: true,
    tension: 0.28,
    pointRadius: 2,
    borderWidth: 2
  }));

  trendChart = new Chart(
    document.getElementById('compressorTrendChart'),
    {
      type: 'line',
      data: { labels, datasets },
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
          },
          title: {
            display: true,
            text: `${title} (${unit})`
          },
          tooltip: {
            callbacks: {
              label: c =>
                `${c.dataset.label}: ${fmt(c.parsed.y)} ${unit}`
            }
          }
        },
        scales: {
          x: {
            ticks: {
              maxTicksLimit: 10,
              maxRotation: 0
            }
          },
          y: {
            beginAtZero: false,
            title: {
              display: true,
              text: unit
            }
          }
        }
      }
    }
  );
}

function calcRuntime(list) {
  const sorted = list
    .filter(r => r.waktu_submit && r.mode)
    .slice()
    .sort((a, b) =>
      new Date(a.waktu_submit) - new Date(b.waktu_submit)
    );

  let run = 0;
  let idle = 0;

  for (let i = 0; i < sorted.length - 1; i++) {
    const hours = Math.max(
      0,
      (new Date(sorted[i + 1].waktu_submit) -
       new Date(sorted[i].waktu_submit)) / 36e5
    );

    if (!hours) continue;

    const mode = String(sorted[i].mode).toUpperCase();

    if (/RUN|ON|OPERASI|LOAD/.test(mode)) {
      run += hours;
    } else if (/IDLE|OFF|STOP|STANDBY/.test(mode)) {
      idle += hours;
    }
  }

  return { run, idle };
}

function renderRuntime() {
  const stats = UNITS.map(u => ({
    unit: u,
    ...calcRuntime(unitRows(u))
  }));

  const empty = document.getElementById('runtimeEmpty');

  if (!stats.some(x => x.run + x.idle > 0) || !window.Chart) {
    empty.style.display = 'grid';
    document.getElementById('runtimeSummary').innerHTML = '';
    return;
  }

  empty.style.display = 'none';

  if (runtimeChart) runtimeChart.destroy();

  runtimeChart = new Chart(
    document.getElementById('compressorRuntimeChart'),
    {
      type: 'bar',
      data: {
        labels: stats.map(x => x.unit),
        datasets: [
          {
            label: 'RUNNING (jam)',
            data: stats.map(x => +x.run.toFixed(2)),
            backgroundColor: '#16a34a',
            borderRadius: 6
          },
          {
            label: 'IDLE / OFF (jam)',
            data: stats.map(x => +x.idle.toFixed(2)),
            backgroundColor: '#94a3b8',
            borderRadius: 6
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
          x: { stacked: true },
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

  document.getElementById('runtimeSummary').innerHTML =
    stats.map(x => `
      <div>
        <b>${x.unit}</b>
        <span>RUNNING ${fmt(x.run)} jam</span>
        <span>IDLE/OFF ${fmt(x.idle)} jam</span>
      </div>
    `).join('');
}

function renderInspectionChart() {
  if (inspectionChart) {
    inspectionChart.destroy();
    inspectionChart = null;
  }

  const selected = inspectionUnit === 'ALL'
    ? UNITS
    : [inspectionUnit];

  const [field, title] =
    TEXT_FIELDS.find(x => x[0] === inspectionField) || TEXT_FIELDS[0];

  const counts = selected.map(u => {
    const list = unitRows(u);

    let good = 0;
    let bad = 0;
    let unknown = 0;

    for (const r of list) {
      const value = r[field];

      if (value == null || String(value).trim() === '') {
        continue;
      }

      const state = classifyInspection(field, value);

      if (state === 'good') good++;
      else if (state === 'bad') bad++;
      else unknown++;
    }

    return { unit: u, good, bad, unknown };
  });

  const hasData = counts.some(x =>
    x.good + x.bad + x.unknown > 0
  );

  const empty = document.getElementById('inspectionEmpty');

  if (!hasData || !window.Chart) {
    empty.style.display = 'grid';
    return;
  }

  empty.style.display = 'none';

  inspectionChart = new Chart(
    document.getElementById('compressorInspectionChart'),
    {
      type: 'bar',
      data: {
        labels: counts.map(x => x.unit),
        datasets: [
          {
            label: 'Bagus / Normal',
            data: counts.map(x => x.good),
            backgroundColor: '#16a34a',
            borderRadius: 5
          },
          {
            label: 'Jelek / Abnormal',
            data: counts.map(x => x.bad),
            backgroundColor: '#dc2626',
            borderRadius: 5
          },
          {
            label: 'Tidak dikenali',
            data: counts.map(x => x.unknown),
            backgroundColor: '#94a3b8',
            borderRadius: 5
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          title: {
            display: true,
            text: `${title} — jumlah record`
          },
          legend: {
            position: 'bottom'
          },
          tooltip: {
            mode: 'index',
            intersect: false
          }
        },
        scales: {
          x: {
            stacked: true
          },
          y: {
            stacked: true,
            beginAtZero: true,
            ticks: {
              precision: 0
            },
            title: {
              display: true,
              text: 'Jumlah record'
            }
          }
        }
      }
    }
  );
}

export async function refreshCompressor(getPeriod) {
  renderShell();

  const status = document.getElementById('databaseStatus');
  status.className = 'connection pending';
  status.textContent = 'Memuat Compressor…';

  try {
    period = getPeriod ? getPeriod() : {};

    const db = getClient();

    let q = db
      .from('kompresor')
      .select('*')
      .order('waktu_submit', { ascending: false })
      .limit(5000);

    if (period.from) q = q.gte('tanggal', period.from);
    if (period.to) q = q.lte('tanggal', period.to);

    const [{ data, error }, master] = await Promise.all([
      q,
      fetchMasterLimits()
    ]);

    if (error) {
      throw new Error(`Baca data kompresor: ${error.message}`);
    }

    rows = data || [];
    limits = master || [];

    renderUnits();
    renderTrendChart();
    renderRuntime();
    renderInspectionChart();

    status.className = 'connection connected';
    status.textContent = 'Supabase terhubung';

  } catch (err) {
    console.error('Compressor refresh failed:', err);

    status.className = 'connection error';
    status.textContent = `Gagal memuat Compressor: ${err.message}`;

    document.getElementById('pageView').insertAdjacentHTML(
      'beforeend',
      `<div class="note">${esc(err.message)}</div>`
    );
  }
}
