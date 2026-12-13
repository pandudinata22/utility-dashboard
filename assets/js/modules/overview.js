import {checkConnection,countByDate,fetchView,fetchFreshness,fetchRecent} from '../services/supabase-client.js';
const equipment=[['kompresor','Compressor'],['n2_generator','N2 Generator'],['boiler','Boiler'],['wtp','WTP'],['lvmdp','LVMDP']];
const fmt=n=>Number(n||0).toLocaleString('id-ID',{maximumFractionDigits:2});
const dateFmt=v=>v?new Intl.DateTimeFormat('id-ID',{dateStyle:'medium'}).format(new Date(`${v}T00:00:00`)):'—';
function status(msg,state='pending'){const el=document.getElementById('databaseStatus');el.className=`connection ${state}`;el.innerHTML=`<i></i>${msg}`;}
function sum(rows,key){return rows.reduce((a,r)=>a+(Number(r[key])||0),0);}
export async function refreshOverview(getPeriod){
 const {from,to}=getPeriod();
 try{
  status('Menghubungkan Supabase…');await checkConnection();
  const counts=await Promise.all(equipment.map(([t])=>countByDate(t,from,to)));
  document.getElementById('kpiEquipment').textContent=fmt(counts.reduce((a,b)=>a+b,0));
  const [energy,gas,water,fresh]=await Promise.all([fetchView('v_energi_harian',from,to),fetchView('v_gas_harian',from,to),fetchView('v_air_harian',from,to),fetchFreshness()]);
  const e=sum(energy,'total_pakai'),g=sum(gas,'total_pakai'),w=sum(water,'total_pakai');
  document.getElementById('kpiEnergy').textContent=fmt(e)+' kWh';document.getElementById('kpiGas').textContent=fmt(g)+' m³';document.getElementById('kpiWater').textContent=fmt(w)+' m³';
  document.getElementById('resourceEnergy').textContent=fmt(e)+' kWh';document.getElementById('resourceGas').textContent=fmt(g)+' m³';document.getElementById('resourceWater').textContent=fmt(w)+' m³';
  const tbody=document.getElementById('equipmentRows');tbody.innerHTML='';
  for(let i=0;i<equipment.length;i++){const [table,label]=equipment[i],row=fresh.find(x=>x.modul===table);const tr=document.createElement('tr');tr.innerHTML=`<td>${label}</td><td>${fmt(counts[i])}</td><td>${dateFmt(row?.tanggal_terakhir)}</td><td><span class="status ${row?.terakhir_input?'ok':'neutral'}">${row?.terakhir_input?'Data tersedia':'Belum ada data'}</span></td>`;tbody.appendChild(tr);}
  const active=fresh.filter(x=>x.terakhir_input).length;document.getElementById('kpiFreshness').textContent=`${active}/${fresh.length}`;
  renderChart(energy,gas,water);await renderRecent();status('Supabase terhubung','connected');
 }catch(err){status('Database belum dapat diakses','error');console.error(err);document.getElementById('kpiEquipment').textContent='—';document.getElementById('chartEmpty').textContent=err.message;}
}
function renderChart(e,g,w){const map=new Map();for(const [rows,key] of [[e,'total_pakai'],[g,'total_pakai'],[w,'total_pakai']])for(const r of rows)map.set(r.tanggal,(map.get(r.tanggal)||[]));const labels=[...map.keys()].sort();const datasets=[[e,'Energy (kWh)'],[g,'Gas (m³)'],[w,'Water (m³)']].map(([rows,label])=>({label,data:labels.map(d=>Number(rows.find(r=>r.tanggal===d)?.total_pakai)||0),tension:.3}));
 const canvas=document.getElementById('resourceChart');document.getElementById('chartEmpty').style.display=labels.length?'none':'block';if(!window.Chart||!labels.length)return;if(window.resourceChartInstance)window.resourceChartInstance.destroy();window.resourceChartInstance=new Chart(canvas,{type:'line',data:{labels,datasets},options:{responsive:true,maintainAspectRatio:false,interaction:{mode:'index',intersect:false},plugins:{legend:{position:'bottom'}},scales:{y:{beginAtZero:true}}}});
}
async function renderRecent(){const target=document.getElementById('recentActivity');const tables=['kompresor','n2_generator','boiler','wtp','lvmdp','energi','gas','air','kebersihan'];const results=await Promise.all(tables.map(async t=>{try{return (await fetchRecent(t)).map(r=>({...r,modul:t}));}catch{return [];}}));const rows=results.flat().sort((a,b)=>new Date(b.waktu_submit)-new Date(a.waktu_submit)).slice(0,7);target.innerHTML=rows.length?rows.map(r=>`<div class="activity-row"><b>${r.modul.replace('_',' ').toUpperCase()}</b><span>${dateFmt(r.tanggal)} · Shift ${r.shift??'—'}</span><small>${r.pic||'PIC belum diisi'}</small></div>`).join(''):'<div class="empty">Belum ada aktivitas.</div>';}
