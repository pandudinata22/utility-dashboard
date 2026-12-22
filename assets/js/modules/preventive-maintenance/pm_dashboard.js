import {mount,S,page,table,badge,fmt,fmtNum,esc} from './pm_config.js';
export async function refresh_pm_dashboard(){await mount(root=>{
 const s=S.schedule, count=k=>s.filter(x=>x.status===k).length;
 const dueOcc=s.filter(x=>['DUE','OVERDUE'].includes(x.status));
 const month=new Date(); const monthStart=new Date(month.getFullYear(),month.getMonth(),1).toISOString().slice(0,10),monthEnd=new Date(month.getFullYear(),month.getMonth()+1,0).toISOString().slice(0,10);
 const dueInPeriod=s.filter(x=>x.schedule_type==='CALENDAR' ? x.due_date>=monthStart&&x.due_date<=monthEnd : x.schedule_type==='RUNNING_HOUR' ? x.estimated_due_date>=monthStart&&x.estimated_due_date<=monthEnd : false);
 const punctualExecutionIds=new Set(S.executions.filter(x=>String(x.punctuality||'').toUpperCase()==='ON_TIME').map(x=>x.id));
 const completed=dueInPeriod.filter(x=>x.completed_execution_id&&punctualExecutionIds.has(x.completed_execution_id)).length;
 const compliance=dueInPeriod.length?Math.round(completed/dueInPeriod.length*100):null;
 const priority=s.filter(x=>['OVERDUE','DUE','UPCOMING','DATA_UNAVAILABLE'].includes(x.status)).sort((a,b)=>({OVERDUE:0,DUE:1,DATA_UNAVAILABLE:2,UPCOMING:3}[a.status]-({OVERDUE:0,DUE:1,DATA_UNAVAILABLE:2,UPCOMING:3}[b.status])));
 const cats=[...new Set(s.map(x=>x.category).filter(Boolean))].map(c=>({name:c,rows:s.filter(x=>x.category===c),worst:['OVERDUE','DUE','UPCOMING','DATA_UNAVAILABLE','NORMAL','COMPLETED'].find(k=>s.some(x=>x.category===c&&x.status===k))||'NORMAL'}));
 page(root,'Preventive Maintenance','Kesimpulan kondisi PM, prioritas pekerjaan, dan kesiapan equipment.',`
 <section class="pmx-filterline"><span>Periode</span><select id="pmPeriod"><option value="month">Bulan ini</option><option value="all">Semua jadwal aktif</option></select><span class="pmx-updated">Data berdasarkan status occurrence dari database</span></section>
 <section class="pmx-kpis">
 <article class="pmx-kpi pmx-kpi-primary"><small>PM Compliance · Bulan ini</small><strong>${compliance===null?'Belum ada data':compliance+'%'}</strong><span>${completed} PM on-time dari ${dueInPeriod.length} occurrence periode ini</span></article>
 <article class="pmx-kpi"><small>Overdue</small><strong class="danger">${count('OVERDUE')}</strong><span>Pekerjaan melewati target</span></article>
 <article class="pmx-kpi"><small>Due</small><strong class="warn">${count('DUE')}</strong><span>Harus dikerjakan sekarang</span></article>
 <article class="pmx-kpi"><small>Upcoming</small><strong>${count('UPCOMING')}</strong><span>Segera masuk periode PM</span></article>
 <article class="pmx-kpi"><small>Completed</small><strong class="success">${count('COMPLETED')}</strong><span>Occurrence selesai</span></article>
 </section>
 <section class="pmx-conclusion"><div class="pmx-conclusion-icon">✓</div><div><small>KESIMPULAN KONDISI PM</small><h3>${count('OVERDUE')?'Ada '+count('OVERDUE')+' pekerjaan overdue yang harus diprioritaskan.':count('DUE')?'Ada '+count('DUE')+' pekerjaan jatuh tempo hari ini.':count('UPCOMING')?`Belum ada pekerjaan overdue atau due. ${count('UPCOMING')} pekerjaan masuk kategori upcoming.`:'Tidak ada pekerjaan yang membutuhkan perhatian saat ini.'}</h3><p>${count('DATA_UNAVAILABLE')?count('DATA_UNAVAILABLE')+' occurrence belum dapat dinilai karena data RH tidak tersedia.':'Status dihitung dari jadwal dan data aktual yang tersedia di database.'}</p></div></section>
 <section class="pmx-two-col"><article class="pmx-panel"><div class="pmx-panel-head"><div><h3>Priority Attention</h3><p>Daftar pekerjaan yang perlu ditindaklanjuti lebih dulu.</p></div><button class="pmx-text-btn" data-pm-page="pm-schedule">Lihat Schedule →</button></div>${table(priority,6)}</article>
 <article class="pmx-panel"><div class="pmx-panel-head"><div><h3>Equipment Overview</h3><p>Status terburuk dari occurrence setiap kategori.</p></div></div><div class="pmx-category-list">${cats.map(c=>`<div class="pmx-category-row"><div><b>${esc(c.name)}</b><small>${c.rows.length} occurrence · ${new Set(c.rows.map(x=>x.equipment_id)).size} equipment</small></div>${badge(c.worst)}</div>`).join('')||'<div class="pmx-empty">Belum ada equipment aktif.</div>'}</div></article></section>
 <section class="pmx-panel"><div class="pmx-panel-head"><div><h3>Running Hour Monitoring</h3><p>RH terakhir dan validitas data untuk equipment berbasis running hour.</p></div><button class="pmx-text-btn" data-pm-page="pm-schedule">Buka Schedule →</button></div><div class="pmx-rh-grid">${S.rh.map(x=>`<div class="pmx-rh-card"><b>${esc(x.equipment_name)}</b><strong>${fmtNum(x.current_rh)} <small>H</small></strong><span class="${x.rh_is_valid?'good':'bad'}">${x.rh_is_valid?'Data valid':'Data tidak valid'}</span><small>Update: ${x.rh_recorded_at?new Date(x.rh_recorded_at).toLocaleString('id-ID'):'—'}</small></div>`).join('')||'<div class="pmx-empty">Belum ada data Running Hour yang valid.</div>'}</div></section>`);
 root.querySelectorAll('[data-pm-page]').forEach(b=>b.addEventListener('click',()=>window.dispatchEvent(new CustomEvent('pm:navigate',{detail:b.dataset.pmPage}))));
 root.querySelector('#pmPeriod')?.addEventListener('change',e=>{if(e.target.value==='all'){const k=root.querySelector('.pmx-kpi-primary span');if(k)k.textContent='Ringkasan seluruh occurrence aktif';}});
 });}
