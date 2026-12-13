import {checkConnection,countByDate,fetchView,fetchFreshness,fetchRecent} from '../services/supabase-client.js';

const equipment=[['kompresor','Compressor'],['n2_generator','N2 Generator'],['boiler','Boiler'],['wtp','WTP'],['lvmdp','LVMDP']];
const recentTables=['kompresor','n2_generator','boiler','wtp','lvmdp','energi','gas','air','kebersihan'];
const fmt=n=>Number(n||0).toLocaleString('id-ID',{maximumFractionDigits:2});
const dateFmt=v=>v?new Intl.DateTimeFormat('id-ID',{dateStyle:'medium'}).format(new Date(`${v}T00:00:00`)):'—';
const chartInstances={};

function status(msg,state='pending'){
 const el=document.getElementById('databaseStatus');
 el.className=`connection ${state}`;
 el.replaceChildren();
 const dot=document.createElement('i');
 el.append(dot,document.createTextNode(msg));
}
function sum(rows,key='total_pakai'){
 return rows.reduce((a,r)=>a+(Number(r[key])||0),0);
}
function setKpiDefaults(){
 ['kpiEquipment','kpiEnergy','kpiGas','kpiWater','kpiFreshness'].forEach(id=>{document.getElementById(id).textContent='—';});
 ['resourceEnergy','resourceGas','resourceWater'].forEach(id=>{document.getElementById(id).textContent='—';});
}
function showEmpty(id,message){
 const el=document.getElementById(id);el.textContent=message;el.style.display='grid';
}
function renderSingleChart(canvasId,emptyId,rows,label,unit){
 const canvas=document.getElementById(canvasId),empty=document.getElementById(emptyId);
 if(chartInstances[canvasId]){chartInstances[canvasId].destroy();delete chartInstances[canvasId];}
 const valid=rows.filter(r=>r.tanggal&&r.total_pakai!==null&&r.total_pakai!==undefined);
 if(!window.Chart){showEmpty(emptyId,'Chart.js tidak berhasil dimuat.');return;}
 if(!valid.length){showEmpty(emptyId,`Tidak ada data ${label.toLowerCase()} pada periode ini.`);return;}
 empty.style.display='none';
 chartInstances[canvasId]=new Chart(canvas,{type:'line',data:{labels:valid.map(r=>dateFmt(r.tanggal)),datasets:[{label,data:valid.map(r=>Number(r.total_pakai)||0),borderWidth:2,pointRadius:2,pointHoverRadius:4,tension:.28,fill:false}]},options:{responsive:true,maintainAspectRatio:false,interaction:{mode:'index',intersect:false},plugins:{legend:{display:false},tooltip:{callbacks:{label:ctx=>`${fmt(ctx.parsed.y)} ${unit}`}}},scales:{x:{ticks:{maxTicksLimit:7,maxRotation:0}},y:{beginAtZero:true,ticks:{callback:value=>fmt(value)}}}}});
}
function renderEquipmentRows(counts,fresh){
 const tbody=document.getElementById('equipmentRows');tbody.replaceChildren();
 for(let i=0;i<equipment.length;i++){
  const [table,label]=equipment[i],row=fresh.find(x=>x.modul===table),tr=document.createElement('tr');
  const values=[label,fmt(counts[i]),dateFmt(row?.tanggal_terakhir)];
  values.forEach(value=>{const td=document.createElement('td');td.textContent=value;tr.appendChild(td);});
  const td=document.createElement('td'),badge=document.createElement('span');badge.className=`status ${row?.terakhir_input?'ok':'neutral'}`;badge.textContent=row?.terakhir_input?'Data tersedia':'Belum ada data';td.appendChild(badge);tr.appendChild(td);tbody.appendChild(tr);
 }
}
async function renderRecent(){
 const target=document.getElementById('recentActivity');target.replaceChildren();
 const results=await Promise.allSettled(recentTables.map(async table=>(await fetchRecent(table)).map(row=>({...row,modul:table}))));
 const rows=results.flatMap(result=>result.status==='fulfilled'?result.value:[]).sort((a,b)=>new Date(b.waktu_submit||0)-new Date(a.waktu_submit||0)).slice(0,7);
 if(!rows.length){const empty=document.createElement('div');empty.className='empty';empty.textContent='Belum ada aktivitas yang dapat ditampilkan.';target.appendChild(empty);return;}
 rows.forEach(row=>{
  const item=document.createElement('div');item.className='activity-row';
  const title=document.createElement('b');title.textContent=row.modul.replace('_',' ').toUpperCase();
  const meta=document.createElement('span');meta.textContent=`${dateFmt(row.tanggal)} · Shift ${row.shift??'—'}`;
  const pic=document.createElement('small');pic.textContent=row.pic||'PIC belum diisi';
  item.append(title,meta,pic);target.appendChild(item);
 });
}

export async function refreshOverview(getPeriod){
 const {from,to}=getPeriod();
 if(from&&to&&from>to){status('Periode tanggal tidak valid','error');setKpiDefaults();return;}
 try{
  status('Menghubungkan Supabase…');
  await checkConnection();
  const counts=await Promise.all(equipment.map(([table])=>countByDate(table,from,to)));
  const [energy,gas,water,fresh]=await Promise.all([
   fetchView('v_energi_harian',from,to),fetchView('v_gas_harian',from,to),fetchView('v_air_harian',from,to),fetchFreshness()
  ]);
  const totals={energy:sum(energy),gas:sum(gas),water:sum(water)};
  document.getElementById('kpiEquipment').textContent=fmt(counts.reduce((a,b)=>a+b,0));
  document.getElementById('kpiEnergy').textContent=`${fmt(totals.energy)} kWh`;
  document.getElementById('kpiGas').textContent=`${fmt(totals.gas)} m³`;
  document.getElementById('kpiWater').textContent=`${fmt(totals.water)} m³`;
  document.getElementById('resourceEnergy').textContent=`${fmt(totals.energy)} kWh`;
  document.getElementById('resourceGas').textContent=`${fmt(totals.gas)} m³`;
  document.getElementById('resourceWater').textContent=`${fmt(totals.water)} m³`;
  renderEquipmentRows(counts,fresh);
  const active=fresh.filter(row=>row.terakhir_input).length;
  document.getElementById('kpiFreshness').textContent=`${active}/${fresh.length}`;
  renderSingleChart('energyChart','energyEmpty',energy,'Energy','kWh');
  renderSingleChart('gasChart','gasEmpty',gas,'Gas','m³');
  renderSingleChart('waterChart','waterEmpty',water,'Water','m³');
  await renderRecent();
  status('Supabase terhubung','connected');
 }catch(err){
  console.error('Overview refresh failed:',err);
  status('Gagal memuat data Overview','error');
  setKpiDefaults();
  ['energyEmpty','gasEmpty','waterEmpty'].forEach(id=>showEmpty(id,'Data gagal dimuat. Periksa koneksi atau izin akses Supabase.'));
  const tbody=document.getElementById('equipmentRows');tbody.innerHTML='<tr><td colspan="4" class="empty">Data gagal dimuat.</td></tr>';
  document.getElementById('recentActivity').textContent='Data aktivitas gagal dimuat.';
 }
}
