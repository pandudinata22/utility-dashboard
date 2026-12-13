let client;
export function getClient(){
 if(client)return client;
 const c=window.UTILITY_SUPABASE_CONFIG||{};
 if(!/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(c.url||'')||!c.anonKey||c.anonKey.includes('YOUR_'))throw new Error('Project URL dan Publishable/anon key belum diisi di supabase-config.js.');
 if(!window.supabase?.createClient)throw new Error('Supabase JS SDK gagal dimuat.');
 client=window.supabase.createClient(c.url,c.anonKey);return client;
}
export async function checkConnection(){const db=getClient();const {error}=await db.from('v_kesegaran_data').select('modul').limit(1);if(error)throw error;return db;}
export async function countByDate(table,from,to){const db=getClient();let q=db.from(table).select('id',{count:'exact',head:true});if(from)q=q.gte('tanggal',from);if(to)q=q.lte('tanggal',to);const {count,error}=await q;if(error)throw error;return count||0;}
export async function fetchView(view,from,to){const db=getClient();let q=db.from(view).select('*').order('tanggal',{ascending:true});if(from)q=q.gte('tanggal',from);if(to)q=q.lte('tanggal',to);const {data,error}=await q;if(error)throw error;return data||[];}
export async function fetchFreshness(){const {data,error}=await getClient().from('v_kesegaran_data').select('*');if(error)throw error;return data||[];}
export async function fetchRecent(table){const {data,error}=await getClient().from(table).select('id,tanggal,jam,shift,pic,waktu_submit').order('waktu_submit',{ascending:false}).limit(5);if(error)throw error;return data||[];}

export async function fetchMasterLimits(){const {data,error}=await getClient().from('master_batas').select('modul,field,label,unit,warn_low,warn_high,crit_low,crit_high');if(error)throw error;return data||[];}
export async function fetchLatestEquipment(table){const {data,error}=await getClient().from(table).select('*').order('waktu_submit',{ascending:false}).limit(1);if(error)throw error;return data?.[0]||null;}
