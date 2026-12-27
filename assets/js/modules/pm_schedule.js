import {mount,S,page,table,esc,fmt,fmtNum,badge,estimateRhDate,cleanMeta} from './pm_config.js';

export async function refresh_pm_schedule(){
 await mount(root=>{
  const categories=[...new Set(S.equipment.map(e=>e.category).filter(Boolean))].sort();
  const natural=(a,b)=>String(a||'').localeCompare(String(b||''),'id',{numeric:true,sensitivity:'base'});
  const equipment=[...S.equipment].sort((a,b)=>natural(a.equipment_name,b.equipment_name));
  page(root,'PM Schedule','Kalender dan proyeksi service PM berdasarkan due date serta estimasi Running Hour.',`
   <section class="pmx-panel pmx-horizon-panel">
    <div class="pmx-panel-head pmx-horizon-head"><div><div class="pmx-eyebrow">SERVICE FORECAST</div><h3>Days to Next Service</h3><p>Posisi jadwal terhadap hari ini. Titik di kiri garis Hari Ini menunjukkan pekerjaan overdue; titik di kanan menunjukkan service yang akan datang.</p></div>
     <div class="pmx-horizon-controls"><label>Horizon <select id="pmHorizon"><option value="30">30 hari</option><option value="60">2 bulan</option><option value="90" selected>3 bulan</option></select></label><span id="pmHorizonSummary"></span></div>
    </div>
    <div class="pmx-horizon-legend"><span><i class="calendar"></i>Calendar</span><span><i class="rh-est"></i>Estimasi RH</span><span><i class="completed"></i>Completed</span><span><i class="overdue"></i>Overdue</span><small>◆ Overdue lebih dari 30 hari</small></div>
    <div id="pmHorizonChart" class="pmx-horizon-chart"></div>
   </section>
   <section class="pmx-panel pmx-schedule-calendar-panel">
    <div class="pmx-panel-head pmx-schedule-head">
     <div><div class="pmx-eyebrow">PLANNING & FORECAST</div><h3>Maintenance Calendar</h3><p>Jadwal Calendar mengikuti due date. Running Hour menggunakan estimasi tanggal berdasarkan median pemakaian harian dari histori RH.</p></div>
     <div class="pmx-calendar-controls"><button type="button" id="pmPrev" aria-label="Bulan sebelumnya">‹</button><b id="pmMonthLabel"></b><button type="button" id="pmNext" aria-label="Bulan berikutnya">›</button><button type="button" id="pmToday" class="pmx-today-btn">Hari ini</button></div>
    </div>
    <div class="pmx-calendar-toolbar">
     <div class="pmx-calendar-legend"><span><i class="calendar"></i>Calendar</span><span><i class="rh-est"></i>Estimasi RH</span><span><i class="completed"></i>Completed</span><span><i class="overdue"></i>Overdue</span></div>
     <div class="pmx-calendar-mode"><span>Mode tampilan</span><b>Bulanan</b></div>
    </div>
    <div class="pmx-calendar" id="pmCalendar"></div>
    <div class="pmx-calendar-foot"><span id="pmCalendarCount"></span><span>Estimasi RH merupakan acuan perencanaan, bukan due date tetap.</span></div>
    <div class="pmx-day-detail" id="pmDayDetail"><div class="pmx-day-empty"><b>Pilih tanggal pada kalender</b><span>Detail pekerjaan akan ditampilkan di sini.</span></div></div>
   </section>
   <section class="pmx-panel pmx-schedule-list-panel">
    <div class="pmx-panel-head"><div><div class="pmx-eyebrow">OCCURRENCE REGISTER</div><h3>Schedule List</h3><p>Temukan jadwal dengan filter dan pencarian. Daftar dibatasi per halaman agar mudah dibaca.</p></div><span class="pmx-result-total" id="pmResultTotal"></span></div>
    <div class="pmx-schedule-filters">
     <label class="pmx-searchbox"><span>⌕</span><input id="pmSearch" placeholder="Cari equipment, task, area…"></label>
     <select id="pmCategory"><option value="">Semua kategori</option>${categories.map(x=>`<option value="${esc(x)}">${esc(x)}</option>`).join('')}</select>
     <select id="pmEquipment"><option value="">Semua equipment</option>${equipment.map(x=>`<option value="${esc(x.id)}">${esc(x.equipment_name)}</option>`).join('')}</select>
     <select id="pmType"><option value="">Semua tipe jadwal</option><option value="CALENDAR">Calendar</option><option value="RUNNING_HOUR">Running Hour</option></select>
     <select id="pmStatus"><option value="">Semua status</option>${['OVERDUE','DUE','UPCOMING','NORMAL','COMPLETED','DATA_UNAVAILABLE','INACTIVE'].map(x=>`<option value="${x}">${x.replaceAll('_',' ')}</option>`).join('')}</select>
     <button type="button" id="pmClearFilters" class="pmx-clear-filter">Reset filter</button>
    </div>
    <div class="pmx-schedule-summary" id="pmListSummary"></div>
    <div id="pmScheduleTable"></div>
    <div class="pmx-pagination"><span id="pmPageInfo"></span><nav class="pmx-page-numbers" id="pmPageNumbers" aria-label="Navigasi halaman"></nav></div>
   </section>`);

  const calendar=root.querySelector('#pmCalendar'), label=root.querySelector('#pmMonthLabel'), detail=root.querySelector('#pmDayDetail');
  let cursor=new Date(); cursor.setDate(1); let selectedDate=null; let pageNo=1; const pageSize=15;
  const localIso=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  const todayIso=localIso(new Date());
  const events=()=>S.schedule.map(x=>({row:x,date:x.schedule_type==='CALENDAR'?x.due_date:estimateRhDate(x),kind:x.schedule_type==='CALENDAR'?'calendar':'rh'})).filter(x=>x.date).sort((a,b)=>natural(a.row.equipment_name,b.row.equipment_name));
  const allEvents=events();
  const renderHorizon=()=>{
   const horizon=Number(root.querySelector('#pmHorizon').value)||90;
   const today=new Date(todayIso+'T00:00:00');
   const min=-30,max=horizon,span=max-min;
   const visible=allEvents.map(e=>({...e,offset:Math.round((new Date(e.date+'T00:00:00')-today)/86400000)})).filter(e=>e.offset>=min&&e.offset<=max&&!['INACTIVE'].includes(String(e.row.status||'').toUpperCase()));
   const cats=[...new Set(S.equipment.map(e=>e.category).filter(Boolean))].sort(natural);
   const rows=cats.map(category=>({name:category,items:visible.filter(e=>e.row.category===category)})).filter(x=>x.items.length);
   const left=((0-min)/span)*100;
   const ticks=[-30,-7,0,14,28,42,56,70,84,90].filter(v=>v>=min&&v<=max);
   root.querySelector('#pmHorizonSummary').textContent=`${visible.length} jadwal dalam rentang tampilan`;
   root.querySelector('#pmHorizonChart').innerHTML=`<div class="pmx-horizon-axis"><span class="pmx-horizon-axis-label">Equipment category</span><div class="pmx-horizon-track-axis">${ticks.map(v=>`<span style="left:${((v-min)/span)*100}%"><b>${v===0?'Hari ini':(v>0?'+':'')+v}</b></span>`).join('')}<i style="left:${left}%"></i></div></div>${rows.map(group=>`<div class="pmx-horizon-row"><b class="pmx-horizon-category">${esc(group.name)}</b><div class="pmx-horizon-track">${ticks.map(v=>`<i class="pmx-horizon-gridline" style="left:${((v-min)/span)*100}%"></i>`).join('')}<i class="pmx-horizon-today" style="left:${left}%"></i>${group.items.map(e=>{const st=String(e.row.status||'').toLowerCase().replaceAll('_','-');const x=((e.offset-min)/span)*100;return `<button type="button" class="pmx-horizon-dot ${e.kind} ${st}" style="left:${x}%" title="${esc(e.row.equipment_name)} · ${esc(e.row.task_title)} · ${fmt(e.date)}" data-horizon-date="${e.date}"><span>${e.kind==='rh'?'○':'◆'}</span></button>`}).join('')}</div></div>`).join('')||'<div class="pmx-empty">Tidak ada jadwal pada horizon ini.</div>'}<div class="pmx-horizon-axis-foot"><span>30 hari sebelumnya</span><span>Hari ini</span><span>${horizon} hari ke depan</span></div>`;
   root.querySelectorAll('[data-horizon-date]').forEach(b=>b.addEventListener('click',()=>{const d=b.dataset.horizonDate;cursor=new Date(d+'T00:00:00');cursor.setDate(1);renderCalendar();showDay(d);root.querySelector('#pmCalendar').scrollIntoView({behavior:'smooth',block:'center'});}));
  };
  root.querySelector('#pmHorizon').addEventListener('change',renderHorizon);
  renderHorizon();
  const showDay=date=>{
   selectedDate=date;
   const rows=allEvents.filter(e=>e.date===date).sort((a,b)=>String(a.row.status).localeCompare(String(b.row.status)));
   detail.innerHTML=`<div class="pmx-day-detail-head"><div><b>${fmt(date)}</b><span>${rows.length} pekerjaan terjadwal / estimasi</span></div><span class="pmx-day-detail-tag">Rencana pekerjaan</span></div>${rows.length?`<div class="pmx-day-events">${rows.map(({row,kind})=>`<article class="pmx-day-event"><span class="pmx-event-mark ${kind}"></span><div class="pmx-day-event-main"><b>${esc(row.task_title)}</b><span>${esc(row.equipment_name)}${cleanMeta(row.area)?' · '+esc(cleanMeta(row.area)):''}</span><small>${kind==='rh'?'Estimasi Running Hour':'Jadwal Calendar'} · ${esc(row.frequency_original||'')}</small></div>${badge(row.status)}</article>`).join('')}</div>`:'<div class="pmx-day-empty"><b>Tidak ada pekerjaan</b><span>Tidak ada due date Calendar atau estimasi RH pada tanggal ini.</span></div>'}`;
   calendar.querySelectorAll('[data-date]').forEach(b=>b.classList.toggle('selected',b.dataset.date===date));
  };
  const renderCalendar=()=>{
   const y=cursor.getFullYear(),m=cursor.getMonth(),first=new Date(y,m,1),start=new Date(y,m,1-first.getDay());
   label.textContent=cursor.toLocaleDateString('id-ID',{month:'long',year:'numeric'});
   const days=['Min','Sen','Sel','Rab','Kam','Jum','Sab']; let html=days.map(d=>`<div class="pmx-cal-weekday">${d}</div>`).join('');
   let monthCount=0;
   for(let i=0;i<42;i++){
    const d=new Date(start);d.setDate(start.getDate()+i);const iso=localIso(d);const dayEvents=allEvents.filter(e=>e.date===iso);if(d.getMonth()===m)monthCount+=dayEvents.length;
    const visible=dayEvents.slice(0,2);
    html+=`<button type="button" class="pmx-cal-day ${d.getMonth()!==m?'muted':''} ${iso===localIso(new Date())?'today':''} ${selectedDate===iso?'selected':''}" data-date="${iso}"><span class="pmx-cal-date">${d.getDate()}</span><span class="pmx-cal-events">${visible.map(e=>`<i class="pmx-cal-event ${e.kind} ${String(e.row.status).toLowerCase().replaceAll('_','-')}" title="${esc(e.row.equipment_name)} · ${esc(e.row.task_title)}"><em>${e.kind==='rh'?'RH':'PM'}</em> ${esc(e.row.equipment_name.replace(/^(Air Compressor|N2|Nitrogen Generator)\s*/i,'').slice(0,15))}</i>`).join('')}${dayEvents.length>2?`<small>+${dayEvents.length-2} lainnya</small>`:''}</span></button>`;
   }
   calendar.innerHTML=html;
   calendar.querySelectorAll('[data-date]').forEach(b=>b.addEventListener('click',()=>showDay(b.dataset.date)));
   root.querySelector('#pmCalendarCount').textContent=`${monthCount} jadwal / estimasi pada bulan ini`;
   if(selectedDate) showDay(selectedDate);
  };
  root.querySelector('#pmPrev').onclick=()=>{cursor.setMonth(cursor.getMonth()-1);renderCalendar()};
  root.querySelector('#pmNext').onclick=()=>{cursor.setMonth(cursor.getMonth()+1);renderCalendar()};
  root.querySelector('#pmToday').onclick=()=>{cursor=new Date();cursor.setDate(1);showDay(localIso(new Date()));renderCalendar()};
  renderCalendar();

  const filter=()=>{
   const q=root.querySelector('#pmSearch').value.trim().toLowerCase(),cat=root.querySelector('#pmCategory').value,eq=root.querySelector('#pmEquipment').value,tp=root.querySelector('#pmType').value,st=root.querySelector('#pmStatus').value;
   const rows=S.schedule.filter(x=>(!q||`${x.equipment_name} ${x.task_title} ${x.sub_equipment||''} ${cleanMeta(x.area)} ${cleanMeta(x.building)}`.toLowerCase().includes(q))&&(!cat||x.category===cat)&&(!eq||x.equipment_id===eq)&&(!tp||x.schedule_type===tp)&&(!st||x.status===st));
   rows.sort((a,b)=>{const da=a.schedule_type==='CALENDAR'?a.due_date:estimateRhDate(a),db=b.schedule_type==='CALENDAR'?b.due_date:estimateRhDate(b);return String(da||'9999').localeCompare(String(db||'9999'));});
   const counts={OVERDUE:0,DUE:0,UPCOMING:0,NORMAL:0,COMPLETED:0,DATA_UNAVAILABLE:0,INACTIVE:0};rows.forEach(x=>counts[x.status]=(counts[x.status]||0)+1);
   root.querySelector('#pmResultTotal').textContent=`${rows.length.toLocaleString('id-ID')} jadwal`;
   root.querySelector('#pmListSummary').innerHTML=[['Overdue',counts.OVERDUE,'overdue'],['Due',counts.DUE,'due'],['Upcoming',counts.UPCOMING,'upcoming'],['Normal',counts.NORMAL,'normal'],['Completed',counts.COMPLETED,'completed']].map(([n,v,c])=>`<span><i class="${c}"></i><b>${v}</b>${n}</span>`).join('');
   const pages=Math.max(1,Math.ceil(rows.length/pageSize));pageNo=Math.min(pageNo,pages);const shown=rows.slice((pageNo-1)*pageSize,pageNo*pageSize);
   const tableRows=shown.map(x=>({...x,building:cleanMeta(x.building),area:cleanMeta(x.area),_dueDisplay:x.schedule_type==='RUNNING_HOUR'?(estimateRhDate(x)?`Est. ${fmt(estimateRhDate(x))}`:'Estimasi belum tersedia'):fmt(x.due_date)}));
   root.querySelector('#pmScheduleTable').innerHTML=table(tableRows,pageSize).replace(/<th>Due<\/th>/,'<th>Due / Estimasi</th>').replace(/<td>(?:—|\d{1,2} [A-Za-z]{3} \d{4}|[\d.,]+ H)<\/td>/g,(m)=>m);
   // Re-render due cells with readable estimated dates while retaining the shared table layout.
   const trs=root.querySelectorAll('#pmScheduleTable tbody tr');
   shown.forEach((x,i)=>{
    const cell=trs[i]?.children?.[4];if(cell)cell.innerHTML=x.schedule_type==='RUNNING_HOUR'?`${estimateRhDate(x)?'≈ '+fmt(estimateRhDate(x)):'<span class="pmx-muted">Belum cukup histori RH</span>'}<small>${fmtNum(x.due_rh)} H target</small>`:`${fmt(x.due_date)}<small>Due date</small>`;
    if(trs[i]){const action=document.createElement('td');action.innerHTML=`<button type="button" class="pmx-edit-frequency" data-occurrence="${esc(x.occurrence_id)}">Edit frekuensi</button>`;trs[i].appendChild(action);}
   });
   const head=root.querySelector('#pmScheduleTable thead tr');if(head&&!head.querySelector('[data-frequency-head]'))head.insertAdjacentHTML('beforeend','<th data-frequency-head>Pengaturan</th>');
   root.querySelectorAll('.pmx-edit-frequency').forEach(btn=>btn.addEventListener('click',async()=>{
    const row=S.schedule.find(x=>x.occurrence_id===btn.dataset.occurrence);if(!row)return;
    const task=S.tasks.find(t=>t.id===row.task_id);if(!task){alert('Master task tidak ditemukan.');return;}
    const rh=row.schedule_type==='RUNNING_HOUR';
    const oldValue=Number(rh?(task.interval_hours??row.interval_hours):(task.interval_weeks??row.interval_weeks))||0;
    const answer=prompt(rh?'Frekuensi baru (Running Hour):':'Frekuensi baru (minggu):',String(oldValue));
    if(answer===null)return;const next=Number(answer);
    if(!Number.isFinite(next)||next<=0){alert('Frekuensi harus berupa angka lebih besar dari 0.');return;}
    if(!confirm(`Frekuensi task “${row.task_title}” akan diubah dari ${oldValue} menjadi ${next} ${rh?'H':'minggu'}.\nPerubahan berlaku untuk semua equipment yang memakai master task ini. Due akan dihitung ulang. Lanjutkan?`))return;
    const c=(await import('../../services/supabase-client.js')).getClient();
    const taskPatch=rh?{interval_hours:next,frequency_original:`${next} H`}:{interval_weeks:next,frequency_original:`${next} minggu`};
    const {error:taskError}=await c.from('pm_tasks').update(taskPatch).eq('id',row.task_id);
    if(taskError){alert(`Gagal memperbarui master frekuensi: ${taskError.message}`);return;}
    const targets=S.schedule.filter(x=>x.task_id===row.task_id&&!['COMPLETED','INACTIVE'].includes(String(x.status||'').toUpperCase())&&x.occurrence_id);
    const errors=[];
    for(const target of targets){
     let patch;
     if(rh){const current=Number(target.current_rh);if(!Number.isFinite(current)||current<=0){errors.push(`${target.equipment_name}: RH belum valid`);continue;}patch={due_rh:current+next};}
     else{if(!target.due_date){errors.push(`${target.equipment_name}: due date tidak tersedia`);continue;}const anchor=new Date(target.due_date+'T00:00:00');anchor.setDate(anchor.getDate()-oldValue*7);anchor.setDate(anchor.getDate()+next*7);patch={due_date:localIso(anchor)};}
     const {error}=await c.from('pm_schedule_occurrences').update(patch).eq('id',target.occurrence_id);if(error)errors.push(`${target.equipment_name}: ${error.message}`);
    }
    if(errors.length){alert(`Master frekuensi tersimpan, tetapi ada occurrence yang belum berhasil diperbarui:\n${errors.slice(0,5).join('\n')}`);return;}
    alert('Frekuensi dan due schedule berhasil diperbarui.');window.dispatchEvent(new CustomEvent('pm:refresh'));
   }));
   root.querySelector('#pmPageInfo').textContent=rows.length?`Menampilkan ${(pageNo-1)*pageSize+1}–${Math.min(pageNo*pageSize,rows.length)} dari ${rows.length} jadwal`:'Tidak ada jadwal yang sesuai filter';
   const pager=root.querySelector('#pmPageNumbers');
   const windowSize=5; let start=Math.max(1,pageNo-Math.floor(windowSize/2)); let end=Math.min(pages,start+windowSize-1); start=Math.max(1,end-windowSize+1);
   let pagerHtml='';
   if(start>1) pagerHtml+=`<button type="button" data-page="1" aria-label="Halaman 1">1</button>${start>2?'<span class="pmx-page-ellipsis">…</span>':''}`;
   for(let n=start;n<=end;n++) pagerHtml+=`<button type="button" data-page="${n}" class="${n===pageNo?'active':''}" ${n===pageNo?'aria-current="page"':''}>${n}</button>`;
   if(end<pages) pagerHtml+=`${end<pages-1?'<span class="pmx-page-ellipsis">…</span>':''}<button type="button" data-page="${pages}" aria-label="Halaman ${pages}">${pages}</button>`;
   pager.innerHTML=pagerHtml;
   pager.querySelectorAll('button[data-page]').forEach(btn=>btn.addEventListener('click',()=>{pageNo=Number(btn.dataset.page);filter();}));
  };
  ['pmSearch','pmCategory','pmEquipment','pmType','pmStatus'].forEach(id=>root.querySelector('#'+id).addEventListener(id==='pmSearch'?'input':'change',()=>{pageNo=1;filter()}));
  root.querySelector('#pmClearFilters').onclick=()=>{['pmSearch','pmCategory','pmEquipment','pmType','pmStatus'].forEach(id=>root.querySelector('#'+id).value='');pageNo=1;filter()};

  filter();
 });
}
