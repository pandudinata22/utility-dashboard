const localDate=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
function applyRange(from,to,onChange){document.getElementById('dateFrom').value=localDate(from);document.getElementById('dateTo').value=localDate(to);onChange();}
export function initDateFilter(onChange){
 const now=new Date(),from=document.getElementById('dateFrom'),to=document.getElementById('dateTo');
 document.getElementById('todayLabel').textContent=new Intl.DateTimeFormat('id-ID',{weekday:'long',day:'2-digit',month:'long',year:'numeric'}).format(now);
 const monthStart=new Date(now.getFullYear(),now.getMonth(),1);applyRange(monthStart,now,()=>{});
 document.getElementById('dayButton').addEventListener('click',()=>{const d=new Date();applyRange(d,d,onChange);});
 document.getElementById('weekButton').addEventListener('click',()=>{const d=new Date(),start=new Date(d);start.setDate(d.getDate()-6);applyRange(start,d,onChange);});
 document.getElementById('monthButton').addEventListener('click',()=>{const d=new Date();applyRange(new Date(d.getFullYear(),d.getMonth(),1),d,onChange);});
 from.addEventListener('change',onChange);to.addEventListener('change',onChange);
 return ()=>({from:from.value,to:to.value});
}
