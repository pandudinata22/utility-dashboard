let client;

export function getClient() {
    if (client) return client;

    const c = window.UTILITY_SUPABASE_CONFIG || {};

    if (
        !/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(c.url || '') ||
        !c.anonKey ||
        c.anonKey.includes('YOUR_')
    ) {
        throw new Error(
            'Project URL dan Publishable/anon key belum diisi di supabase-config.js.'
        );
    }

    if (!window.supabase?.createClient) {
        throw new Error('Supabase JS SDK gagal dimuat.');
    }

    try {
        client = window.supabase.createClient(c.url, c.anonKey);
    } catch (error) {
        throw new Error(`Gagal membuat koneksi Supabase: ${error?.message || error}`);
    }

    return client;
}

export async function checkConnection() {
    const db = getClient();
    // Gunakan tabel master yang memang menjadi dependensi utama dashboard.
    // Pemeriksaan koneksi tidak lagi bergantung pada view freshness.
    const { error } = await db
        .from('master_batas')
        .select('field')
        .limit(1);

    if (error) {
        throw new Error(`Koneksi Supabase gagal saat membaca master_batas: ${error.message}`);
    }

    return db;
}

export async function countByDate(table, from, to) {
    const db = getClient();
    let q = db.from(table).select('id', { count: 'exact', head: true });

    if (from) q = q.gte('tanggal', from);
    if (to) q = q.lte('tanggal', to);

    const { count, error } = await q;
    if (error) throw new Error(`Hitung tabel ${table}: ${error.message}`);
    return count || 0;
}

export async function fetchView(view, from, to) {
    const db = getClient();
    let q = db.from(view).select('*').order('tanggal', { ascending: true });

    if (from) q = q.gte('tanggal', from);
    if (to) q = q.lte('tanggal', to);

    const { data, error } = await q;
    if (error) throw new Error(`Baca view ${view}: ${error.message}`);
    return data || [];
}

export async function fetchFreshness() {
    const { data, error } = await getClient()
        .from('v_kesegaran_data')
        .select('*');

    if (error) throw new Error(`Baca v_kesegaran_data: ${error.message}`);
    return data || [];
}

export async function fetchRecent(table) {
    const { data, error } = await getClient()
        .from(table)
        .select('id,tanggal,jam,shift,pic,waktu_submit')
        .order('waktu_submit', { ascending: false })
        .limit(5);

    if (error) throw new Error(`Baca data terbaru ${table}: ${error.message}`);
    return data || [];
}

// Disesuaikan dengan struktur master_batas yang baru:
// arah_alarm = HIGH / LOW / RANGE
// RANGE memakai JSONB range_threshold.
export async function fetchMasterLimits() {
    const { data, error } = await getClient()
        .from('master_batas')
        .select(`
            modul,
            field,
            label,
            unit,
            min_valid,
            max_valid,
            arah_alarm,
            warn_threshold,
            crit_threshold,
            range_threshold
        `);

    if (error) throw new Error(`Baca master_batas: ${error.message}`);
    return data || [];
}

export async function fetchLatestEquipment(table) {
    const { data, error } = await getClient()
        .from(table)
        .select('*')
        .order('waktu_submit', { ascending: false })
        .limit(1);

    if (error) throw new Error(`Baca monitoring ${table}: ${error.message}`);
    return data?.[0] || null;
}

const MONITORING_TABLES = [
    'kompresor',
    'n2_generator',
    'boiler',
    'wtp',
    'lvmdp',
    'energi',
    'gas',
    'air',
    'kebersihan'
];

export async function fetchAllLatestMonitoring() {
    const db = getClient();

    return await Promise.all(
        MONITORING_TABLES.map(async table => {
            const { data, error } = await db
                .from(table)
                .select('*')
                .order('waktu_submit', { ascending: false })
                .limit(100);

            if (error) throw new Error(`Monitoring ${table}: ${error.message}`);

            const records = data || [];

            return {
                table,
                record: records[0] || null,
                records
            };
        })
    );
}

export async function fetchPicRanking(from, to) {
    const db = getClient();
    const tally = new Map();

    for (const table of MONITORING_TABLES) {
        let start = 0;
        let more = true;

        while (more) {
            let q = db
                .from(table)
                .select('pic')
                .not('pic', 'is', null)
                .order('id', { ascending: true })
                .range(start, start + 999);

            if (from) q = q.gte('tanggal', from);
            if (to) q = q.lte('tanggal', to);

            const { data, error } = await q;

            if (error) {
                throw new Error(`PIC ranking ${table}: ${error.message}`);
            }

            for (const row of (data || [])) {
                const names = [
                    ...new Set(
                        String(row.pic || '')
                            .split(/[,;|]/)
                            .map(x => x.trim())
                            .filter(Boolean)
                    )
                ];

                for (const name of names) {
                    if (!tally.has(name)) {
                        tally.set(name, {
                            name,
                            count: 0,
                            modules: new Set()
                        });
                    }

                    const v = tally.get(name);
                    v.count++;
                    v.modules.add(table);
                }
            }

            more = (data || []).length === 1000;
            start += 1000;
        }
    }

    return [...tally.values()]
        .map(x => ({
            name: x.name,
            count: x.count,
            modules: x.modules.size
        }))
        .sort((a, b) =>
            b.count - a.count ||
            a.name.localeCompare(b.name, 'id')
        )
        .slice(0, 5);
}

export async function fetchAirBaseline() {
    const { data, error } = await getClient()
        .from('v_air_baseline_harian')
        .select(`
            tanggal,
            total_pakai,
            p90_90d,
            p95_90d,
            baseline_days,
            status_baseline
        `)
        .order('tanggal', { ascending: false })
        .limit(1);

    if (error) {
        // Baseline air adalah fitur pendukung; kegagalannya tidak boleh
        // membuat seluruh dashboard dianggap terputus dari Supabase.
        console.warn('Baseline air tidak tersedia:', error.message);
        return null;
    }

    return data?.[0] || null;
}
