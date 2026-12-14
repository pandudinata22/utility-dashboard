
import { getClient } from '../services/supabase-client.js';

const CFG = {
  table: 'kebersihan',
  picTable: 'master_pic',
  title: 'AREA CLEANLINESS',
  desc: 'Monitoring aktivitas kebersihan, performa PIC, dan kondisi setiap area.'
};

const COLORS = [
  '#2563eb',
  '#16a34a',
  '#f59e0b',
  '#9333ea',
  '#0891b2',
  '#e11d48',
  '#64748b',
  '#db2777'
];

const CHECKLIST = [
  ['lantai_bersih', 'Lantai Bersih'],
  ['tidak_ada_genangan', 'Tidak Ada Genangan'],
  ['tidak_ada_sarang_laba', 'Tidak Ada Sarang Laba-laba'],
  ['tidak_ada_berantakan', 'Tidak Ada Barang Berantakan']
];

let rows = [];
let masterPIC = [];
let period = {};
let trendChart = null;

const fmt = value =>
  Number(value).toLocaleString('id-ID', {
    maximumFractionDigits: 2
  });

const esc = value =>
  String(value ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[c]));

function hasValue(value) {
  return value !== null &&
    value !== undefined &&
    value !== '';
}

function dateOf(record) {
  const raw = record?.waktu_submit ||
    (
      record?.tanggal && record?.jam
        ? `${record.tanggal}T${record.jam}`
        : null
    );

  if (!raw) return null;

  const date = new Date(raw);

  return Number.isNaN(date.getTime()) ? null : date;
}

function dateText(record) {
  const date = dateOf(record);

  if (!date) return '—';

  return date.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function normalizeName(value) {
  return String(value ?? '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLocaleLowerCase('id-ID');
}

function scoreOf(record) {
  if (!hasValue(record.skor_pct)) return null;

  const value = Number(record.skor_pct);

  return Number.isFinite(value) ? value : null;
}

function average(values) {
  const valid = values.filter(value =>
    value !== null &&
    value !== undefined &&
    Number.isFinite(value)
  );

  if (!valid.length) return null;

  return valid.reduce((sum, value) => sum + value, 0) /
    valid.length;
}

function scoreCategory(score) {
  if (score === null) return 'Belum dinilai';
  if (score >= 90) return 'Excellent';
  if (score >= 80) return 'Good';
  if (score >= 70) return 'Fair';
  return 'Need Improvement';
}

function scoreClass(score) {
  if (score === null) return 'unknown';
  if (score >= 90) return 'excellent';
  if (score >= 80) return 'good';
  if (score >= 70) return 'fair';
  return 'poor';
}

// =====================================
// DATA ANALISIS PIC
// =====================================

function getPICAnalysis() {
  const activityMap = new Map();

  rows.forEach(record => {
    const name = String(record.pic || '').trim();

    if (!name) return;

    const key = normalizeName(name);

    if (!activityMap.has(key)) {
      activityMap.set(key, {
        name,
        count: 0,
        scores: [],
        locations: new Set(),
        records: []
      });
    }

    const item = activityMap.get(key);

    item.count += 1;
    item.records.push(record);

    const score = scoreOf(record);

    if (score !== null) {
      item.scores.push(score);
    }

    const location = String(record.lokasi || '').trim();

    if (location) {
      item.locations.add(location);
    }
  });

  const result = masterPIC.map(pic => {
    const key = normalizeName(pic.nama);
    const activity = activityMap.get(key);

    return {
      id: pic.id,
      name: pic.nama,
      active: pic.aktif,
      count: activity?.count || 0,
      avgScore: average(activity?.scores || []),
      locations: activity?.locations || new Set(),
      records: activity?.records || [],
      done: Boolean(activity?.count)
    };
  });

  return result.sort((a, b) => {
    if (b.count !== a.count) {
      return b.count - a.count;
    }

    return (b.avgScore ?? -1) - (a.avgScore ?? -1);
  });
}

// =====================================
// ANALISIS LOKASI
// =====================================

function getLocationAnalysis() {
  const map = new Map();

  rows.forEach(record => {
    const location = String(record.lokasi || '').trim();

    if (!location) return;

    if (!map.has(location)) {
      map.set(location, {
        name: location,
        count: 0,
        scores: [],
        pics: new Set()
      });
    }

    const item = map.get(location);

    item.count += 1;

    const score = scoreOf(record);

    if (score !== null) {
      item.scores.push(score);
    }

    if (record.pic) {
      item.pics.add(String(record.pic).trim());
    }
  });

  return [...map.values()]
    .map(item => ({
      ...item,
      avgScore: average(item.scores)
    }))
    .sort((a, b) => {
      if ((a.avgScore ?? -1) !== (b.avgScore ?? -1)) {
        return (a.avgScore ?? -1) - (b.avgScore ?? -1);
      }

      return b.count - a.count;
    });
}

// =====================================
// STATISTIK CHECKLIST
// =====================================

function classifyChecklist(value) {
  if (!hasValue(value)) return 'empty';

  const text = String(value).trim().toLowerCase();

  if (
    /tidak ada|good|baik|normal|aman|bersih|ya|ok|yes/.test(text)
  ) {
    return 'good';
  }

  if (
    /bad|buruk|kotor|genangan|sarang|berantakan|belum|tidak|no/.test(text)
  ) {
    return 'bad';
  }

  return 'unknown';
}

function getChecklistAnalysis() {
  return CHECKLIST.map(([field, label]) => {
    let good = 0;
    let bad = 0;
    let empty = 0;
    let unknown = 0;

    rows.forEach(record => {
      const result = classifyChecklist(record[field]);

      if (result === 'good') good++;
      else if (result === 'bad') bad++;
      else if (result === 'empty') empty++;
      else unknown++;
    });

    const assessed = good + bad;

    return {
      field,
      label,
      good,
      bad,
      empty,
      unknown,
      assessed,
      percentage: assessed
        ? (good / assessed) * 100
        : null
    };
  });
}

// =====================================
// KPI
// =====================================

function getKPI() {
  const scores = rows
    .map(scoreOf)
    .filter(value => value !== null);

  const avgScore = average(scores);

  const picAnalysis = getPICAnalysis();

  const donePIC = picAnalysis.filter(pic => pic.done).length;
  const missingPIC = picAnalysis.filter(pic => !pic.done).length;

  const locations = new Set(
    rows
      .map(record => String(record.lokasi || '').trim())
      .filter(Boolean)
  );

  return {
    avgScore,
    totalActivity: rows.length,
    activePIC: masterPIC.length,
    donePIC,
    missingPIC,
    totalLocation: locations.size
  };
}

// =====================================
// RENDER DASHBOARD
// =====================================

function render() {
  const pv = document.getElementById('pageView');

  pv.innerHTML = `
    <style>

      .cl-section {
        background: var(--card,#fff);
        border: 1px solid var(--border,#e2e8f0);
        border-radius: 13px;
        padding: 15px;
        margin-top: 14px;
      }

      .cl-grid {
        display: grid;
        grid-template-columns: repeat(4,minmax(0,1fr));
        gap: 12px;
        margin: 14px 0;
      }

      .cl-card {
        background: var(--card,#fff);
        border: 1px solid var(--border,#e2e8f0);
        border-radius: 12px;
        padding: 14px;
        min-width: 0;
      }

      .cl-card small {
        display: block;
        color: var(--muted,#64748b);
        font-size: 11px;
        margin-bottom: 8px;
      }

      .cl-card strong {
        font-size: 24px;
        overflow-wrap: anywhere;
      }

      .cl-muted {
        color: var(--muted,#64748b);
        font-size: 11px;
      }

      .cl-toolbar {
        display: flex;
        gap: 12px;
        flex-wrap: wrap;
        margin: 12px 0;
      }

      .cl-toolbar label {
        display: flex;
        flex-direction: column;
        gap: 5px;
        font-size: 12px;
        min-width: 180px;
      }

      .cl-toolbar select {
        padding: 9px;
        border: 1px solid var(--border,#e2e8f0);
        border-radius: 8px;
        background: var(--card,#fff);
        color: inherit;
      }

      .cl-chart {
        height: 280px;
        position: relative;
      }

      .cl-chart canvas {
        width: 100% !important;
        height: 100% !important;
      }

      .cl-table-wrap {
        width: 100%;
        overflow-x: auto;
      }

      .cl-table {
        width: 100%;
        border-collapse: collapse;
        font-size: 12px;
        min-width: 600px;
      }

      .cl-table th,
      .cl-table td {
        padding: 10px 9px;
        border-bottom: 1px solid var(--border,#e2e8f0);
        text-align: left;
        white-space: nowrap;
      }

      .cl-table th {
        color: var(--muted,#64748b);
        font-weight: 600;
        background: var(--surface-secondary,#f8fafc);
      }

      .cl-table td.num {
        text-align: center;
        font-variant-numeric: tabular-nums;
      }

      .cl-badge {
        display: inline-block;
        border-radius: 20px;
        padding: 4px 8px;
        font-size: 10px;
        font-weight: 600;
      }

      .cl-badge.excellent {
        color: #166534;
        background: #dcfce7;
      }

      .cl-badge.good {
        color: #1d4ed8;
        background: #dbeafe;
      }

      .cl-badge.fair {
        color: #92400e;
        background: #fef3c7;
      }

      .cl-badge.poor {
        color: #991b1b;
        background: #fee2e2;
      }

      .cl-badge.unknown {
        color: #475569;
        background: #e2e8f0;
      }

      .cl-badge.done {
        color: #166534;
        background: #dcfce7;
      }

      .cl-badge.missing {
        color: #991b1b;
        background: #fee2e2;
      }

      .cl-empty {
        padding: 18px;
        text-align: center;
        color: var(--muted,#64748b);
        font-size: 12px;
      }

      .cl-progress {
        width: 100%;
        height: 7px;
        background: var(--surface-secondary,#e2e8f0);
        border-radius: 10px;
        overflow: hidden;
        margin-top: 5px;
      }

      .cl-progress > div {
        height: 100%;
        border-radius: 10px;
        background: #16a34a;
      }

      .cl-heading {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 10px;
        flex-wrap: wrap;
      }

      .cl-heading h3 {
        margin: 0;
      }

      @media(max-width:850px) {
        .cl-grid {
          grid-template-columns: repeat(2,minmax(0,1fr));
        }
      }

      @media(max-width:480px) {
        .cl-grid {
          grid-template-columns: 1fr;
        }

        .cl-chart {
          height: 240px;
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

    <!-- KPI -->
    <section>
      <h3>Cleanliness Performance</h3>
      <div class="cl-grid" id="clKpis"></div>
    </section>

    <!-- TREND -->
    <section class="cl-section">
      <h3>Parameter Trend</h3>

      <div class="cl-toolbar">
        <label>
          Parameter
          <select id="clTrendField">
            <option value="skor_pct">Skor Kebersihan</option>
          </select>
        </label>
      </div>

      <div class="cl-chart">
        <canvas id="clTrend"></canvas>
        <div class="chart-empty" id="clTrendEmpty">
          Belum ada data skor.
        </div>
      </div>
    </section>

    <!-- PIC RANKING -->
    <section class="cl-section">
      <div class="cl-heading">
        <h3>PIC Performance Ranking</h3>
        <span class="cl-muted">Urutan berdasarkan aktivitas, kemudian rata-rata skor</span>
      </div>

      <div class="cl-table-wrap" style="margin-top:12px">
        <table class="cl-table">
          <thead>
            <tr>
              <th>Rank</th>
              <th>Nama PIC</th>
              <th>Aktivitas</th>
              <th>Jumlah Lokasi</th>
              <th>Rata-rata Skor</th>
              <th>Kategori</th>
            </tr>
          </thead>
          <tbody id="clPICRanking"></tbody>
        </table>
      </div>
    </section>

    <!-- PIC BELUM INSPEKSI -->
    <section class="cl-section">
      <div class="cl-heading">
        <h3>PIC Belum Melakukan Kebersihan</h3>
        <span class="cl-muted">Berdasarkan master PIC aktif</span>
      </div>

      <div class="cl-table-wrap" style="margin-top:12px">
        <table class="cl-table">
          <thead>
            <tr>
              <th>No.</th>
              <th>Nama PIC</th>
              <th>Status Periode</th>
            </tr>
          </thead>
          <tbody id="clMissingPIC"></tbody>
        </table>
      </div>
    </section>

    <!-- LOCATION PERFORMANCE -->
    <section class="cl-section">
      <div class="cl-heading">
        <h3>Location Performance</h3>
        <span class="cl-muted">Analisis berdasarkan lokasi yang tercatat</span>
      </div>

      <div class="cl-table-wrap" style="margin-top:12px">
        <table class="cl-table">
          <thead>
            <tr>
              <th>Lokasi</th>
              <th>Jumlah Aktivitas</th>
              <th>Jumlah PIC</th>
              <th>Rata-rata Skor</th>
              <th>Kategori</th>
            </tr>
          </thead>
          <tbody id="clLocationRanking"></tbody>
        </table>
      </div>
    </section>

    <!-- CHECKLIST -->
    <section class="cl-section">
      <h3>Cleaning Checklist Performance</h3>
      <p class="cl-muted">
        Persentase hasil checklist baik dari data yang dapat diklasifikasikan.
      </p>

      <div id="clChecklist" style="margin-top:14px"></div>
    </section>
  `;

  drawKpis();
  drawTrend();
  drawPICRanking();
  drawMissingPIC();
  drawLocationRanking();
  drawChecklist();
}

// =====================================
// RENDER KPI
// =====================================

function drawKpis() {
  const el = document.getElementById('clKpis');
  const kpi = getKPI();

  el.innerHTML = `
    <article class="cl-card">
      <small>Rata-rata Skor Kebersihan</small>
      <strong>
        ${kpi.avgScore === null ? '—' : fmt(kpi.avgScore) + '%'}
      </strong>
      <div class="cl-muted">Berdasarkan skor inspeksi</div>
    </article>

    <article class="cl-card">
      <small>Total Aktivitas Kebersihan</small>
      <strong>${fmt(kpi.totalActivity)}</strong>
      <div class="cl-muted">Jumlah catatan inspeksi</div>
    </article>

    <article class="cl-card">
      <small>PIC Sudah Inspeksi</small>
      <strong>${kpi.donePIC} / ${kpi.activePIC}</strong>
      <div class="cl-muted">
        ${kpi.activePIC
          ? fmt((kpi.donePIC / kpi.activePIC) * 100) + '% partisipasi'
          : 'Belum ada master PIC aktif'}
      </div>
    </article>

    <article class="cl-card">
      <small>PIC Belum Inspeksi</small>
      <strong>${kpi.missingPIC}</strong>
      <div class="cl-muted">Dari master PIC aktif</div>
    </article>

    <article class="cl-card">
      <small>Jumlah Lokasi Dibersihkan</small>
      <strong>${kpi.totalLocation}</strong>
      <div class="cl-muted">Lokasi unik pada periode</div>
    </article>
  `;
}

// =====================================
// TREND SKOR KEBERSIHAN
// =====================================

function drawTrend() {
  if (trendChart) {
    trendChart.destroy();
    trendChart = null;
  }

  const list = rows
    .filter(record =>
      dateOf(record) &&
      scoreOf(record) !== null
    )
    .slice()
    .sort((a, b) =>
      dateOf(a).getTime() - dateOf(b).getTime()
    );

  const empty = document.getElementById('clTrendEmpty');

  if (!list.length || !window.Chart) {
    empty.style.display = 'grid';
    return;
  }

  empty.style.display = 'none';

  trendChart = new Chart(
    document.getElementById('clTrend'),
    {
      type: 'line',

      data: {
        labels: list.map(record => dateText(record)),

        datasets: [{
          label: 'Skor Kebersihan',
          data: list.map(scoreOf),
          borderColor: '#2563eb',
          backgroundColor: 'rgba(37,99,235,.12)',
          borderWidth: 2,
          pointRadius: list.length > 80 ? 0 : 3,
          pointHoverRadius: 5,
          tension: 0.25,
          fill: true,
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
          },

          tooltip: {
            callbacks: {
              label: context =>
                `Skor: ${fmt(context.parsed.y)}%`
            }
          }
        },

        scales: {
          x: {
            ticks: {
              maxTicksLimit: 10,
              maxRotation: 0,
              autoSkip: true
            }
          },

          y: {
            min: 0,
            max: 100,
            title: {
              display: true,
              text: 'Skor (%)'
            }
          }
        }
      }
    }
  );
}

// =====================================
// RANKING PIC
// =====================================

function drawPICRanking() {
  const el = document.getElementById('clPICRanking');
  const list = getPICAnalysis();

  if (!list.length) {
    el.innerHTML = `
      <tr>
        <td colspan="6" class="cl-empty">
          Belum ada PIC aktif di master_pic.
        </td>
      </tr>
    `;
    return;
  }

  el.innerHTML = list.map((pic, index) => {
    const category = scoreCategory(pic.avgScore);
    const cls = scoreClass(pic.avgScore);

    return `
      <tr>
        <td class="num">${index + 1}</td>
        <td><strong>${esc(pic.name)}</strong></td>
        <td class="num">${pic.count}</td>
        <td class="num">${pic.locations.size}</td>
        <td class="num">
          ${pic.avgScore === null ? '—' : fmt(pic.avgScore) + '%'}
        </td>
        <td>
          <span class="cl-badge ${cls}">
            ${category}
          </span>
        </td>
      </tr>
    `;
  }).join('');
}

// =====================================
// PIC BELUM MELAKUKAN KEBERSIHAN
// =====================================

function drawMissingPIC() {
  const el = document.getElementById('clMissingPIC');

  const missing = getPICAnalysis()
    .filter(pic => !pic.done)
    .sort((a, b) => a.name.localeCompare(b.name, 'id'));

  if (!missing.length) {
    el.innerHTML = `
      <tr>
        <td colspan="3" class="cl-empty">
          Semua PIC aktif sudah memiliki catatan inspeksi pada periode ini.
        </td>
      </tr>
    `;
    return;
  }

  el.innerHTML = missing.map((pic, index) => `
    <tr>
      <td class="num">${index + 1}</td>
      <td><strong>${esc(pic.name)}</strong></td>
      <td>
        <span class="cl-badge missing">
          Belum Inspeksi
        </span>
      </td>
    </tr>
  `).join('');
}

// =====================================
// RANKING LOKASI
// =====================================

function drawLocationRanking() {
  const el = document.getElementById('clLocationRanking');
  const list = getLocationAnalysis();

  if (!list.length) {
    el.innerHTML = `
      <tr>
        <td colspan="5" class="cl-empty">
          Belum ada data lokasi pada periode ini.
        </td>
      </tr>
    `;
    return;
  }

  el.innerHTML = list.map(item => `
    <tr>
      <td><strong>${esc(item.name)}</strong></td>
      <td class="num">${item.count}</td>
      <td class="num">${item.pics.size}</td>
      <td class="num">
        ${item.avgScore === null ? '—' : fmt(item.avgScore) + '%'}
      </td>
      <td>
        <span class="cl-badge ${scoreClass(item.avgScore)}">
          ${scoreCategory(item.avgScore)}
        </span>
      </td>
    </tr>
  `).join('');
}

// =====================================
// CHECKLIST PERFORMANCE
// =====================================

function drawChecklist() {
  const el = document.getElementById('clChecklist');
  const list = getChecklistAnalysis();

  el.innerHTML = list.map(item => `
    <div style="margin-bottom:16px">

      <div style="
        display:flex;
        justify-content:space-between;
        gap:10px;
        font-size:12px;
        flex-wrap:wrap
      ">
        <strong>${esc(item.label)}</strong>

        <span>
          ${item.percentage === null
            ? 'Belum ada data'
            : fmt(item.percentage) + '% baik'}
        </span>
      </div>

      <div class="cl-progress">
        <div style="width:${item.percentage ?? 0}%"></div>
      </div>

      <div class="cl-muted" style="margin-top:5px">
        Baik: ${item.good}
        · Perlu perbaikan: ${item.bad}
        · Kosong: ${item.empty}
        · Tidak terklasifikasi: ${item.unknown}
      </div>

    </div>
  `).join('');
}

// =====================================
// REFRESH DATA SUPABASE
// =====================================

export async function refresh_cleanliness(getPeriod) {
  try {
    period = typeof getPeriod === 'function'
      ? getPeriod()
      : getPeriod || {};

    const db = getClient();

    // Data inspeksi kebersihan sesuai periode.
    let q = db
      .from(CFG.table)
      .select('*')
      .order('waktu_submit', { ascending: false })
      .limit(5000);

    if (period.from) {
      q = q.gte('tanggal', period.from);
    }

    if (period.to) {
      q = q.lte('tanggal', period.to);
    }

    // Ambil master PIC yang aktif.
    const picQuery = db
      .from(CFG.picTable)
      .select('id,nama,aktif')
      .eq('aktif', true)
      .order('nama', { ascending: true });

    const [inspectionResult, picResult] = await Promise.all([
      q,
      picQuery
    ]);

    if (inspectionResult.error) {
      throw inspectionResult.error;
    }

    if (picResult.error) {
      throw picResult.error;
    }

    rows = (inspectionResult.data || [])
      .slice()
      .sort((a, b) =>
        (dateOf(b)?.getTime() || 0) -
        (dateOf(a)?.getTime() || 0)
      );

    masterPIC = (picResult.data || [])
      .filter(pic =>
        pic.aktif === true &&
        String(pic.nama || '').trim() !== ''
      );

    render();

  } catch (error) {
    const pv = document.getElementById('pageView');

    if (pv) {
      pv.innerHTML = `
        <section class="card panel">
          <h3>Gagal memuat ${CFG.title}</h3>
          <p>${esc(error?.message || error)}</p>
        </section>
      `;
    }

    console.error(error);
  }
}
