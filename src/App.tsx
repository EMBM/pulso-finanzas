import { useEffect, useMemo, useRef, useState } from 'react';
import { CloudAccount, hasCloudConfig, type AccountInfo } from './cloud';
import { actualDate, daysToDue, dueDescription, isPaid, isPending, type PaymentStatus } from './payments';
import { containsDate, daysInPeriod, getDatePeriod, paydayOfMonth, serviceMonthForDate, shiftMonth, type PeriodView } from './payCycle';
import type { FormEvent } from 'react';
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid, PieChart, Pie, Cell } from 'recharts';
import { Wallet, LayoutDashboard, ReceiptText, ChartNoAxesCombined, Target, Repeat2, Settings, Plus, Trash2, Pencil, ChevronLeft, ChevronRight, Download, Upload, Sun, Moon, CalendarClock, CheckCircle2, Bell, Clock3 } from 'lucide-react';

type Kind = 'expense'|'income';
type Transaction = {
 id:string;date:string;type:Kind;category:string;amount:number;title:string;note:string;
 recurringId?:string;status?:PaymentStatus;paidAt?:string;
 installmentNumber?:number;installmentsTotal?:number;dueDateConfirmed?:boolean;
};
type Category = {id:string;name:string;color:string;budget:number};
type Fixed = {id:string;name:string;category:string;amount:number;day:number;active:boolean;start:string};
type PlannedIncome = {id:string;title:string;amount:number;date:string;note:string;actualTransactionId?:string};
type Data = {
 salary:number;goal:number;dark:boolean;categories:Category[];transactions:Transaction[];fixed:Fixed[];
 plannedIncomes?:PlannedIncome[];
 reminderSettings?:{emailEnabled:boolean;daysBefore:number};
 payday?:number;
 periodView?:PeriodView;
};
type Tab = 'dashboard'|'transactions'|'bills'|'planned'|'analytics'|'budgets'|'fixed'|'settings';
const initial:Data = {salary:0,goal:0,dark:false,transactions:[],fixed:[],plannedIncomes:[],reminderSettings:{emailEnabled:false,daysBefore:3},payday:29,periodView:'payroll',categories:[
{id:'hogar',name:'Hogar',color:'#8b82f6',budget:0},{id:'mercado',name:'Mercado',color:'#20ad9a',budget:0},
{id:'comida',name:'Comida',color:'#f6a249',budget:0},{id:'transporte',name:'Transporte',color:'#6ca8f4',budget:0},
{id:'ocio',name:'Ocio',color:'#ee7eae',budget:0},{id:'salud',name:'Salud y gimnasio',color:'#63c599',budget:0},
{id:'servicios',name:'Servicios',color:'#bd98eb',budget:0},{id:'otros',name:'Otros',color:'#9aa9c1',budget:0}]};
const key='pulso-finanzas-v2';
const today=()=>new Date().toLocaleDateString('en-CA');
const monthNow=()=>today().slice(0,7);
const money=(n:number)=>new Intl.NumberFormat('es-CO',{style:'currency',currency:'COP',maximumFractionDigits:0}).format(n);
const n=(x:unknown)=>Math.max(0,Math.round(Number(x)||0));
const id=()=>crypto.randomUUID();
const moveMonth=shiftMonth;
const friendlyMonth=(m:string)=>new Intl.DateTimeFormat('es-CO',{month:'long',year:'numeric'}).format(new Date(m+'-01T12:00:00'));
const load=():Data=>{try{const d=JSON.parse(localStorage.getItem(key)||'null');return d&&Array.isArray(d.transactions)&&Array.isArray(d.categories)&&Array.isArray(d.fixed)?d:initial}catch{return initial}};
const tabs:{id:Tab;label:string;icon:typeof Wallet}[]=[
{id:'dashboard',label:'Resumen',icon:LayoutDashboard},{id:'transactions',label:'Movimientos',icon:ReceiptText},
{id:'bills',label:'Vencimientos',icon:Clock3},
{id:'planned',label:'Ingresos previstos',icon:CalendarClock},
{id:'analytics',label:'Analítica',icon:ChartNoAxesCombined},{id:'budgets',label:'Presupuestos',icon:Target},
{id:'fixed',label:'Gastos fijos',icon:Repeat2},{id:'settings',label:'Configuración',icon:Settings}];
function download(name:string,text:string,mime:string){const url=URL.createObjectURL(new Blob([text],{type:mime}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),300);}
const Stat=({title,value,desc}:{title:string;value:number;desc:string})=><div className="card stat"><span className="muted">{title}</span><strong>{money(value)}</strong><small className="muted">{desc}</small></div>;
export default function App(){
 if(hasCloudConfig) return <CloudAccount blankData={initial} readLocal={load} localKey={key}
   renderDashboard={(cloudData, onChanged, account) =>
     <FinanceDashboard initialData={cloudData} persistData={onChanged} account={account}/>}/>;
 return <FinanceDashboard/>;
}
function FinanceDashboard({initialData,persistData,account}: {
 initialData?:Data;
 persistData?:(d:Data)=>void;
 account?:AccountInfo;
}){
 const [data,setData]=useState<Data>(()=>initialData??load());
 const initialized=useRef(false);
 const [tab,setTab]=useState<Tab>('dashboard');
 const [month,setMonth]=useState(()=>initialData?.periodView==='payroll' ? serviceMonthForDate(today(),initialData?.payday??29) : monthNow());
 const [query,setQuery]=useState('');
 const [filter,setFilter]=useState<'all'|Kind>('all');
 const [edit,setEdit]=useState<string|null>(null);
 const [modal,setModal]=useState(false);
 const [kind,setKind]=useState<Kind>('expense');
 const [title,setTitle]=useState('');
 const [amount,setAmount]=useState('');
 const [date,setDate]=useState(today());
 const [category,setCategory]=useState('hogar');
 const [note,setNote]=useState('');
 const [txStatus,setTxStatus]=useState<PaymentStatus>('pending');
 const [txInstallmentNumber,setTxInstallmentNumber]=useState('1');
 const [txInstallmentsTotal,setTxInstallmentsTotal]=useState('');
 const [dueDateConfirmed,setDueDateConfirmed]=useState(false);

 const [fixedEdit,setFixedEdit]=useState<string|null>(null);
 const [fixedOpen,setFixedOpen]=useState(false);
 const [fixedName,setFixedName]=useState('');
 const [fixedAmount,setFixedAmount]=useState('');
 const [fixedDay,setFixedDay]=useState(1);
 const [fixedCategory,setFixedCategory]=useState('hogar');
 const [forecastOpen,setForecastOpen]=useState(false);
 const [forecastEdit,setForecastEdit]=useState<string|null>(null);
 const [forecastTitle,setForecastTitle]=useState('');
 const [forecastAmount,setForecastAmount]=useState('');
 const [forecastDate,setForecastDate]=useState('2026-12-20');
 const [forecastNote,setForecastNote]=useState('');
 useEffect(()=>{
   if(!initialized.current){initialized.current=true;return;}
   if(persistData) persistData(data);
   else localStorage.setItem(key,JSON.stringify(data));
 },[data,persistData]);
 useEffect(()=>{document.documentElement.dataset.theme=data.dark?'dark':'light'},[data.dark]);
 const periodView:PeriodView=data.periodView??'calendar';
 const payday=Math.min(31,Math.max(1,Math.floor(data.payday??29)));
 const activePeriod=useMemo(()=>getDatePeriod(month,periodView,payday),[month,periodView,payday]);
 // A purchase paid early stays in the salary cycle it was budgeted for.
 // The calendar view instead places it on its actual payment date.
 const accountingDate=(t:Transaction)=>periodView==='payroll'&&t.type==='expense'
   ?t.date:(isPaid(t)?actualDate(t):t.date);
 const rows=data.transactions.filter(t=>containsDate(accountingDate(t),activePeriod));
 const paidRows=rows.filter(t=>isPaid(t));
 const income=data.salary+paidRows.filter(t=>t.type==='income').reduce((s,t)=>s+t.amount,0);
 const spent=paidRows.filter(t=>t.type==='expense').reduce((s,t)=>s+t.amount,0);
 const pending=rows.filter(t=>t.type==='expense'&&isPending(t)).reduce((s,t)=>s+t.amount,0);
 const outstandingCount=rows.filter(t=>t.type==='expense'&&isPending(t)).length;
 const pendingAll=data.transactions.filter(t=>t.type==='expense'&&isPending(t)).sort((a,b)=>a.date.localeCompare(b.date));
 const pendingOverdue=pendingAll.filter(t=>t.dueDateConfirmed===true&&t.date<today());
 const pendingUpcoming=pendingAll.filter(t=>t.dueDateConfirmed===true&&daysToDue(t.date,today())>=0&&daysToDue(t.date,today())<=7);
 const balance=income-spent;
 const balanceAfterBills=balance-pending;
 const forecastMonth=(data.plannedIncomes??[]).filter(p=>containsDate(p.date,activePeriod)).sort((a,b)=>a.date.localeCompare(b.date));
 const receivedForecast=(p:PlannedIncome)=>Boolean(p.actualTransactionId&&data.transactions.some(t=>t.id===p.actualTransactionId));
 const pendingForecast=forecastMonth.filter(p=>!receivedForecast(p));
 const pendingForecastSum=pendingForecast.reduce((sum,p)=>sum+p.amount,0);
 const grouped=data.categories.map(c=>({...c,spent:paidRows.filter(t=>t.type==='expense'&&t.category===c.id).reduce((a,t)=>a+t.amount,0)}));
 const groupedSpent=grouped.filter(g=>g.spent>0);
 const byDate=daysInPeriod(activePeriod).map(date=>({
   day:date.slice(5),value:paidRows.filter(t=>t.type==='expense'&&accountingDate(t)===date).reduce((s,t)=>s+t.amount,0)
 }));
 const weekly=Array.from({length:Math.ceil(byDate.length/7)},(_,i)=>({
   day:'S'+(i+1),value:byDate.slice(i*7,i*7+7).reduce((s,r)=>s+r.value,0)
 }));
 const yearly=Array.from({length:12},(_,i)=>{
   const mo=moveMonth(month,i-11);
   const range=getDatePeriod(mo,periodView,payday);
   return {day:mo.slice(2),value:data.transactions.filter(t=>t.type==='expense'&&isPaid(t)&&containsDate(accountingDate(t),range)).reduce((s,t)=>s+t.amount,0)};
 });
 const [period,setPeriod]=useState<'daily'|'weekly'|'monthly'>('daily');
 const chartData=period==='daily'?byDate:period==='weekly'?weekly:yearly;
 const txFiltered=rows.filter(t=>(filter==='all'||t.type===filter)&&(t.title+' '+t.note).toLowerCase().includes(query.toLowerCase())).sort((a,b)=>accountingDate(b).localeCompare(accountingDate(a)));
 const categoryName=(c:string)=>data.categories.find(x=>x.id===c)?.name||'Otros';
 const startTx=(t?:Transaction)=>{
  setEdit(t?.id||null);setKind(t?.type||'expense');setTitle(t?.title||'');setAmount(t?String(t.amount):'');
  setDate(t?.date|| (month===monthNow()?today():month+'-01'));
  setCategory(t?.category||data.categories[0]?.id||'otros');setNote(t?.note||'');
  setTxStatus(t?(isPending(t)?'pending':'paid'):'pending');
  setTxInstallmentNumber(String(t?.installmentNumber||1));setTxInstallmentsTotal(t?.installmentsTotal?String(t.installmentsTotal):'');
  setDueDateConfirmed(t?.dueDateConfirmed===true);
  setModal(true);
 };
 const saveTx=(e:FormEvent)=>{
  e.preventDefault();if(!title.trim()||n(amount)<=0)return;
  const previous=data.transactions.find(t=>t.id===edit);
  const status:PaymentStatus=kind==='income'?'paid':txStatus;
  const total=txInstallmentsTotal?n(txInstallmentsTotal):0;
  const current=total?Math.max(1,n(txInstallmentNumber)):0;
  if(total>120||current>total){alert('El número de cuota debe estar entre 1 y el total (máximo 120).');return;}
  const t:Transaction={
    id:edit||id(),title:title.trim(),amount:n(amount),date,type:kind,category,note,status,dueDateConfirmed:kind==='expense'&&dueDateConfirmed,
    ...(status==='paid'?{paidAt:previous?.paidAt||today()}:{ }),
    ...(previous?.recurringId?{recurringId:previous.recurringId}:{}),
    ...(total?{installmentNumber:current,installmentsTotal:total}:{}),
  };
  setData(d=>({...d,transactions:[...d.transactions.filter(x=>x.id!==edit),t]}));setModal(false);
 };
 const markPaid=(txid:string)=>{
  const found=data.transactions.find(t=>t.id===txid);
  if(!found||isPaid(found))return;
  if(!confirm('¿Confirmas que YA PAGASTE '+money(found.amount)+' por '+found.title+'?'))return;
  setData(d=>({...d,transactions:d.transactions.map(t=>t.id===txid?{...t,status:'paid',paidAt:today()}:t)}));
 };
 const markPending=(txid:string)=>{
  if(!confirm('¿Volver a dejar este movimiento como pendiente?'))return;
  setData(d=>({...d,transactions:d.transactions.map(t=>t.id===txid?{...t,status:'pending',paidAt:undefined}:t)}));
 };
 const removeTx=(txid:string)=>{if(confirm('¿Eliminar este movimiento?'))setData(d=>({...d,transactions:d.transactions.filter(t=>t.id!==txid)}))};
 const startFixed=(f?:Fixed)=>{setFixedEdit(f?.id||null);setFixedName(f?.name||'');setFixedAmount(f?String(f.amount):'');setFixedDay(f?.day||1);setFixedCategory(f?.category||data.categories[0]?.id||'otros');setFixedOpen(true)};
 const saveFixed=(e:FormEvent)=>{e.preventDefault();if(!fixedName.trim()||n(fixedAmount)<=0)return;const old=data.fixed.find(f=>f.id===fixedEdit);const f:Fixed={id:fixedEdit||id(),name:fixedName.trim(),amount:n(fixedAmount),day:Math.min(31,Math.max(1,Math.round(fixedDay))),category:fixedCategory,active:old?.active??true,start:old?.start||month};setData(d=>({...d,fixed:[...d.fixed.filter(x=>x.id!==fixedEdit),f]}));setFixedOpen(false)};
 const markFixed=(f:Fixed)=>{
  if(data.transactions.some(t=>t.recurringId===f.id&&t.date.startsWith(month)))return;
  const max=new Date(+month.slice(0,4),+month.slice(5),0).getDate();
  setData(d=>({...d,transactions:[...d.transactions,{
    id:id(),date:month+'-'+String(Math.min(f.day,max)).padStart(2,'0'),
    type:'expense',category:f.category,amount:f.amount,title:f.name,note:'Gasto fijo',
    recurringId:f.id,status:'pending',dueDateConfirmed:false
  }]}));
};
 const startForecast=(p?:PlannedIncome)=>{
   setForecastEdit(p?.id??null);
   setForecastTitle(p?.title??'');
   setForecastAmount(p?String(p.amount):'');
   setForecastDate(p?.date??(month===monthNow()?today():month+'-20'));
   setForecastNote(p?.note??'');
   setForecastOpen(true);
 };
 const saveForecast=(event:FormEvent)=>{
   event.preventDefault();
   if(!forecastTitle.trim()||n(forecastAmount)<1||!/^\\d{4}-\\d{2}-\\d{2}$/.test(forecastDate))return;
   const current=(data.plannedIncomes??[]).find(x=>x.id===forecastEdit);
   const planned:PlannedIncome={id:forecastEdit??id(),title:forecastTitle.trim(),amount:n(forecastAmount),date:forecastDate,note:forecastNote,...(current?.actualTransactionId?{actualTransactionId:current.actualTransactionId}:{})};
   setData(d=>({...d,plannedIncomes:[...(d.plannedIncomes??[]).filter(x=>x.id!==forecastEdit),planned]}));
   setForecastOpen(false);
 };
 const removeForecast=(idToRemove:string)=>{
   if(!confirm('¿Eliminar esta previsión? Si ya fue recibida, el movimiento real se conservará.'))return;
   setData(d=>({...d,plannedIncomes:(d.plannedIncomes??[]).filter(x=>x.id!==idToRemove)}));
 };
 const confirmForecast=(p:PlannedIncome)=>{
   if(receivedForecast(p))return;
   const entered=prompt('¿Cuánto dinero recibiste realmente (COP)?',String(p.amount));
   if(entered===null)return;
   const receivedAmount=n(entered);
   if(receivedAmount<1){alert('Escribe un valor superior a cero.');return;}
   if(!confirm('¿Confirmar el ingreso de '+money(receivedAmount)+'? Se registrará como movimiento REAL con fecha de hoy, no antes.'))return;
   setData(d=>{
     const found=(d.plannedIncomes??[]).find(x=>x.id===p.id);
     if(!found|| (found.actualTransactionId&&d.transactions.some(t=>t.id===found.actualTransactionId)))return d;
     const actualId=id();
     const tx:Transaction={id:actualId,date:today(),paidAt:today(),status:'paid',type:'income',category:'otros',amount:receivedAmount,title:found.title,note:found.note||'Confirmación de ingreso previsto'};
     return {...d,transactions:[...d.transactions,tx],plannedIncomes:(d.plannedIncomes??[]).map(x=>x.id===p.id?{...x,actualTransactionId:actualId}:x)};
   });
 };
 const csv=()=>{const escape=(s:unknown)=>{const value=String(s??'');const v=/^[=+@\-]/.test(value)?"'"+value:value;return '"'+v.replaceAll('"','""')+'"'};const lines=[['Fecha prevista','Tipo','Descripción','Categoría','Monto COP','Nota','Estado','Fecha de pago','Cuota actual','Total cuotas'],...data.transactions.map(t=>[t.date,t.type==='expense'?'Gasto':'Ingreso',t.title,categoryName(t.category),t.amount,t.note,isPending(t)?'Pendiente':'Pagado',isPending(t)?'':actualDate(t),t.installmentNumber??'',t.installmentsTotal??''])];download('pulso-movimientos.csv','\uFEFF'+lines.map(r=>r.map(escape).join(',')).join('\r\n'),'text/csv;charset=utf-8')};
 const importJSON=async(file?:File)=>{if(!file)return;try{const x=JSON.parse(await file.text()) as Data;if(!Array.isArray(x.transactions)||!Array.isArray(x.categories)||!Array.isArray(x.fixed)||!confirm('¿Reemplazar tus datos actuales con este respaldo?'))return;setData(x);alert('Respaldo importado')}catch{alert('Archivo JSON inválido')}};
 return <div className="shell"><aside className="sidebar"><div className="brand"><div className="brand-icon"><Wallet size={24}/></div><div><strong>Pulso</strong><small>Finanzas personales</small></div></div><nav>{tabs.map(x=><button key={x.id} className={tab===x.id?'nav active':'nav'} onClick={()=>setTab(x.id)}><x.icon size={19}/>{x.label}</button>)}</nav><div className="sidebar-foot">Organiza tu dinero, a tu ritmo.<br/>COP · Colombia</div></aside>
 <main className="content"><header className="top"><div><span className="eyebrow">TU DINERO, BAJO CONTROL</span><h1>{tabs.find(t=>t.id===tab)?.label}</h1></div><div className="top-actions"><button className="icon-button" aria-label="Cambiar tema" onClick={()=>setData(d=>({...d,dark:!d.dark}))}>{data.dark?<Sun size={19}/>:<Moon size={19}/>}</button><button className="primary" onClick={()=>startTx()}><Plus size={18}/> Nuevo movimiento</button></div></header>
 {account?<div className="account-bar">
   <div className="account-identity"><span className="account-dot">●</span><span><strong>Cuenta protegida</strong><small>{account.email}</small></span></div>
   <div className="account-actions">
    <span className={'sync-badge '+account.syncStatus} aria-live="polite">
      {account.syncStatus==='sincronizado'?'✓ Sincronizado':account.syncStatus==='guardando'?'↻ Guardando...':'⚠ Error de sincronización'}
    </span>
    {account.syncStatus==='error'&&<span className="sync-error" title={account.syncError}>{account.syncError}</span>}
    <button className="ghost small" onClick={()=>void account.onSyncNow()}>Sincronizar</button>
    <button className="ghost small" onClick={()=>void account.onLogout()}>Cerrar sesión</button>
   </div>
 </div>:<div className="local-alert" role="status"><strong>Modo local — sin inicio de sesión.</strong> Tus datos solo están en este navegador y no están protegidos por una cuenta. Para activar acceso privado y sincronización, configura Supabase según el README.</div>}
 <section className="cycle-selector" aria-label="Tipo de periodo">
  <div className="segmented">
   <button className={periodView==='payroll'?'selected':''} onClick={()=>{
     setData(d=>({...d,periodView:'payroll'}));
     setMonth(serviceMonthForDate(today(),payday));
   }}>Ciclo de nómina</button>
   <button className={periodView==='calendar'?'selected':''} onClick={()=>{
     setData(d=>({...d,periodView:'calendar'}));setMonth(monthNow());
   }}>Mes calendario</button>
  </div>
  <span className="muted">{periodView==='payroll'?'Tu salario del mes anterior financia este periodo.':'Gastos organizados por fecha del calendario.'}</span>
 </section>
 <section className="monthbar">
  <button aria-label="Periodo anterior" className="icon-button" onClick={()=>setMonth(moveMonth(month,-1))}><ChevronLeft/></button>
  <strong>{friendlyMonth(month)}</strong>
  <button aria-label="Periodo siguiente" className="icon-button" onClick={()=>setMonth(moveMonth(month,1))}><ChevronRight/></button>
  <button className="ghost" onClick={()=>setMonth(periodView==='payroll'?serviceMonthForDate(today(),payday):monthNow())}>{periodView==='payroll'?'Este ciclo':'Este mes'}</button>
 </section>
 <section className="cycle-detail" aria-live="polite">
  <div>
   <strong>{periodView==='payroll'?'Presupuesto del salario':'Vista mensual'}</strong>
   <span>{activePeriod.start} al {activePeriod.endInclusive}</span>
  </div>
  <div>
   <strong>{periodView==='payroll'?'Salario que financia el ciclo':'Salario estimado mensual'}</strong>
   <span>{periodView==='payroll'?paydayOfMonth(moveMonth(month,-1),payday):friendlyMonth(month)} · {money(data.salary)}</span>
  </div>
 </section>
 {periodView==='payroll'&&<p className="cycle-hint">Los pagos ya efectuados aparecen solo como <strong>pagados</strong>, aunque se hicieran antes del día 29; se asignan al ciclo por su fecha presupuestada. El salario es una estimación, no un ingreso confirmado.</p>}
 {tab==='dashboard'&&<><div className="stats">
  <Stat title="Ingresos estimados" value={income} desc="Salario estimado + ingresos recibidos"/>
  <Stat title="Gastos pagados" value={spent} desc="Solo pagos confirmados"/>
  <Stat title={periodView==='payroll'?'Pendiente del ciclo':'Pendiente del mes'} value={pending} desc={outstandingCount+' obligaciones sin pagar'}/>
  <Stat title="Saldo tras pendientes" value={balanceAfterBills} desc={'Antes de pagar: '+money(balance)}/>
 </div>
 {pendingOverdue.length>0&&<div className="overdue-alert"><strong>⚠ {pendingOverdue.length} obligaciones vencidas aún pendientes</strong><button className="ghost small" onClick={()=>setTab('bills')}>Ver vencimientos</button></div>}
 <div className="forecast-teaser">
  <div><span className="muted">Ingresos previstos pendientes en este periodo</span><strong>{money(pendingForecastSum)}</strong><small className="muted">No incluidos en el saldo · Saldo potencial tras pendientes: {money(balanceAfterBills+pendingForecastSum)}</small></div>
  <button className="ghost" onClick={()=>setTab('planned')}>Administrar previsiones</button>
 </div>
 <div className="columns"><div className="card"><div className="card-head"><h2>Tendencia de gastos</h2><button className="link" onClick={()=>setTab('analytics')}>Ver analítica</button></div><Chart data={byDate}/></div><div className="card"><h2>Distribución por categoría</h2><Donut data={groupedSpent}/></div></div><div className="card"><div className="card-head"><h2>Últimos movimientos</h2><button className="link" onClick={()=>setTab('transactions')}>Ver todos</button></div><Transactions rows={txFiltered.slice(0,6)} categoryName={categoryName} startTx={startTx} removeTx={removeTx} markPaid={markPaid} markPending={markPending}/></div></>}
 {tab==='planned'&&<div className="card">
  <div className="card-head wrap"><div><h2>Ingresos previstos para {friendlyMonth(month)}</h2><p className="muted">Registra primas, bonificaciones y pagos que todavía no has recibido.</p></div>
   <button className="primary" onClick={()=>startForecast()}><Plus size={16}/> Añadir previsión</button>
  </div>
  <div className="forecast-summary">
   <div><span className="muted">Pendiente por recibir</span><strong>{money(pendingForecastSum)}</strong></div>
   <div><span className="muted">Saldo tras gastos pendientes</span><strong>{money(balanceAfterBills)}</strong></div>
   <div><span className="muted">Saldo si se recibe todo</span><strong>{money(balanceAfterBills+pendingForecastSum)}</strong></div>
  </div>
  <p className="forecast-note">Los ingresos pendientes <strong>no se suman a tu saldo</strong> ni a tus ingresos registrados. Solo se incorporan cuando confirmas que recibiste el dinero.</p>
  {forecastMonth.length===0?<p className="empty">Aún no tienes ingresos previstos en este mes.</p>:
   <div className="list">{forecastMonth.map(p=>{const received=receivedForecast(p);return <div className="transaction" key={p.id}>
     <div className="avatar"><CalendarClock size={19}/></div>
     <div className="transaction-info"><strong>{p.title}</strong><small>{p.date} · {received?'Recibido y registrado':'Pendiente'}{p.note?' · '+p.note:''}</small></div>
     <strong>{money(p.amount)}</strong>
     <div className="row-buttons">
       {received?<span className="forecast-received"><CheckCircle2 size={15}/> Recibido</span>:<button className="ghost small" onClick={()=>confirmForecast(p)}>Confirmar recibido</button>}
       <button className="icon-button" aria-label={'Editar '+p.title} onClick={()=>startForecast(p)}><Pencil size={15}/></button>
       <button className="icon-button" aria-label={'Eliminar '+p.title} onClick={()=>removeForecast(p.id)}><Trash2 size={15}/></button>
     </div>
   </div>})}</div>}
 </div>}
 {tab==='bills'&&<div className="card">
 <div className="card-head wrap"><div><h2>Vencimientos y cuotas</h2><p className="muted">Todos los gastos pendientes, incluso de otros meses. Nada se marca pagado automáticamente.</p></div>
   <button className="primary" onClick={()=>startTx()}><Plus size={16}/> Programar gasto</button></div>
 <div className="bill-stats">
  <div><span className="muted">Pendiente total registrado</span><strong>{money(pendingAll.reduce((s,t)=>s+t.amount,0))}</strong></div>
  <div><span className="muted">Vencidos</span><strong>{pendingOverdue.length}</strong></div>
  <div><span className="muted">Próximos 7 días</span><strong>{pendingUpcoming.length}</strong></div>
 </div>
 {pendingAll.length===0?<p className="empty">No tienes pagos pendientes. Cuando programes gastos aparecerán aquí.</p>:
 <Transactions rows={pendingAll} categoryName={categoryName} startTx={startTx} removeTx={removeTx} markPaid={markPaid} markPending={markPending}/>}
 <p className="muted">La fecha indica el vencimiento o fecha prevista. El número de cuota es informativo; registrar un pago no crea cuotas nuevas automáticamente.</p>
 </div>}
 {tab==='transactions'&&<div className="card"><div className="card-head wrap"><h2>Movimientos del {periodView==='payroll'?'ciclo':'mes'}</h2><div className="filters"><input placeholder="Buscar movimientos..." aria-label="Buscar" value={query} onChange={e=>setQuery(e.target.value)}/><select value={filter} aria-label="Filtrar tipo" onChange={e=>setFilter(e.target.value as 'all'|Kind)}><option value="all">Todos</option><option value="expense">Gastos</option><option value="income">Ingresos</option></select><button className="ghost" onClick={csv}><Download size={16}/> CSV</button></div></div><Transactions rows={txFiltered} categoryName={categoryName} startTx={startTx} removeTx={removeTx} markPaid={markPaid} markPending={markPending}/></div>}
 {tab==='analytics'&&<><div className="stats"><Stat title="Ingresos estimados" value={income} desc="Salario + ingresos recibidos"/><Stat title="Gastos pagados" value={spent} desc="Solo confirmados"/><Stat title="Pendiente" value={pending} desc="Todavía no descontado"/><Stat title="Balance proyectado" value={balanceAfterBills} desc="Después de obligaciones"/></div><div className="columns"><div className="card"><div className="card-head wrap"><h2>Evolución de tus gastos</h2><div className="segmented">{([['daily','Días'],['weekly','Semanas'],['monthly','Meses']] as const).map(([p,label])=><button key={p} className={period===p?'selected':''} onClick={()=>setPeriod(p)}>{label}</button>)}</div></div><Chart data={chartData}/></div><div className="card"><h2>Por categoría</h2><Donut data={groupedSpent}/></div></div><div className="card"><h2>Detalle de categorías</h2>{grouped.map(g=><div className="budget-row" key={g.id}><div className="budget-top"><strong><i className="dot" style={{background:g.color}}/>{g.name}</strong><span>{money(g.spent)}</span></div><div className="track"><div style={{width:spent?Math.min(100,g.spent/spent*100)+'%':'0%',background:g.color}}/></div></div>)}</div></>}
 {tab==='budgets'&&<div className="card"><div className="card-head"><h2>Presupuestos personalizados</h2><span className="muted">Edita el límite mensual de cada categoría</span></div>{grouped.map(g=><div className="budget-row" key={g.id}><div className="budget-top"><strong><i className="dot" style={{background:g.color}}/>{g.name}</strong><span>{money(g.spent)} / {money(g.budget)}</span></div><div className="budget-bottom"><div className="track"><div style={{width:g.budget?Math.min(100,g.spent/g.budget*100)+'%':'0%',background:g.budget>0&&g.spent>g.budget?'#e76b82':g.color}}/></div><label>Límite COP <input type="number" min="0" value={g.budget} onChange={e=>setData(d=>({...d,categories:d.categories.map(c=>c.id===g.id?{...c,budget:n(e.target.value)}:c)}))}/></label></div>{g.budget>0&&g.spent>g.budget&&<small className="danger">Presupuesto superado en {money(g.spent-g.budget)}</small>}</div>)}<button className="ghost" onClick={()=>{const name=prompt('Nombre de la nueva categoría');if(name?.trim())setData(d=>({...d,categories:[...d.categories,{id:id(),name:name.trim().slice(0,40),color:'#8b82f6',budget:0}]}))}}><Plus size={16}/> Nueva categoría</button></div>}
 {tab==='fixed'&&<div className="card"><div className="card-head"><div><h2>Gastos fijos mensuales</h2><p className="muted">Registra pagos sin duplicarlos</p></div><button className="primary" onClick={()=>startFixed()}><Plus size={16}/> Crear gasto fijo</button></div>{data.fixed.length===0?<p className="empty">Aún no tienes gastos recurrentes. Agrega arriendo, servicios, gimnasio u otros.</p>:<div className="list">{data.fixed.map(f=>{const linked=data.transactions.find(t=>t.recurringId===f.id&&t.date.startsWith(month));
 const paid=Boolean(linked&&isPaid(linked));
 const planned=Boolean(linked&&isPending(linked));
 return <div className="transaction" key={f.id}><div className="avatar">🔁</div><div className="transaction-info"><strong>{f.name}</strong><small>{categoryName(f.category)} · Día {f.day} · {f.active?'Activo':'Pausado'}</small></div><strong>{money(f.amount)}</strong><div className="row-buttons"><button className="ghost small" disabled={!f.active||Boolean(linked)||f.start>month} onClick={()=>markFixed(f)}>{paid?'Pagado':planned?'Programado':'Programar pendiente'}</button><button className="icon-button" title="Editar" onClick={()=>startFixed(f)}><Pencil size={15}/></button><button className="icon-button" title="Pausar o activar" onClick={()=>setData(d=>({...d,fixed:d.fixed.map(x=>x.id===f.id?{...x,active:!x.active}:x)}))}>{f.active?'⏸':'▶'}</button><button className="icon-button" title="Eliminar" onClick={()=>{if(confirm('¿Eliminar el gasto fijo?'))setData(d=>({...d,fixed:d.fixed.filter(x=>x.id!==f.id)}))}}><Trash2 size={15}/></button></div></div>})}</div>}</div>}
 {tab==='settings'&&<div className="columns settings-grid"><div className="card"><h2>Ingresos y ahorro</h2><label className="field">Salario mensual (COP)<input type="number" min="0" value={data.salary} onChange={e=>setData(d=>({...d,salary:n(e.target.value)}))}/></label><label className="field">Día habitual en que recibes el salario
  <input type="number" min="1" max="31" value={data.payday??29} onChange={e=>{
   const day=Math.min(31,Math.max(1,n(e.target.value)||1));
   setData(d=>({...d,payday:day}));
   if(periodView==='payroll')setMonth(serviceMonthForDate(today(),day));
  }}/>
 </label>
 <p className="muted">Ejemplo: con pago el 29, el salario del 29 de noviembre financia del 29 de noviembre al 28 de diciembre. Si un mes tiene menos días, se usa su último día.</p>
 <label className="field">Vista inicial del presupuesto
  <select value={periodView} onChange={e=>{
   const next=e.target.value as PeriodView;
   setData(d=>({...d,periodView:next}));
   setMonth(next==='payroll'?serviceMonthForDate(today(),payday):monthNow());
  }}>
   <option value="payroll">Ciclo de nómina</option><option value="calendar">Mes calendario</option>
  </select>
 </label>
 <label className="field">Meta de ahorro mensual (COP)<input type="number" min="0" value={data.goal} onChange={e=>setData(d=>({...d,goal:n(e.target.value)}))}/></label><p className="muted">Tu salario se muestra como ingreso estimado de un periodo, no como pago confirmado. En ciclo de nómina, el salario del mes anterior financia el mes siguiente.</p></div><div className="card"><h2>Respaldo y privacidad</h2><p className="muted">{account?'Tus datos se sincronizan con tu cuenta de Supabase cuando se guardan los cambios. Conserva respaldos periódicos.':'Tus datos solo se guardan en este navegador; exporta respaldos regularmente.'}</p><div className="stack"><button className="ghost" onClick={()=>download('pulso-respaldo.json',JSON.stringify(data,null,2),'application/json')}><Download size={17}/> Exportar JSON</button><button className="ghost" onClick={csv}><Download size={17}/> Exportar CSV</button><label className="ghost upload"><Upload size={17}/> Importar JSON<input type="file" accept=".json,application/json" onChange={e=>{void importJSON(e.target.files?.[0]);e.target.value=''}}/></label></div></div><div className="card"><h2><Bell size={18}/> Recordatorios de pagos</h2>
  <p className="muted">Puedes recibir avisos por correo de pagos pendientes próximos a vencer y vencidos. Requiere configurar el servicio de envío en Supabase; activar esta opción no garantiza correos hasta completar esa integración.</p>
  <label className="toggle"><input type="checkbox" checked={data.reminderSettings?.emailEnabled??false} onChange={e=>setData(d=>({...d,reminderSettings:{daysBefore:d.reminderSettings?.daysBefore??3,emailEnabled:e.target.checked}}))}/> Quiero recibir avisos en el correo de mi cuenta</label>
  <label className="field">Avisar con cuántos días de anticipación
    <select value={data.reminderSettings?.daysBefore??3} onChange={e=>setData(d=>({...d,reminderSettings:{emailEnabled:d.reminderSettings?.emailEnabled??false,daysBefore:Number(e.target.value)}}))}>
      <option value="1">1 día</option><option value="2">2 días</option><option value="3">3 días</option><option value="5">5 días</option><option value="7">7 días</option>
    </select>
  </label>
  <p className="muted">Correo destinatario: {account?.email??'disponible después de iniciar sesión'}. Los avisos solo consideran obligaciones pendientes cuya fecha límite hayas confirmado.</p>
 </div><div className="card"><h2>Personalización</h2><label className="toggle"><input type="checkbox" checked={data.dark} onChange={e=>setData(d=>({...d,dark:e.target.checked}))}/> Modo oscuro</label><p className="muted">Moneda: peso colombiano (COP).</p></div></div>}
 </main><div className="mobile-nav">{tabs.map(t=><button aria-label={t.label} className={tab===t.id?'active':''} key={t.id} onClick={()=>setTab(t.id)}><t.icon size={19}/><span>{t.label}</span></button>)}</div>
 {modal&&<div className="overlay" onMouseDown={e=>{if(e.target===e.currentTarget)setModal(false)}}><div className="dialog"><div className="card-head"><h2>{edit?'Editar movimiento':'Nuevo movimiento'}</h2><button className="icon-button" onClick={()=>setModal(false)}>✕</button></div><form onSubmit={saveTx} className="form"><div className="segmented"><button type="button" className={kind==='expense'?'selected':''} onClick={()=>setKind('expense')}>Gasto</button><button type="button" className={kind==='income'?'selected':''} onClick={()=>setKind('income')}>Ingreso extra</button></div><label>Descripción<input required maxLength={120} value={title} onChange={e=>setTitle(e.target.value)} placeholder="Ej. Mercado, almuerzo..."/></label><label>Valor COP<input required type="number" min="1" value={amount} onChange={e=>setAmount(e.target.value)}/></label><label>{kind==='expense'?'Fecha de vencimiento / prevista':'Fecha del ingreso'}<input required type="date" value={date} onChange={e=>setDate(e.target.value)}/></label>
 {kind==='expense'&&<><label>Estado del gasto<select value={txStatus} onChange={e=>setTxStatus(e.target.value as PaymentStatus)}><option value="pending">Pendiente de pago</option><option value="paid">Ya pagado</option></select></label>
  <div className="bill-installments">
   <label>Total de cuotas (si aplica)<input type="number" min="1" max="120" placeholder="Ej. 6" value={txInstallmentsTotal} onChange={e=>setTxInstallmentsTotal(e.target.value)}/></label>
   {txInstallmentsTotal&&<label>Cuota actual<input type="number" min="1" max={Number(txInstallmentsTotal)||120} value={txInstallmentNumber} onChange={e=>setTxInstallmentNumber(e.target.value)}/></label>}
  </div>
  <label className="toggle"><input type="checkbox" checked={dueDateConfirmed} onChange={e=>setDueDateConfirmed(e.target.checked)}/> Esta es una fecha límite REAL confirmada (habilitar avisos)</label>
  <p className="muted">Si la fecha solo es aproximada, deja la casilla desactivada; de lo contrario podrías recibir avisos equivocados. Para tarjetas con pagos mínimos no asumas cuotas fijas.</p>
 </>}<label>Categoría<select value={category} onChange={e=>setCategory(e.target.value)}>{data.categories.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label><label>Nota (opcional)<input maxLength={500} value={note} onChange={e=>setNote(e.target.value)}/></label><div className="form-actions"><button className="ghost" type="button" onClick={()=>setModal(false)}>Cancelar</button><button className="primary" type="submit">Guardar movimiento</button></div></form></div></div>}
 {forecastOpen&&<div className="overlay" onMouseDown={e=>{if(e.target===e.currentTarget)setForecastOpen(false)}}>
  <div className="dialog"><div className="card-head"><h2>{forecastEdit?'Editar ingreso previsto':'Nuevo ingreso previsto'}</h2><button className="icon-button" onClick={()=>setForecastOpen(false)}>✕</button></div>
   <form className="form" onSubmit={saveForecast}>
    <label>Concepto<input required maxLength={120} value={forecastTitle} onChange={e=>setForecastTitle(e.target.value)} placeholder="Ej. Prima de diciembre"/></label>
    <label>Valor esperado o mínimo (COP)<input required type="number" min="1" value={forecastAmount} onChange={e=>setForecastAmount(e.target.value)}/></label>
    <label>Fecha estimada<input required type="date" value={forecastDate} onChange={e=>setForecastDate(e.target.value)}/></label>
    <label>Nota (opcional)<input maxLength={250} value={forecastNote} onChange={e=>setForecastNote(e.target.value)}/></label>
    <p className="muted">Este dinero todavía no cuenta como ingreso recibido. Podrás registrar el importe real cuando lo recibas.</p>
    <div className="form-actions"><button className="ghost" type="button" onClick={()=>setForecastOpen(false)}>Cancelar</button><button className="primary" type="submit">Guardar previsión</button></div>
   </form>
  </div>
 </div>}
 {fixedOpen&&<div className="overlay" onMouseDown={e=>{if(e.target===e.currentTarget)setFixedOpen(false)}}><div className="dialog"><div className="card-head"><h2>{fixedEdit?'Editar gasto fijo':'Nuevo gasto fijo'}</h2><button className="icon-button" onClick={()=>setFixedOpen(false)}>✕</button></div><form className="form" onSubmit={saveFixed}><label>Descripción<input required value={fixedName} maxLength={120} onChange={e=>setFixedName(e.target.value)}/></label><label>Monto COP<input type="number" required min="1" value={fixedAmount} onChange={e=>setFixedAmount(e.target.value)}/></label><label>Día del mes<input type="number" min="1" max="31" value={fixedDay} onChange={e=>setFixedDay(Number(e.target.value))}/></label><label>Categoría<select value={fixedCategory} onChange={e=>setFixedCategory(e.target.value)}>{data.categories.map(c=><option value={c.id} key={c.id}>{c.name}</option>)}</select></label><div className="form-actions"><button type="button" className="ghost" onClick={()=>setFixedOpen(false)}>Cancelar</button><button type="submit" className="primary">Guardar</button></div></form></div></div>}
 </div>
}
function Chart({data}:{data:{day:string;value:number}[]}){return <div className="chart">{data.every(x=>!x.value)?<p className="empty">Registra tus primeros gastos para ver la tendencia.</p>:<ResponsiveContainer width="100%" height="100%"><AreaChart data={data} margin={{top:12,right:12,left:0,bottom:0}}><defs><linearGradient id="gradient" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#8477f1" stopOpacity={.32}/><stop offset="100%" stopColor="#8477f1" stopOpacity={0}/></linearGradient></defs><CartesianGrid strokeDasharray="3 5" vertical={false} stroke="#b6bdcc" opacity={.3}/><XAxis dataKey="day" tickLine={false} axisLine={false} tick={{fontSize:11,fill:'#8f99ac'}} interval="preserveStartEnd"/><YAxis width={45} tickLine={false} axisLine={false} tick={{fontSize:10,fill:'#8f99ac'}} tickFormatter={v=>v>=1000000?(v/1000000).toFixed(1)+'M':v>=1000?Math.round(v/1000)+'k':String(v)}/><Tooltip formatter={v=>money(Number(v))}/><Area dataKey="value" stroke="#8477f1" strokeWidth={3} fill="url(#gradient)" type="monotone"/></AreaChart></ResponsiveContainer>}</div>}
function Donut({data}:{data:{id:string;name:string;color:string;spent:number}[]}){return data.length===0?<p className="empty">Aquí verás tus gastos por categoría.</p>:<><div className="donut"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={data} dataKey="spent" nameKey="name" innerRadius={65} outerRadius={88} stroke="none" paddingAngle={2}>{data.map(d=><Cell fill={d.color} key={d.id}/>)}</Pie><Tooltip formatter={v=>money(Number(v))}/></PieChart></ResponsiveContainer></div><div className="legend">{data.map(d=><div key={d.id}><span><i className="dot" style={{background:d.color}}/>{d.name}</span><strong>{money(d.spent)}</strong></div>)}</div></>}
function Transactions({rows,categoryName,startTx,removeTx,markPaid,markPending}:{
 rows:Transaction[];categoryName:(x:string)=>string;startTx:(x:Transaction)=>void;
 removeTx:(x:string)=>void;markPaid:(x:string)=>void;markPending:(x:string)=>void;
}) {
 if(rows.length===0)return <p className="empty">Todavía no hay movimientos para mostrar.</p>;
 const current=today();
 return <div className="list">{rows.map(t=>{
  const pending=t.type==='expense'&&isPending(t);
  const overdue=pending&&t.dueDateConfirmed===true&&t.date<current;
  return <div className="transaction" key={t.id}>
    <div className="avatar">{t.type==='income'?'↗':pending?'🕒':'↙'}</div>
    <div className="transaction-info">
      <strong>{t.title}</strong>
      <small>{t.date} · {t.type==='income'?'Ingreso':categoryName(t.category)}
        {t.recurringId?' · Fijo':''}
        {t.installmentsTotal?' · Cuota '+(t.installmentNumber??1)+'/'+t.installmentsTotal:''}
      </small>
      <small className={overdue?'due-overdue':'muted'}>
        {pending?(t.dueDateConfirmed===true?dueDescription(t.date,current):'Fecha estimada · confirma vencimiento'):'Pagado'+(t.paidAt?' el '+t.paidAt:'')}
      </small>
    </div>
    <div className="bill-amount"><strong className={t.type==='income'?'positive':pending?'':'negative'}>{t.type==='income'?'+':pending?'':'−'}{money(t.amount)}</strong>
      {t.type==='expense'&&<span className={'bill-status '+(overdue?'overdue':pending?'pending':'paid')}>{overdue?'Vencido':pending?'Pendiente':'Pagado'}</span>}
    </div>
    <div className="row-buttons">
      {pending&&<button className="ghost small" onClick={()=>markPaid(t.id)}><CheckCircle2 size={15}/> Marcar pagado</button>}
      {t.type==='expense'&&!pending&&<button className="ghost small" title="Corregir pago registrado por error" onClick={()=>markPending(t.id)}>Deshacer pago</button>}
      <button className="icon-button" title="Editar" onClick={()=>startTx(t)}><Pencil size={16}/></button>
      <button className="icon-button" title="Eliminar" onClick={()=>removeTx(t.id)}><Trash2 size={16}/></button>
    </div>
   </div>
 })}</div>;
}
