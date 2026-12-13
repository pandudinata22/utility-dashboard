const localDate=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
export function initDateFilter(onChange){
 const now=new Date(),from=document.getElementById('dateFrom'),to=document.getElementById('dateTo');
 document.getElementById('todayLabel').textContent=new Intl.DateTimeFormat('id-ID',{weekday:'long',day:'2-digit',month:'long',year:'numeric'}).format(now);
 const start=new Date(now);start.setDate(start.getDate()-29);from.value=localDate(start);to.value=localDate(now);
 document.getElementById('todayButton').addEventListener('click',()=>{const d=localDate(new Date());from.value=d;to.value=d;onChange();});
 from.addEventListener('change',onChange);to.addEventListener('change',onChange);
 return ()=>({from:from.value,to:to.value});
}
