import { getClient, fetchMasterLimits } from '../services/supabase-client.js';

const TABLE = 'boiler';
const MODULE = 'boiler';
const EQUIPMENT = [
  { id: '2T', label: 'Boiler 1', color: '#2563eb' },
  { id: '2_5T', label: 'Boiler 2', color: '#16a34a' }
];
const PARAMS = [
  ['steam_pressure_mpa', 'Steam Pressure', 'MPa'],
  ['flue_gas_c', 'Flue Gas Temperature', '°C'],
  ['feed_water_c', 'Feed Water Temperature', '°C'],
  ['scale_monitor_c', 'Scale Monitor Temperature', '°C'],
  ['header_pressure_kgcm2', 'Header Pressure', 'kg/cm²'],
  ['gas_pressure_mpa', 'Gas Pressure', 'MPa'],
  ['steam_output_ton', 'Steam Output', 'ton']
];
const SUMMARY = PARAMS;
const COLORS = ['#2563eb', '#16a34a'];
let rows = [], limits = [], period = {};
let trendField = 'steam_output_ton', trendUnit = 'ALL', trendChart = null, operationChart = null;

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt = v => v == null || v === '' || !Number.isFinite(Number(v)) ? '—' : Number(v).toLocaleString('id-ID',{maximumFractionDigits:2});
const stamp = r => r.waktu_submit || `${r.tanggal || ''}T${r.jam || '00:00:00'}`;
const dateOf = r => new Date(stamp(r));

function equipmentOf(row) {
  const s = String(row.unit || '').trim().toLowerCase().replace(/\s+/g, ' ');
  // Nama unit di Supabase dipetakan ke label tampilan dashboard:
  // Boiler 1 = Boiler 2T, Boiler 2 = Boiler 2.5T.
  if (/^boiler\s*1$/.test(s) || /boiler\s*1\b/.test(s)) return '2T';
  if (/^boiler\s*2$/.test(s) || /boiler\s*2\b/.test(s)) return '2_5T';
  // Tetap dukung penamaan kapasitas jika kelak nama unit di database diubah.
  if (/2\s*\.?\s*5\s*(ton|t)\b/.test(s) || /2\s*\.?\s*5/.test(s) || /2_5/.test(s)) return '2_5T';
  if (/\b2\s*(ton|t)\b/.test(s) || /2\s*ton/.test(s)) return '2T';
  return null;
}
function recordsFor(id) { return rows.filter(r => equipmentOf(r) === id).sort((a,b)=>dateOf(a)-dateOf(b)); }
function latestFor(id) { return recordsFor(id).at(-1) || null; }
// Ambil rekaman terbaru yang memiliki nilai untuk parameter tertentu.
// Dengan demikian, baris Not Running yang berisi NULL tidak menghapus
// nilai pengukuran terakhir yang masih tersedia.
function latestValueFor(id, field) {
  const data = recordsFor(id);
  for (let i = data.length - 1; i >= 0; i--) {
    const value = data[i][field];
    if (value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value))) {
      return data[i];
    }
  }
  return null;
}
function rule(field) { return limits.find(x => x.modul === MODULE && x.field === field) || null; }
function parseRange(v) { if (typeof v === 'string') { try { v=JSON.parse(v); } catch { return null; } } return v && typeof v==='object' ? v : null; }
function evaluate(value, r) {
  if (value == null || value === '' || !r) return 'unconfigured';
  const n=Number(value); if(!Number.isFinite(n)) return 'unconfigured';
  const d=String(r.arah_alarm||'').toUpperCase();
  if(d==='HIGH'||d==='LOW'){
    const w=Number(r.warn_threshold), c=Number(r.crit_threshold);
    if(r.warn_threshold==null || !Number.isFinite(w) || r.crit_threshold==null || !Number.isFinite(c)) return 'unconfigured';
    if(d==='HIGH') return n>c?'critical':n>w?'warning':'normal';
    return n<c?'critical':n<w?'warning':'normal';
  }
  if(d==='RANGE'){
    const x=parseRange(r.range_threshold); if(!x)return 'unconfigured';
    const vals=[x.crit_low,x.warn_low,x.warn_high,x.crit_high].map(Number);
    if(!vals.every(Number.isFinite))return 'unconfigured';
    return n<vals[0]||n>vals[3]?'critical':n<vals[1]||n>vals[2]?'warning':'normal';
  }
  return 'unconfigured';
}
const statusName = s => ({normal:'Normal',warning:'Warning',critical:'Critical',unconfigured:'Batas belum diatur'}[s]);
const statusClass = s => `bl-${s}`;
function overall(id) {
  const states = PARAMS.map(([field]) => {
    const record = latestValueFor(id, field);
    return record ? evaluate(record[field], rule(field)) : 'unconfigured';
  }).filter(s => s !== 'unconfigured');
  return states.includes('critical') ? 'critical'
    : states.includes('warning') ? 'warning'
    : states.length ? 'normal' : 'unconfigured';
}
function periodBounds(p) {
  const from=p?.from || p?.startDate || p?.start || '';
  const to=p?.to || p?.endDate || p?.end || '';
  return {from,to};
}
function renderShell(){
 const root=document.getElementById('pageView');
 root.innerHTML=`<style>
 .bl-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin:14px 0}
 .bl-card,.bl-panel{box-sizing:border-box;min-width:0;max-width:100%;background:var(--card,#fff);border:1px solid var(--border,#e2e8f0);border-radius:14px;padding:14px}
 .bl-head{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px}
 .bl-head h3{margin:0;font-size:14px}
 .bl-muted{color:var(--muted,#64748b);font-size:11px}
 .bl-badge{display:inline-block;border-radius:20px;padding:4px 8px;font-size:10px;font-weight:700}
 .bl-normal{background:#dcfce7;color:#166534}.bl-warning{background:#fef3c7;color:#92400e}.bl-critical{background:#fee2e2;color:#991b1b}.bl-unconfigured{background:#e2e8f0;color:#475569}
 .bl-metrics{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}
 .bl-metric{border-top:1px solid var(--border,#e2e8f0);padding-top:8px;min-width:0}
 .bl-metric small{display:block;font-size:10px;color:var(--muted,#64748b);margin-bottom:4px}
 .bl-metric strong{font-size:17px;white-space:nowrap}
 .bl-metric em{font-style:normal;font-size:10px;color:var(--muted,#64748b);margin-left:2px}
 .bl-toolbar{display:flex;gap:12px;flex-wrap:wrap;margin:12px 0}
 .bl-filter{display:flex;flex-direction:column;gap:5px;min-width:170px}
 .bl-filter label{font-size:11px;color:var(--muted,#64748b)}
 .bl-filter select{padding:9px;border:1px solid var(--border,#dbe1e8);border-radius:8px;background:var(--card,#fff);color:inherit}
 .bl-chart{height:300px;position:relative;width:100%}.bl-chart canvas{width:100%!important;height:100%!important}
 .bl-threshold-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin-top:10px}
 .bl-table-wrap{width:100%;overflow:hidden}
 .bl-table{width:100%;table-layout:fixed;border-collapse:collapse;font-size:11px}
 .bl-table th,.bl-table td{padding:7px 5px;text-align:left;border-bottom:1px solid var(--border,#e2e8f0);overflow-wrap:anywhere}
 .bl-table th{font-size:10px;color:var(--muted,#64748b)}
 .bl-table th:nth-child(1),.bl-table td:nth-child(1){width:43%}
 .bl-table th:nth-child(2),.bl-table td:nth-child(2){width:29%}
 .bl-table th:nth-child(3),.bl-table td:nth-child(3){width:28%}
 .bl-op-summary{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin-top:12px}
 .bl-op-item{padding:10px;border:1px solid var(--border,#e2e8f0);border-radius:10px;background:var(--surface,#f8fafc)}
 .bl-op-item b{font-size:12px;display:block;margin-bottom:4px}
 @media(max-width:900px){.bl-metrics{grid-template-columns:repeat(2,minmax(0,1fr))}}
 @media(max-width:600px){.bl-grid,.bl-threshold-grid{grid-template-columns:1fr}.bl-metrics{grid-template-columns:repeat(2,minmax(0,1fr))}.bl-chart{height:260px}.bl-card,.bl-panel{padding:10px}.bl-table{font-size:10px}.bl-table th,.bl-table td{padding:6px 3px}}
 </style>
 <div class="section-head"><div><h2>Boiler Monitoring</h2><p>Monitoring performa Boiler 1 dan Boiler 2: steam output, tekanan, temperatur, dan kondisi operasional.</p></div><span class="tag">LIVE MONITORING</span></div>
 <section class="bl-grid" id="blEquipmentCards"></section>
 <section class="bl-panel"><div class="bl-head"><h3>Parameter Trend</h3><span class="bl-muted">Perbandingan dua boiler</span></div>
 <div class="bl-toolbar"><div class="bl-filter"><label for="blTrendField">Parameter</label><select id="blTrendField">${PARAMS.map(([f,n])=>`<option value="${f}">${n}</option>`).join('')}</select></div>
 <div class="bl-filter"><label for="blTrendUnit">Equipment</label><select id="blTrendUnit"><option value="ALL">Semua Equipment</option>${EQUIPMENT.map(e=>`<option value="${e.id}">${e.label}</option>`).join('')}</select></div></div>
 <div class="bl-chart"><canvas id="blTrendChart"></canvas><div class="chart-empty" id="blTrendEmpty">Belum ada data trend untuk filter ini.</div></div></section>
 <section class="bl-panel" style="margin-top:14px"><div class="bl-head"><h3>Perbandingan Waktu Operasional</h3><span class="bl-muted">Durasi RUNNING dan NOT RUNNING dari perubahan status monitoring</span></div>
 <div class="bl-chart"><canvas id="blOperationChart"></canvas><div class="chart-empty" id="blOperationEmpty">Belum ada data status operasional.</div></div><div class="bl-op-summary" id="blOperationSummary"></div></section>
 <section class="bl-panel" style="margin-top:14px"><div class="bl-head"><h3>Equipment Threshold & Condition</h3><span class="bl-muted">Berdasarkan data terakhir setiap boiler</span></div><div class="bl-threshold-grid" id="blThresholdCards"></div></section>`;
 document.getElementById('blTrendField').value=trendField;
 document.getElementById('blTrendUnit').value=trendUnit;
 document.getElementById('blTrendField').onchange=e=>{trendField=e.target.value;drawTrend()};
 document.getElementById('blTrendUnit').onchange=e=>{trendUnit=e.target.value;drawTrend()};
}
function renderCards(){
 const host=document.getElementById('blEquipmentCards');
 host.innerHTML=EQUIPMENT.map(eq=>{
  const latest=latestFor(eq.id), state=overall(eq.id);
  return `<article class="bl-card"><div class="bl-head"><h3>${eq.label}</h3><span class="bl-badge ${statusClass(state)}">${statusName(state)}</span></div>
  <div class="bl-metrics">${SUMMARY.map(([f,label,unit])=>{
    const r=latestValueFor(eq.id,f);
    return `<div class="bl-metric"><small>${label}</small><strong>${r?fmt(r[f]):'—'}</strong><em>${unit}</em></div>`;
  }).join('')}</div>
  <div class="bl-muted" style="margin-top:9px">Update status: ${latest?esc(new Date(stamp(latest)).toLocaleString('id-ID')):'Belum ada data'}</div></article>`;
 }).join('');
}
function drawTrend(){
 if(trendChart){trendChart.destroy();trendChart=null}
 const canvas=document.getElementById('blTrendChart'), empty=document.getElementById('blTrendEmpty');
 if(!canvas||!window.Chart)return;

 // Shared timestamps keep both Boiler series aligned to the selected date range.
 const chosen=trendUnit==='ALL'?EQUIPMENT:EQUIPMENT.filter(e=>e.id===trendUnit);
 const series=chosen.map(eq=>{
  const data=recordsFor(eq.id)
   .filter(r=>r[trendField]!==null&&r[trendField]!==undefined&&r[trendField]!==''&&Number.isFinite(Number(r[trendField])))
   .map(r=>({time:dateOf(r).getTime(),value:Number(r[trendField])}))
   .filter(p=>Number.isFinite(p.time))
   .sort((a,b)=>a.time-b.time);
  return {eq,data};
 });
 const timeKeys=[...new Set(series.flatMap(s=>s.data.map(p=>p.time)))].sort((a,b)=>a-b);
 if(!timeKeys.length){empty.style.display='block';return}
 const labels=timeKeys.map(t=>new Date(t).toLocaleString('id-ID',{
  day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'
 }));
 const datasets=series.map(({eq,data})=>{
  const byTime=new Map(data.map(p=>[p.time,p.value]));
  return {
   label:eq.label,
   data:timeKeys.map(t=>byTime.has(t)?byTime.get(t):null),
   borderColor:eq.color,backgroundColor:eq.color,borderWidth:2,
   tension:.25,pointRadius:data.length>40?0:2,pointHoverRadius:4,
   spanGaps:false,fill:false
  };
 }).filter(ds=>ds.data.some(v=>v!==null));
 if(!datasets.length){empty.style.display='block';return}
 empty.style.display='none';
 trendChart=new Chart(canvas,{
  type:'line',data:{labels,datasets},
  options:{
   responsive:true,maintainAspectRatio:false,
   interaction:{mode:'index',intersect:false},
   plugins:{legend:{display:true,position:'bottom'}},
   scales:{
    x:{type:'category',ticks:{maxTicksLimit:8,maxRotation:0,minRotation:0,autoSkip:true},title:{display:true,text:'Waktu'}},
    y:{beginAtZero:false,title:{display:true,text:PARAMS.find(p=>p[0]===trendField)?.[2]||''}}
   }
  }
 });
}
function operationalStats(id){
 const data=recordsFor(id); let running=0,idle=0;
 for(let i=0;i<data.length-1;i++){
  const a=data[i],b=data[i+1],mins=Math.max(0,(dateOf(b)-dateOf(a))/60000);
  const cap=12*60, duration=Math.min(mins,cap);
  const s=String(a.status||'').trim().toLowerCase();
  if(s==='running') running+=duration;
  else if(s==='not running') idle+=duration;
 }
 return {running,idle};
}
function drawOperation(){
 if(operationChart){operationChart.destroy();operationChart=null}
 const canvas=document.getElementById('blOperationChart'),empty=document.getElementById('blOperationEmpty'),summary=document.getElementById('blOperationSummary');
 if(!canvas||!window.Chart)return;
 const stats=EQUIPMENT.map(e=>({eq:e,...operationalStats(e.id)}));
 const has=stats.some(s=>s.running+s.idle>0);
 if(!has){empty.style.display='block';summary.innerHTML='';return}
 empty.style.display='none';
 operationChart=new Chart(canvas,{type:'bar',data:{labels:stats.map(s=>s.eq.label),datasets:[{label:'RUNNING (jam)',data:stats.map(s=>s.running/60),backgroundColor:'#16a34a',stack:'time'},{label:'NOT RUNNING (jam)',data:stats.map(s=>s.idle/60),backgroundColor:'#94a3b8',stack:'time'}]},options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{position:'bottom'},tooltip:{callbacks:{label:c=>`${c.dataset.label}: ${fmt(c.raw)} jam`}}},scales:{x:{stacked:true},y:{stacked:true,beginAtZero:true,title:{display:true,text:'Jam'}}}}});
 summary.innerHTML=stats.map(s=>`<div class="bl-op-item"><b>${s.eq.label}</b><div class="bl-muted">RUNNING ${fmt(s.running/60)} jam</div><div class="bl-muted">IDLE/OFF ${fmt(s.idle/60)} jam</div></div>`).join('');
}
function renderThreshold(){
 const host=document.getElementById('blThresholdCards');
 host.innerHTML=EQUIPMENT.map(eq=>{
  const latest=latestFor(eq.id);
  const body=PARAMS.map(([f,label,unit])=>{
   const r=latestValueFor(eq.id,f), value=r?.[f], st=evaluate(value,rule(f));
   return `<tr><td>${label}</td><td>${value==null?'—':`${fmt(value)} ${unit}`}</td><td><span class="bl-badge ${statusClass(st)}">${statusName(st)}</span></td></tr>`;
  }).join('');
  return `<article class="bl-card"><div class="bl-head"><h3>${eq.label}</h3><span class="bl-muted">Status terbaru: ${latest?esc(new Date(stamp(latest)).toLocaleString('id-ID')):'Belum ada data'}</span></div><div class="bl-table-wrap"><table class="bl-table"><thead><tr><th>Parameter</th><th>Nilai</th><th>Status</th></tr></thead><tbody>${body}</tbody></table></div></article>`;
 }).join('');
}
async function load(p={}){
 period=typeof p==='function' ? p() : (p||{});
 const db=getClient(),{from,to}=periodBounds(period);
 let q=db.from(TABLE).select('*').order('waktu_submit',{ascending:true}).limit(5000);
 if(from)q=q.gte('tanggal',from); if(to)q=q.lte('tanggal',to);
 const [data,master]=await Promise.all([q,fetchMasterLimits()]);
 if(data.error)throw new Error(`Monitoring Boiler: ${data.error.message}`);
 rows=data.data||[]; limits=master||[];
}
export async function refresh_boiler(p={}){
 try{
  renderShell();
  await load(p);
  renderCards();drawTrend();drawOperation();renderThreshold();
 }catch(err){
  const root=document.getElementById('pageView');
  if(root)root.innerHTML=`<div class="bl-panel"><b>Gagal memuat data Boiler</b><p>${esc(err.message||err)}</p></div>`;
  console.error(err);
 }
}
