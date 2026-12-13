import { getClient, fetchMasterLimits } from '../services/supabase-client.js';

const TABLE = 'air';
const TITLE = 'Water';
const DESCRIPTION = 'Water monitoring';
const FIELDS = [('total_pakai', 'Total Pemakaian Air', 'm³'), ('pakai_sibel1', 'Pemakaian Sibel 1', 'm³'), ('pakai_sibel2', 'Pemakaian Sibel 2', 'm³'), ('pakai_sibel3', 'Pemakaian Sibel 3', 'm³'), ('pakai_sibel4', 'Pemakaian Sibel 4', 'm³'), ('pakai_sibel5', 'Pemakaian Sibel 5', 'm³'), ('pakai_sibel6', 'Pemakaian Sibel 6', 'm³')];
let chart = null;
const fmt = v => Number(v).toLocaleString('id-ID', { maximumFractionDigits: 2 });
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function status(value, rule) {
  if (value == null || value === '' || !rule) return 'unknown';
  const n = Number(value), dir = String(rule.arah_alarm || '').toUpperCase();
  if (!Number.isFinite(n)) return 'unknown';
  if (dir === 'HIGH') return rule.crit_threshold != null && n > Number(rule.crit_threshold) ? 'critical' : rule.warn_threshold != null && n > Number(rule.warn_threshold) ? 'warning' : 'normal';
  if (dir === 'LOW') return rule.crit_threshold != null && n < Number(rule.crit_threshold) ? 'critical' : rule.warn_threshold != null && n < Number(rule.warn_threshold) ? 'warning' : 'normal';
  if (dir === 'RANGE') {
    let r = rule.range_threshold; if (typeof r === 'string') { try { r = JSON.parse(r); } catch { return 'unknown'; } }
    if (!r) return 'unknown';
    return n < Number(r.crit_low) || n > Number(r.crit_high) ? 'critical' : n < Number(r.warn_low) || n > Number(r.warn_high) ? 'warning' : 'normal';
  }
  return 'unknown';
}
export async function refreshwater(period = {}) {
  const host = document.getElementById('pageView');
  if (!host) return;
  host.innerHTML = `<section class="card panel"><div class="panel-head"><div><h3>${TITLE} Monitoring</h3><p>Memuat data dari tabel ${TABLE}...</p></div></div></section>`;
  try {
    const db = getClient();
    let q = db.from(TABLE).select('*').order('waktu_submit', { ascending: false }).limit(250);
    if (period?.from) q = q.gte('tanggal', period.from);
    if (period?.to) q = q.lte('tanggal', period.to);
    const [{ data, error }, limits] = await Promise.all([q, fetchMasterLimits()]);
    if (error) throw error;
    const rows = data || [], latest = rows[0] || null;
    const rules = limits.filter(x => x.modul === TABLE);
    const fields = FIELDS.filter(([key]) => rows.some(r => r[key] !== null && r[key] !== undefined && r[key] !== ''));
    const cards = fields.map(([key,label,unit]) => {
      const rec = rows.find(r => r[key] !== null && r[key] !== undefined && r[key] !== '');
      const rule = rules.find(x => x.field === key), st = rec ? status(rec[key], rule) : 'unknown';
      return `<div class="card kpi"><div class="kpi-head">${label}<i class="kpi-icon blue">◉</i></div><strong>${rec ? esc(fmt(rec[key])) : '—'} <small style="display:inline">${unit}</small></strong><small><span class="status ${st}">${({normal:'Normal',warning:'Warning',critical:'Critical',unknown:'No Data'})[st]}</span></small></div>`;
    }).join('');
    const meta = latest ? `${esc(latest.tanggal || '—')} ${esc(latest.jam || '')} · Shift ${esc(latest.shift ?? '—')} · PIC ${esc(latest.pic || '—')}` : 'Belum ada data pada periode ini';
    const headers = fields.map(([k,l,u]) => `<th>${l} (${u})</th>`).join('');
    const body = rows.slice(0,30).map(r => `<tr><td>${esc(r.tanggal || '—')} ${esc(r.jam || '')}</td><td>${esc(r.shift ?? '—')}</td><td>${esc(r.pic || '—')}</td>${fields.map(([k]) => `<td>${r[k] == null || r[k] === '' ? '—' : esc(fmt(r[k]))}</td>`).join('')}</tr>`).join('');
    host.innerHTML = `<div class="section-head"><div><h2>${TITLE.toUpperCase()} · MONITORING</h2><p>${DESCRIPTION}</p></div><span class="tag">${rows.length} RECORD</span></div><div class="kpi-grid">${cards || '<div class="card panel">Belum ada parameter numerik untuk ditampilkan.</div>'}</div><section class="card panel" style="margin-top:16px"><div class="panel-head"><div><h3>Data Terakhir</h3><p>${meta}</p></div><span class="tag">${TABLE}</span></div><div class="table-wrap"><table><thead><tr><th>Waktu</th><th>Shift</th><th>PIC</th>${headers}</tr></thead><tbody>${body || `<tr><td class="empty" colspan="${3+fields.length}">Tidak ada data pada periode yang dipilih.</td></tr>`}</tbody></table></div></section>`;
  } catch (err) {
    host.innerHTML = `<section class="card placeholder"><div class="placeholder-icon">!</div><h2>Gagal memuat ${TITLE}</h2><p>${esc(err?.message || err)}</p><span class="tag">SUPABASE ERROR</span></section>`;
  }
}
