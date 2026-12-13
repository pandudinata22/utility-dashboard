
function evaluate(record, limits, table, airBaseline = null) {
    if (!record) {
        return {
            level: 'unknown',
            label: 'No Data',
            detail: 'Belum ada data monitoring terbaru',
            checked: 0
        };
    }

    // Evaluasi khusus modul Air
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
            detail: `Aktual ${fmt(actual)} m³ · P90 ${fmt(p90)} · P95 ${fmt(p95)} · ${days} hari baseline`,
            checked: 1
        };
    }

    const rules = limits.filter(x => x.modul === table);

    let worst = 'normal';
    let issues = [];
    let checked = 0;
    let configured = 0;

    for (const r of rules) {
        const raw = record[r.field];

        if (
            raw == null ||
            raw === '' ||
            typeof raw === 'boolean'
        ) continue;

        const value = Number(raw);

        if (!Number.isFinite(value)) continue;

        const direction = String(r.arah_alarm || '').toUpperCase();

        let range = r.range_threshold;

        // Supabase dapat mengembalikan JSONB sebagai object
        // atau string JSON, tergantung cara data diambil.
        if (typeof range === 'string') {
            try {
                range = JSON.parse(range);
            } catch {
                range = null;
            }
        }

        let hit = null;
        let hasThreshold = false;

        // Alarm HIGH: nilai semakin tinggi semakin berbahaya
        if (direction === 'HIGH') {
            const warn = Number(r.warn_threshold);
            const crit = Number(r.crit_threshold);

            if (r.warn_threshold != null && Number.isFinite(warn)) {
                hasThreshold = true;

                if (r.crit_threshold != null && Number.isFinite(crit) && value > crit) {
                    hit = 'critical';
                } else if (value > warn) {
                    hit = 'warning';
                }
            }
        }

        // Alarm LOW: nilai semakin rendah semakin berbahaya
        else if (direction === 'LOW') {
            const warn = Number(r.warn_threshold);
            const crit = Number(r.crit_threshold);

            if (r.warn_threshold != null && Number.isFinite(warn)) {
                hasThreshold = true;

                if (r.crit_threshold != null && Number.isFinite(crit) && value < crit) {
                    hit = 'critical';
                } else if (value < warn) {
                    hit = 'warning';
                }
            }
        }

        // Alarm RANGE: nilai terlalu rendah atau terlalu tinggi
        else if (direction === 'RANGE' && range && typeof range === 'object') {
            const {
                crit_low,
                warn_low,
                warn_high,
                crit_high
            } = range;

            const cl = Number(crit_low);
            const wl = Number(warn_low);
            const wh = Number(warn_high);
            const ch = Number(crit_high);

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

        if (!hasThreshold) continue;

        configured++;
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

    if (!configured) {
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
