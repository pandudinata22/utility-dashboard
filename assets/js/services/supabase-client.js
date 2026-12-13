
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

    client = window.supabase.createClient(c.url, c.anonKey);

    return client;
}


// CEK KONEKSI SUPABASE
export async function checkConnection() {
    const db = getClient();

    const { error } = await db
        .from('v_kesegaran_data')
        .select('modul')
        .limit(1);

    if (error) throw error;

    return db;
}


// HITUNG JUMLAH RECORD
export async function countByDate(table, from, to) {
    const db = getClient();

    let q = db
        .from(table)
        .select('id', { count: 'exact', head: true });

    if (from) q = q.gte('tanggal', from);
    if (to) q = q.lte('tanggal', to);

    const { count, error } = await q;

    if (error) throw error;

    return count || 0;
}


// AMBIL DATA VIEW
export async function fetchView(view, from, to) {
    const db = getClient();

    let q = db
        .from(view)
        .select('*')
        .order('tanggal', { ascending: true });

    if (from) q = q.gte('tanggal', from);
    if (to) q = q.lte('tanggal', to);

    const { data, error } = await q;

    if (error) throw error;

    return data || [];
}


// DATA KESEGARAN MONITORING
export async function fetchFreshness() {
    const { data, error } = await getClient()
        .from('v_kesegaran_data')
        .select('*');

    if (error) throw error;

    return data || [];
}


// DATA MONITORING TERBARU
export async function fetchRecent(table) {
    const { data, error } = await getClient()
        .from(table)
        .select('id,tanggal,jam,shift,pic,waktu_submit')
        .order('waktu_submit', { ascending: false })
        .limit(5);

    if (error) throw error;

    return data || [];
}


// MASTER BATAS - STRUKTUR BARU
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
            range_threshold,
            catatan
        `);

    if (error) {
        throw new Error(`Master Batas: ${error.message}`);
    }

    return data || [];
}


// MONITORING TERBARU PER EQUIPMENT
export async function fetchLatestEquipment(table) {
    const { data, error } = await getClient()
        .from(table)
        .select('*')
        .order('waktu_submit', { ascending: false })
        .limit(1);

    if (error) throw error;

    return data?.[0] || null;
}


// DAFTAR TABEL MONITORING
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


// AMBIL DATA TERBARU SEMUA MODUL
export async function fetchAllLatestMonitoring() {
    const db = getClient();

    return await Promise.all(
        MONITORING_TABLES.map(async table => {
            const { data, error } = await db
                .from(table)
                .select('*')
                .order('waktu_submit', { ascending: false })
                .limit(1);

            if (error) {
                throw new Error(`${table}: ${error.message}`);
            }

            return {
                table,
                record: data?.[0] || null
            };
        })
    );
}


// RANKING PIC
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
                throw new Error(
                    `PIC ranking ${table}: ${error.message}`
                );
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


// BASELINE PEMAKAIAN AIR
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

    if (error) throw error;

    return data?.[0] || null;
}
