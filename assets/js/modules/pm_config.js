import { getClient } from '../../services/supabase-client.js';
export const S = { equipment: [], tasks: [], executions: [], schedule: [], notifications: [], rh: [], rhRates: {} };
export const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const fmt = v => v ? new Date(v+'T00:00:00').toLocaleDateString('id-ID',{day:'2-digit',month:'short',year:'numeric'}) : '—';
export const fmtNum = v => v == null || !Number.isFinite(Number(v)) ? '—' : Number(v).toLocaleString('id-ID',{maximumFractionDigits:1});
export const cleanMeta = v => { const t=String(v??'').trim(); return !t || /<\s*(?:Merged)?Cell\b|MergedCell|^None$/i.test(t) ? '' : t; };
export const db = () => getClient();
export const statusClass = s => ({NORMAL:'normal',UPCOMING:'upcoming',DUE:'due',OVERDUE:'overdue',COMPLETED:'completed',DATA_UNAVAILABLE:'unavailable',INACTIVE:'inactive'}[String(s||'').toUpperCase()] || 'unknown');
export const statusLabel = s => ({NORMAL:'Normal',UPCOMING:'Upcoming',DUE:'Due',OVERDUE:'Overdue',COMPLETED:'Completed',DATA_UNAVAILABLE:'Data Unavailable',INACTIVE:'Inactive'}[String(s||'').toUpperCase()] || s || '—');
// Helpers shared by PM submodules. These resolve against the live status view data.
export function status(task){
 const rows=S.schedule.filter(x=>x.task_id===task.id);
 const rank={OVERDUE:0,DUE:1,UPCOMING:2,DATA_UNAVAILABLE:3,NORMAL:4,COMPLETED:5,INACTIVE:6};
 const best=rows.sort((a,b)=>(rank[String(a.status||'').toUpperCase()]??99)-(rank[String(b.status||'').toUpperCase()]??99))[0];
 const raw=String(best?.status||'DATA_UNAVAILABLE').toUpperCase();
 return {s:({DUE:'Due',OVERDUE:'Overdue',UPCOMING:'Upcoming',NORMAL:'Normal',COMPLETED:'Completed',DATA_UNAVAILABLE:'Data Unavailable',INACTIVE:'Inactive'})[raw]||raw,raw,occurrences:rows.length};
}
export function rh(equipment){
 if(!equipment) return null;
 const item=S.rh.find(x=>x.equipment_id===equipment.id);
 return item?{value:item.current_rh,at:item.rh_recorded_at,valid:item.rh_is_valid}:null;
}
async function loadRhRates(c){
 const rates={};
 const rhEquipment=S.equipment.filter(e=>e.schedule_type==='RUNNING_HOUR' || e.rh_source_table);
 await Promise.all(rhEquipment.map(async e=>{
  const tableName=e.rh_source_table, valueCol=e.rh_source_column, timeCol=e.rh_timestamp_column, unitCol=e.rh_unit_column;
  if(!tableName||!valueCol||!timeCol) return;
  try{
   let q=c.from(tableName).select(`${valueCol},${timeCol}${unitCol?','+unitCol:''}`).not(valueCol,'is',null).not(timeCol,'is',null).order(timeCol,{ascending:false}).limit(30);
   if(unitCol&&e.rh_unit_value) q=q.eq(unitCol,e.rh_unit_value);
   const {data,error}=await q; if(error||!data||data.length<2) return;
   const points=data.map(r=>({rh:Number(r[valueCol]),at:new Date(r[timeCol]).getTime()})).filter(x=>Number.isFinite(x.rh)&&x.rh>0&&Number.isFinite(x.at)).sort((a,b)=>a.at-b.at);
   const daily=[];
   for(let i=1;i<points.length;i++){const dh=points[i].rh-points[i-1].rh, days=(points[i].at-points[i-1].at)/86400000;if(dh>0&&days>0.03) daily.push(dh/days);}
   if(daily.length){daily.sort((a,b)=>a-b);rates[e.id]=daily[Math.floor(daily.length/2)];}
  }catch(_){ /* Estimasi disembunyikan bila sumber historis tidak tersedia. */ }
 }));
 S.rhRates=rates;
}
export function estimateRhDate(row){
 const rate=S.rhRates[row.equipment_id], current=Number(row.current_rh), due=Number(row.due_rh);
 if(!row.rh_is_valid||!Number.isFinite(rate)||rate<=0||!Number.isFinite(current)||!Number.isFinite(due)||due<=current||!row.rh_recorded_at) return null;
 const days=(due-current)/rate; if(!Number.isFinite(days)||days>730) return null;
 const d=new Date(row.rh_recorded_at); d.setDate(d.getDate()+Math.ceil(days));
 return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}
export async function load(){
 const c=db();
 const requests=await Promise.all([
  c.from('pm_equipment').select('*').eq('active',true).order('equipment_name'),
  c.from('pm_tasks').select('*').eq('active',true).order('task_title'),
  c.from('pm_execution').select('*').order('execution_date',{ascending:false}).order('submitted_at',{ascending:false}).limit(1000),
  c.from('v_pm_schedule_status').select('*').order('due_date',{ascending:true}).limit(3000),
  c.from('v_pm_notification_center').select('*').order('priority',{ascending:true}).limit(500)
 ]);
 const labels=['equipment','tasks','executions','schedule','notifications'];
 requests.forEach((r,i)=>{ if(r.error) throw new Error(`${labels[i]}: ${r.error.message}`); S[labels[i]]=r.data||[]; });
 // Keep task/equipment relation available without relying on an assumed FK alias.
 const eq=new Map(S.equipment.map(x=>[x.id,x])); S.tasks=S.tasks.map(t=>({...t,pm_equipment:eq.get(t.equipment_id)||null})); S.schedule=S.schedule.map(x=>({...x,category:x.category||eq.get(x.equipment_id)?.category||'Lainnya',building:x.building||eq.get(x.equipment_id)?.building||null,area:x.area||eq.get(x.equipment_id)?.area||null}));
 S.rh=[...new Map(S.schedule.filter(x=>x.schedule_type==='RUNNING_HOUR'&&x.current_rh!=null).map(x=>[x.equipment_id,{equipment_id:x.equipment_id,equipment_name:x.equipment_name,equipment_code:x.equipment_code,current_rh:x.current_rh,rh_recorded_at:x.rh_recorded_at,rh_is_valid:x.rh_is_valid}])).values()];
 await loadRhRates(c);
}
export function page(root,title,desc,body){
 const tabs=[['pm-dashboard','Dashboard'],['pm-schedule','Schedule'],['pm-execution','Execution'],['pm-history','History'],['pm-analytics','Analytics'],['pm-task','Task Management'],['pm-notifications','Notification Center']];
 root.innerHTML=`<div class="pmx-wrap"><header class="pmx-hero"><div><span>UTILITY ENGINEERING · MAINTENANCE</span><h2>${title}</h2><p>${desc}</p></div><button class="pmx-refresh" id="pmRefresh">↻ Refresh Data</button></header><nav class="pmx-tabs" aria-label="Navigasi Preventive Maintenance">${tabs.map(([k,n])=>`<button type="button" data-pm-page="${k}" class="${(location.hash||'#pm-dashboard')==='#'+k?'active':''}">${n}</button>`).join('')}</nav>${body}</div>`;
 root.querySelector('#pmRefresh')?.addEventListener('click',()=>window.dispatchEvent(new CustomEvent('pm:refresh')));
 root.querySelectorAll('[data-pm-page]').forEach(b=>b.addEventListener('click',()=>window.dispatchEvent(new CustomEvent('pm:navigate',{detail:b.dataset.pmPage}))));
}
export function badge(s){return `<span class="pmx-status ${statusClass(s)}">${statusLabel(s)}</span>`;}
export function table(rows=S.schedule,limit=12){return `<div class="pmx-table-wrap"><table><thead><tr><th>Equipment</th><th>Task</th><th>Type</th><th>Frequency</th><th>Due</th><th>Current RH</th><th>PIC</th><th>Status</th></tr></thead><tbody>${rows.slice(0,limit).map(x=>`<tr><td><b>${esc(x.equipment_name)}</b><small>${esc([cleanMeta(x.building),cleanMeta(x.area)].filter(Boolean).join(' · '))}</small></td><td><b>${esc(x.task_title)}</b><small>${esc(x.sub_equipment||'')}</small></td><td>${esc(x.schedule_type==='RUNNING_HOUR'?'Running Hour':'Calendar')}</td><td>${esc(x.frequency_original|| (x.interval_hours?x.interval_hours+' H':x.interval_weeks?x.interval_weeks+' minggu':'—'))}</td><td>${x.schedule_type==='RUNNING_HOUR'?fmtNum(x.due_rh)+' H · '+(estimateRhDate(x)?'Est. '+fmt(estimateRhDate(x)):'Estimasi —'):fmt(x.due_date)}</td><td>${x.current_rh==null?'—':fmtNum(x.current_rh)+' H'}</td><td>${esc(x.pic_group||'—')}</td><td>${badge(x.status)}</td></tr>`).join('')||`<tr><td colspan="8" class="pmx-empty">Tidak ada jadwal pada filter ini.</td></tr>`}</tbody></table></div>`;}
export async function mount(fn){const root=document.getElementById('pageView');root.innerHTML='<div class="pmx-loading">Memuat data Preventive Maintenance…</div>';try{await load();fn(root)}catch(e){root.innerHTML=`<div class="pmx-error"><b>Data PM belum dapat dimuat</b><p>${esc(e.message)}</p><small>Pastikan view v_pm_schedule_status dan v_pm_notification_center tersedia serta akses Supabase aktif.</small></div>`;}}
