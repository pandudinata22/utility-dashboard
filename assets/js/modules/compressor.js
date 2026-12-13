
import { getClient, fetchMasterLimits } from '../services/supabase-client.js';

const UNITS = ['GD4', 'GD6', 'GD7.1', 'GD7.2'];

const UNIT_DATABASE_NAMES = {
    'GD4': 'Air Compressor 04 GD.4',
    'GD6': 'Air Compressor 01 GD.6',
    'GD7.1': 'Air Compressor 02 GD.7',
    'GD7.2': 'Air Compressor 03 GD.7'
};

const PARAMS = [
    ['tekanan_sistem_bar', 'System Pressure', 'bar'],
    ['flow_nm3_jam', 'Flow Rate', 'Nm³/jam'],
    ['suhu_motor_c', 'Motor Temperature', '°C'],
    ['suhu_oli_c', 'Oil Temperature', '°C']
];

const TEXT_FIELDS = [
    ['indikator_suhu_oli', 'Indikator Suhu Oli'],
    ['bunyi_abnormal', 'Bunyi Abnormal'],
    ['bocor_oli', 'Kebocoran Oli'],
    ['alarm', 'Alarm'],
    ['indikator_humidity_temp', 'Indikator Humidity & Temperature']
];

let selectedUnit = UNITS[0];
let rows = [];
let limits = [];
let period = {};

const trendCharts = [];
const textCharts = [];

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
    const databaseName = UNIT_DATABASE_NAMES[unit];

    return rows.filter(r =>
        String(r.unit || '').trim() === databaseName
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

function renderShell() {
    document.getElementById('pageView').innerHTML = `
        <div class="section-head compressor-heading">
            <div>
                <h2>COMPRESSOR</h2>
                <p>Monitoring 4 compressor berdasarkan pembacaan terakhir yang valid dari database.</p>
            </div>
            <span class="tag">4 UNIT</span>
        </div>

        <section class="compressor-unit-grid" id="compressorUnitCards"></section>

        <section class="card panel compressor-trend-block">
            <div class="panel-head">
                <div>
                    <h3>Parameter Trend</h3>
                    <p>Perbandingan tren empat parameter pada GD4, GD6, GD7.1, dan GD7.2.</p>
                </div>
            </div>

            <div class="compressor-trend-grid">
                ${PARAMS.map(([f, n]) => `
                    <article class="compressor-chart-card">
                        <h4>${n}</h4>
                        <div class="chart-wrap">
                            <canvas id="trend-${f}"></canvas>
                            <div class="chart-empty" id="empty-${f}">
                                Belum ada data historis.
                            </div>
                        </div>
                    </article>
                `).join('')}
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

        <section class="card panel compressor-text-status">
            <div class="panel-head">
                <div>
                    <h3>Inspection & Alarm Indicators</h3>
                    <p>Distribusi hasil pencatatan indikator teks pada masing-masing compressor.</p>
                </div>
            </div>

            <div class="compressor-text-grid">
                ${TEXT_FIELDS.map(([f, n]) => `
                    <article class="compressor-text-card">
                        <h4>${n}</h4>
                        <div class="chart-wrap">
                            <canvas id="text-${f}"></canvas>
                            <div class="chart-empty" id="text-empty-${f}">
                                Belum ada data.
                            </div>
                        </div>
                    </article>
                `).join('')}
            </div>
        </section>
    `;
}

function renderUnits() {
    const host = document.getElementById('compressorUnitCards');

    host.innerHTML = UNITS.map(u => {
        const s = unitSummary(u);
        const p = s.values.tekanan_sistem_bar;
        const f = s.values.flow_nm3_jam;
        const rh = s.run;

        return `
            <button class="compressor-unit-card ${u === selectedUnit ? 'selected' : ''}"
                data-unit="${esc(u)}">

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
            </button>
        `;
    }).join('');

    host.querySelectorAll('[data-unit]').forEach(b => {
        b.addEventListener('click', () => {
            selectedUnit = b.dataset.unit;
            renderUnits();
        });
    });
}

function destroyCharts(arr) {
    while (arr.length) {
        const c = arr.pop();
        try {
            c.destroy();
        } catch {}
    }
}

function renderTrends() {
    destroyCharts(trendCharts);

    for (const [field, title, unit] of PARAMS) {
        const series = UNITS.map((u, i) => ({
            unit: u,
            data: unitRows(u)
                .filter(r => r[field] != null)
                .slice()
                .reverse()
        }));

        const all = series.some(s => s.data.length);
        const empty = document.getElementById(`empty-${field}`);

        if (!all || !window.Chart) {
            empty.style.display = 'grid';
            continue;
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
            pointRadius: 1.5,
            borderWidth: 2
        }));

        trendCharts.push(new Chart(
            document.getElementById(`trend-${field}`),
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
                            position: 'bottom',
                            labels: {
                                boxWidth: 8,
                                font: { size: 9 }
                            }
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
                                maxTicksLimit: 6,
                                maxRotation: 0
                            }
                        },
                        y: { beginAtZero: false }
                    }
                }
            }
        ));
    }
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
        const start = new Date(sorted[i].waktu_submit);
        const end = new Date(sorted[i + 1].waktu_submit);

        const hours = Math.max(0, (end - start) / 36e5);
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

    const canvas = document.getElementById('compressorRuntimeChart');

    if (canvas._chart) canvas._chart.destroy();

    canvas._chart = new Chart(canvas, {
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
                legend: { position: 'bottom' }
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
    });

    document.getElementById('runtimeSummary').innerHTML =
        stats.map(x => `
            <div>
                <b>${x.unit}</b>
                <span>RUNNING ${fmt(x.run)} jam</span>
                <span>IDLE/OFF ${fmt(x.idle)} jam</span>
            </div>
        `).join('');
}

function renderTextCharts() {
    destroyCharts(textCharts);

    for (const [field, title] of TEXT_FIELDS) {
        const counts = new Map();

        for (const u of UNITS) {
            for (const r of unitRows(u)) {
                const v = String(r[field] ?? '').trim();

                if (v) {
                    counts.set(v, (counts.get(v) || 0) + 1);
                }
            }
        }

        const entries = [...counts.entries()]
            .sort((a, b) => b[1] - a[1])
            .slice(0, 8);

        const empty = document.getElementById(`text-empty-${field}`);

        if (!entries.length || !window.Chart) {
            empty.style.display = 'grid';
            continue;
        }

        empty.style.display = 'none';

        textCharts.push(new Chart(
            document.getElementById(`text-${field}`),
            {
                type: 'bar',
                data: {
                    labels: entries.map(x => x[0]),
                    datasets: [{
                        label: 'Jumlah record',
                        data: entries.map(x => x[1]),
                        borderRadius: 5
                    }]
                },
                options: {
                    indexAxis: 'y',
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: {
                        legend: { display: false }
                    },
                    scales: {
                        x: {
                            beginAtZero: true,
                            ticks: { precision: 0 }
                        },
                        y: {
                            ticks: { font: { size: 9 } }
                        }
                    }
                }
            }
        ));
    }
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
        renderTrends();
        renderRuntime();
        renderTextCharts();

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
