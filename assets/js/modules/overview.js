
import {
    getClient,
    checkConnection,
    countByDate,
    fetchView,
    fetchFreshness,
    fetchMasterLimits,
    fetchAllLatestMonitoring,
    fetchPicRanking,
    fetchAirBaseline
} from '../services/supabase-client.js';

const modules = [
    ['kompresor', 'Compressor'],
    ['n2_generator', 'N2 Generator'],
    ['boiler', 'Boiler'],
    ['wtp', 'WTP'],
    ['lvmdp', 'LVMDP'],
    ['kebersihan', 'Kebersihan'],
    ['gas', 'Gas'],
    ['energi', 'Energy'],
    ['air', 'Air']
];

const fmt = n => Number(n || 0).toLocaleString('id-ID', {
    maximumFractionDigits: 2
});

const dateFmt = v => v
    ? new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium' })
        .format(new Date(`${v}T00:00:00`))
    : '—';

const charts = {};

const colors = {
    energy: '#2563eb',
    gas: '#d97706',
    water: '#0f9d9a'
};

function status(msg, state = 'pending') {
    const e = document.getElementById('databaseStatus');
    if (!e) return;

    e.className = `connection ${state}`;
    e.replaceChildren();

    const i = document.createElement('i');
    e.append(i, document.createTextNode(msg));
}

function sum(rows) {
    return rows.reduce(
        (a, r) => a + (Number(r.total_pakai) || 0),
        0
    );
}

// Faktor pengali sama dengan modul energy.js.
const ENERGY_METERS = [
    {
        wbp: 'pakai_147_wbp',
        lwbp: 'pakai_147_lwbp',
        multiplier: 50
    },
    {
        wbp: 'pakai_197_wbp',
        lwbp: 'pakai_197_lwbp',
        multiplier: 60
    },
    {
        wbp: 'pakai_555_wbp',
        lwbp: 'pakai_555_lwbp',
        multiplier: 2000
    }
];

// Hitung pemakaian listrik seluruh meter.
function calculateEnergyRow(record) {
    return ENERGY_METERS.reduce((total, meter) => {
        const wbp = Number(record[meter.wbp]) || 0;
        const lwbp = Number(record[meter.lwbp]) || 0;

        return total + (wbp + lwbp) * meter.multiplier;
    }, 0);
}

// Kelompokkan pemakaian energi berdasarkan tanggal untuk grafik.
function buildDailyEnergyRows(records) {
    const daily = new Map();

    records.forEach(record => {
        if (!record.tanggal) return;

        const value = calculateEnergyRow(record);

        daily.set(
            record.tanggal,
            (daily.get(record.tanggal) || 0) + value
        );
    });

    return [...daily.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([tanggal, total_pakai]) => ({
            tanggal,
            total_pakai
        }));
}

function defaults() {
    [
        'kpiEquipment',
        'kpiEnergy',
        'kpiGas',
        'kpiWater',
        'kpiFreshness'
    ].forEach(id => {
        const e = document.getElementById(id);
        if (e) e.textContent = '—';
    });

    const note = document.getElementById('kpiEquipmentNote');

    if (note) {
        note.textContent = 'Data belum berhasil dimuat';
    }
}

function empty(id, msg) {
    const e = document.getElementById(id);
    if (!e) return;

    e.textContent = msg;
    e.style.display = 'grid';
}

function chart(id, eid, rows, label, unit, color) {
    const c = document.getElementById(id);
    const e = document.getElementById(eid);

    if (!c || !e) return;

    if (charts[id]) {
        charts[id].destroy();
        delete charts[id];
    }

    const data = rows.filter(
        r => r.tanggal && r.total_pakai != null
    );

    if (!window.Chart) {
        empty(eid, 'Chart.js tidak berhasil dimuat.');
        return;
    }

    if (!data.length) {
        empty(
            eid,
            `Tidak ada data ${label.toLowerCase()} pada periode ini.`
        );
        return;
    }

    e.style.display = 'none';

    charts[id] = new window.Chart(c, {
        type: 'line',

        data: {
            labels: data.map(r => dateFmt(r.tanggal)),

            datasets: [{
                label,
                data: data.map(r => Number(r.total_pakai) || 0),
                borderColor: color,
                backgroundColor: color + '18',
                pointBackgroundColor: color,
                pointBorderColor: '#fff',
                pointBorderWidth: 2,
                borderWidth: 2.5,
                pointRadius: 2.5,
                tension: 0.32,
                fill: true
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
                    display: false
                },

                tooltip: {
                    callbacks: {
                        label: x => `${fmt(x.parsed.y)} ${unit}`
                    }
                }
            },

            scales: {
                x: {
                    grid: {
                        display: false
                    },

                    ticks: {
                        maxTicksLimit: 7,
                        maxRotation: 0,
                        color: '#8792a3',
                        font: {
                            size: 10
                        }
                    }
                },

                y: {
                    beginAtZero: true,

                    grid: {
                        color: '#edf1f6'
                    },

                    ticks: {
                        callback: fmt,
                        color: '#8792a3',
                        font: {
                            size: 10
                        }
                    }
                }
            }
        }
    });
}

function evaluate(recordOrRecords, limits, table, airBaseline = null) {
    const records = Array.isArray(recordOrRecords)
        ? recordOrRecords
        : (recordOrRecords ? [recordOrRecords] : []);

    const latestRecord = records[0] || null;

    if (!latestRecord) {
        return {
            level: 'unknown',
            label: 'No Data',
            detail: 'Belum ada data monitoring terbaru',
            checked: 0
        };
    }

    if (table === 'air') {
        if (!airBaseline || airBaseline.total_pakai == null) {
            return {
                level: 'unknown',
                label: 'No Data',
                detail: 'Belum ada pembacaan pemakaian air yang valid',
                checked: 0
            };
        }

        const days = Number(airBaseline.baseline_days || 0);
        const actual = Number(airBaseline.total_pakai || 0);

        if (
            days < 30 ||
            airBaseline.p90_90d == null ||
            airBaseline.p95_90d == null
        ) {
            return {
                level: 'unknown',
                label: 'No Threshold',
                detail: `Baseline belum cukup: ${days}/30 hari data positif`,
                checked: 0
            };
        }

        const p90 = Number(airBaseline.p90_90d);
        const p95 = Number(airBaseline.p95_90d);

        if (
            !Number.isFinite(p90) ||
            !Number.isFinite(p95) ||
            p90 > p95
        ) {
            return {
                level: 'unknown',
                label: 'No Threshold',
                detail: 'Konfigurasi baseline P90/P95 tidak valid',
                checked: 0
            };
        }

        const level = actual > p95
            ? 'critical'
            : actual > p90
                ? 'warning'
                : 'normal';

        return {
            level,
            label: {
                normal: 'Normal',
                warning: 'Warning',
                critical: 'Critical'
            }[level],

            detail:
                `Aktual ${fmt(actual)} m³ · P90 ${fmt(p90)} · P95 ${fmt(p95)} · ${days} hari baseline`,

            checked: 1
        };
    }

    const masterModule = {
        n2_generator: 'n2'
    }[table] || table;

    const rules = limits.filter(
        x => x.modul === masterModule
    );

    let worst = 'normal';
    const issues = [];
    let checked = 0;

    for (const r of rules) {
        const sourceRecord = records.find(item => {
            const candidate = item?.[r.field];

            return candidate != null &&
                candidate !== '' &&
                typeof candidate !== 'boolean' &&
                Number.isFinite(Number(candidate));
        });

        if (!sourceRecord) continue;

        const raw = sourceRecord[r.field];
        const value = Number(raw);

        if (!Number.isFinite(value)) continue;

        const direction = String(
            r.arah_alarm || ''
        ).toUpperCase();

        let hit = null;
        let hasThreshold = false;

        if (direction === 'HIGH') {
            const warn = Number(r.warn_threshold);
            const crit = Number(r.crit_threshold);

            if (
                r.warn_threshold != null &&
                Number.isFinite(warn) &&
                (
                    r.crit_threshold == null ||
                    (
                        Number.isFinite(crit) &&
                        crit >= warn
                    )
                )
            ) {
                hasThreshold = true;

                if (
                    r.crit_threshold != null &&
                    value > crit
                ) {
                    hit = 'critical';
                } else if (value > warn) {
                    hit = 'warning';
                }
            }

        } else if (direction === 'LOW') {
            const warn = Number(r.warn_threshold);
            const crit = Number(r.crit_threshold);

            if (
                r.warn_threshold != null &&
                Number.isFinite(warn) &&
                (
                    r.crit_threshold == null ||
                    (
                        Number.isFinite(crit) &&
                        crit <= warn
                    )
                )
            ) {
                hasThreshold = true;

                if (
                    r.crit_threshold != null &&
                    value < crit
                ) {
                    hit = 'critical';
                } else if (value < warn) {
                    hit = 'warning';
                }
            }

        } else if (direction === 'RANGE') {
            let range = r.range_threshold;

            if (typeof range === 'string') {
                try {
                    range = JSON.parse(range);
                } catch {
                    range = null;
                }
            }

            if (range && typeof range === 'object') {
                const cl = Number(range.crit_low);
                const wl = Number(range.warn_low);
                const wh = Number(range.warn_high);
                const ch = Number(range.crit_high);

                const valid =
                    [cl, wl, wh, ch].every(Number.isFinite) &&
                    cl <= wl &&
                    wl < wh &&
                    wh <= ch;

                if (valid) {
                    hasThreshold = true;

                    if (value < cl || value > ch) {
                        hit = 'critical';
                    } else if (value < wl || value > wh) {
                        hit = 'warning';
                    }
                }
            }
        }

        if (!hasThreshold) continue;

        checked++;

        if (hit) {
            if (
                hit === 'critical' ||
                (hit === 'warning' && worst === 'normal')
            ) {
                worst = hit;
            }

            issues.push(
                `${r.label}: ${fmt(value)} ${r.unit || ''}`.trim()
            );
        }
    }

    if (!checked) {
        return {
            level: 'unknown',
            label: 'No Threshold',
            detail: 'Belum ada parameter dengan threshold yang valid',
            checked: 0
        };
    }

    return {
        level: worst,

        label: {
            normal: 'Normal',
            warning: 'Warning',
            critical: 'Critical'
        }[worst],

        detail: issues.slice(0, 2).join(' · ') ||
            'Parameter berbatas dalam kondisi normal',

        checked
    };
}

// ======================================================
// EQUIPMENT CONDITION & MONITORING STATUS
// Kolom: Equipment, Update Terakhir, Waktu, Shift, PIC, Status
// ======================================================

function equipmentRows(rows) {
    const b = document.getElementById('equipmentRows');
    if (!b) return;

    b.replaceChildren();

    if (!rows.length) {
        const tr = document.createElement('tr');
        const td = document.createElement('td');

        td.colSpan = 6;
        td.className = 'empty';
        td.textContent = 'Belum ada data monitoring.';

        tr.append(td);
        b.append(tr);
        return;
    }

    for (const x of rows) {
        const tr = document.createElement('tr');

        // Record terbaru dari setiap equipment.
        // fetchAllLatestMonitoring mengurutkan berdasarkan waktu_submit DESC.
        const record = x.record || null;

        // 1. Equipment
        const equipment = document.createElement('td');
        equipment.textContent = x.label;
        tr.append(equipment);

        // 2. Update Terakhir
        const update = document.createElement('td');
        update.textContent = dateFmt(record?.tanggal);
        tr.append(update);

        // 3. Waktu
        const time = document.createElement('td');

        time.textContent = record?.jam
            ? String(record.jam).slice(0, 5)
            : '—';

        tr.append(time);

        // 4. Shift
        const shift = document.createElement('td');

        shift.textContent =
            record?.shift != null && record.shift !== ''
                ? `Shift ${record.shift}`
                : '—';

        tr.append(shift);

        // 5. PIC
        const pic = document.createElement('td');
        pic.textContent = record?.pic || '—';
        tr.append(pic);

        // 6. Status
        // Evaluasi threshold tetap menggunakan fungsi evaluate() sebelumnya.
        const statusCell = document.createElement('td');
        const badge = document.createElement('span');

        badge.className = `status ${x.evaluation.level}`;
        badge.textContent = x.evaluation.label;

        statusCell.append(badge);
        tr.append(statusCell);

        b.append(tr);
    }
}

// ======================================================
// PIC RANKING
// ======================================================

function picRows(rows) {
    const b = document.getElementById('picRankingRows');
    if (!b) return;

    b.replaceChildren();

    if (!rows.length) {
        const tr = document.createElement('tr');
        const td = document.createElement('td');

        td.colSpan = 4;
        td.className = 'empty';
        td.textContent = 'Belum ada data PIC pada periode ini.';

        tr.append(td);
        b.append(tr);
        return;
    }

    rows.forEach((x, i) => {
        const tr = document.createElement('tr');

        [
            `#${i + 1}`,
            x.name,
            fmt(x.count),
            `${x.modules}/9 modul`
        ].forEach(v => {
            const td = document.createElement('td');
            td.textContent = v;
            tr.append(td);
        });

        if (i === 0) {
            tr.classList.add('pic-top');
        }

        b.append(tr);
    });
}

// ======================================================
// REFRESH DASHBOARD OVERVIEW
// ======================================================

export async function refreshOverview(getPeriod) {
    const { from, to } = getPeriod();

    if (from && to && from > to) {
        status('Periode tanggal tidak valid', 'error');
        defaults();
        return;
    }

    try {
        status('Menghubungkan Supabase…');

        await checkConnection();

        const db = getClient();

        let energyQuery = db
            .from('energi')
            .select(
                'tanggal,pakai_147_wbp,pakai_147_lwbp,' +
                'pakai_197_wbp,pakai_197_lwbp,' +
                'pakai_555_wbp,pakai_555_lwbp'
            )
            .order('tanggal', { ascending: true });

        if (from) {
            energyQuery = energyQuery.gte('tanggal', from);
        }

        if (to) {
            energyQuery = energyQuery.lte('tanggal', to);
        }

        const [
            counts,
            energyRawResult,
            gas,
            water,
            fresh,
            limits,
            latest,
            ranking,
            airBaseline
        ] = await Promise.all([
            Promise.all(
                modules.map(([table]) =>
                    countByDate(table, from, to)
                )
            ),

            energyQuery,

            fetchView('v_gas_harian', from, to),
            fetchView('v_air_harian', from, to),
            fetchFreshness(),
            fetchMasterLimits(),
            fetchAllLatestMonitoring(),
            fetchPicRanking(from, to),
            fetchAirBaseline()
        ]);

        if (energyRawResult.error) {
            throw new Error(
                `Baca tabel energi: ${energyRawResult.error.message}`
            );
        }

        const energyRaw = energyRawResult.data || [];

        const energy = buildDailyEnergyRows(energyRaw);

        const totals = {
            energy: energyRaw.reduce(
                (total, record) =>
                    total + calculateEnergyRow(record),
                0
            ),

            gas: sum(gas),
            water: sum(water)
        };

        const latestMap = new Map(
            latest.map(x => [x.table, x])
        );

        const rows = modules.map(([table, label], i) => {
            const monitoring = latestMap.get(table);

            const record = monitoring?.record || null;

            const records = monitoring?.records ||
                (record ? [record] : []);

            return {
                label,
                count: counts[i],
                record,

                evaluation: evaluate(
                    records,
                    limits,
                    table,
                    airBaseline
                )
            };
        });

        const covered = rows.filter(
            x => x.count > 0
        ).length;

        // KPI Monitoring Coverage
        document.getElementById('kpiEquipment').textContent =
            `${covered}/9`;

        document.getElementById('kpiEquipmentNote').textContent =
            `${fmt(counts.reduce((a, b) => a + b, 0))} total record dari 9 modul`;

        // KPI Energy
        document.getElementById('kpiEnergy').textContent =
            `${fmt(totals.energy)} kWh`;

        // KPI Gas
        document.getElementById('kpiGas').textContent =
            `${fmt(totals.gas)} m³`;

        // KPI Water
        document.getElementById('kpiWater').textContent =
            `${fmt(totals.water)} m³`;

        // KPI Data Freshness
        document.getElementById('kpiFreshness').textContent =
            `${fresh.filter(x => x.terakhir_input).length}/${fresh.length}`;

        // Equipment Condition
        equipmentRows(rows);

        // PIC Ranking
        picRows(ranking);

        // Charts
        chart(
            'energyChart',
            'energyEmpty',
            energy,
            'Energy',
            'kWh',
            colors.energy
        );

        chart(
            'gasChart',
            'gasEmpty',
            gas,
            'Gas',
            'm³',
            colors.gas
        );

        chart(
            'waterChart',
            'waterEmpty',
            water,
            'Water',
            'm³',
            colors.water
        );

        status('Supabase terhubung', 'connected');

    } catch (err) {
        console.error('Overview refresh failed:', err);

        const message = err?.message ||
            'Kesalahan tidak diketahui';

        status(`Gagal memuat data: ${message}`, 'error');

        defaults();

        [
            'energyEmpty',
            'gasEmpty',
            'waterEmpty'
        ].forEach(id => {
            empty(
                id,
                'Data gagal dimuat. Periksa query, struktur database, atau izin akses Supabase.'
            );
        });

        for (const id of [
            'equipmentRows',
            'picRankingRows'
        ]) {
            const b = document.getElementById(id);

            if (b) {
                b.innerHTML =
                    '<tr><td colspan="6" class="empty">Data gagal dimuat. Periksa Console untuk detail error.</td></tr>';
            }
        }
    }
}
