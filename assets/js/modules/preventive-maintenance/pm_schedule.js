import {mount,S,page,table,esc,fmt,fmtNum,badge,estimateRhDate,cleanMeta} from './pm_config.js';

export async function refresh_pm_schedule(){
 await mount(root=>{
  const categories=[...new Set(S.equipment.map(e=>e.category).filter(Boolean))].sort();
  const natural=(a,b)=>String(a||'').localeCompare(String(b||''),'id',{numeric:true,sensitivity:'base'});
  const equipment=[...S.equipment].sort((a,b)=>natural(a.equipment_name,b.equipment_name));
  page(root,'PM Schedule','Kalender seluruh jadwal PM, termasuk estimasi tanggal Running Hour berdasarkan tren pemakaian aktual.',`
   <section class="pmx-panel pmx-schedule-calendar-panel">
    <div class="pmx-panel-head pmx-schedule-head">
     <div><div class="pmx-eyebrow">PLANNING & FORECAST</div><h3>Maintenance Calendar</h3><p>Jadwal Calendar mengikuti due date. Running Hour menggunakan estimasi tanggal berdasarkan median pemakaian harian dari histori RH.</p></div>
     <div class="pmx-calendar-controls"><button type="button" id="pmDistributeAC" class="pmx-distribute-btn">Sebar Cleaning AC</button><button type="button" id="pmPrev" aria-label="Bulan sebelumnya">‹</button><b id="pmMonthLabel"></b><button type="button" id="pmNext" aria-label="Bulan berikutnya">›</button><button type="button" id="pmToday" class="pmx-today-btn">Hari ini</button></div>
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
    <div class="pmx-pagination"><span id="pmPageInfo"></span><div><button type="button" id="pmPagePrev">Sebelumnya</button><button type="button" id="pmPageNext">Berikutnya</button></div></div>
   </section>`);

  const calendar=root.querySelector('#pmCalendar'), label=root.querySelector('#pmMonthLabel'), detail=root.querySelector('#pmDayDetail');
  let cursor=new Date(); cursor.setDate(1); let selectedDate=null; let pageNo=1; const pageSize=15;
  const localIso=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  const events=()=>S.schedule.map(x=>({row:x,date:x.schedule_type==='CALENDAR'?x.due_date:estimateRhDate(x),kind:x.schedule_type==='CALENDAR'?'calendar':'rh'})).filter(x=>x.date).sort((a,b)=>natural(a.row.equipment_name,b.row.equipment_name));
  const allEvents=events();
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
  // Initial AC cleaning load leveling: one unit per weekday (Monday-Friday).
  root.querySelector('#pmDistributeAC').onclick=async()=>{
   const acRows=S.schedule.filter(x=>String(x.category||'').toUpperCase()==='AC' && x.schedule_type==='CALENDAR' && /clean|cleaning|cuci/i.test(String(x.task_title||'')) && !['COMPLETED','INACTIVE'].includes(String(x.status||'').toUpperCase()) && x.occurrence_id);
   if(!acRows.length){alert('Tidak ditemukan occurrence Cleaning AC yang dapat diatur.');return;}
   acRows.sort((a,b)=>natural(a.equipment_name,b.equipment_name)||natural(a.task_title,b.task_title));
   const validDates=acRows.map(x=>x.due_date).filter(Boolean).sort();
   const start=validDates.length?new Date(validDates[0]+'T00:00:00'):new Date();
   const dates=[];let cursorDate=new Date(start);cursorDate.setHours(0,0,0,0);
   while(dates.length<acRows.length){const day=cursorDate.getDay();if(day!==0&&day!==6)dates.push(localIso(cursorDate));cursorDate.setDate(cursorDate.getDate()+1);}
   const preview=acRows.slice(0,5).map((x,i)=>`${x.equipment_name}: ${fmt(dates[i])}`).join('\n');
   if(!confirm(`Sebarkan ${acRows.length} jadwal Cleaning AC, satu unit per hari kerja (Senin-Jumat)?\n\n${preview}${acRows.length>5?'\n…':''}\n\nDue date occurrence aktif akan diperbarui di database. Riwayat execution tidak diubah.`))return;
   const c=(await import('../../services/supabase-client.js')).getClient();
   const failures=[];
   for(let i=0;i<acRows.length;i++){
    const {error}=await c.from('pm_schedule_occurrences').update({due_date:dates[i],estimated_due_date:dates[i]}).eq('id',acRows[i].occurrence_id);
    if(error)failures.push(`${acRows[i].equipment_name}: ${error.message}`);
   }
   if(failures.length){alert(`Sebagian jadwal belum berhasil diperbarui (${failures.length}).\n${failures.slice(0,3).join('\n')}`);return;}
   alert(`${acRows.length} jadwal Cleaning AC berhasil disebar pada hari kerja.`);
   window.dispatchEvent(new CustomEvent('pm:refresh'));
  };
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
   root.querySelector('#pmPagePrev').disabled=pageNo<=1;root.querySelector('#pmPageNext').disabled=pageNo>=pages;
  };
  ['pmSearch','pmCategory','pmEquipment','pmType','pmStatus'].forEach(id=>root.querySelector('#'+id).addEventListener(id==='pmSearch'?'input':'change',()=>{pageNo=1;filter()}));
  root.querySelector('#pmClearFilters').onclick=()=>{['pmSearch','pmCategory','pmEquipment','pmType','pmStatus'].forEach(id=>root.querySelector('#'+id).value='');pageNo=1;filter()};
  root.querySelector('#pmPagePrev').onclick=()=>{pageNo--;filter()};root.querySelector('#pmPageNext').onclick=()=>{pageNo++;filter()};
  filter();
 });
}
