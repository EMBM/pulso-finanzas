/**
 * A payroll period belongs to the month financed by the PREVIOUS month's salary.
 * E.g. December 2026 = 2026-11-29 through 2026-12-28 inclusive.
 * The clamping rule handles February or any short month.
 */
export type PeriodView = 'calendar' | 'payroll';
export type DatePeriod = {start:string;endExclusive:string;endInclusive:string;salaryDate:string};
const two = (value:number) => String(value).padStart(2,'0');
export function shiftMonth(month:string,delta:number):string {
 const [y,m]=month.split('-').map(Number);
 const d=new Date(Date.UTC(y,m-1+delta,1));
 return d.getUTCFullYear()+'-'+two(d.getUTCMonth()+1);
}
export function paydayOfMonth(month:string,day:number):string {
 const [year,mo]=month.split('-').map(Number);
 const last=new Date(Date.UTC(year,mo,0)).getUTCDate();
 return month+'-'+two(Math.min(last,Math.max(1,Math.floor(day)||1)));
}
function previousDay(date:string):string {
 const [y,m,d]=date.split('-').map(Number);
 const prev=new Date(Date.UTC(y,m-1,d-1));
 return prev.getUTCFullYear()+'-'+two(prev.getUTCMonth()+1)+'-'+two(prev.getUTCDate());
}
export function getDatePeriod(month:string,mode:PeriodView,payday:number):DatePeriod {
 const start=mode==='payroll'?paydayOfMonth(shiftMonth(month,-1),payday):month+'-01';
 const endExclusive=mode==='payroll'?paydayOfMonth(month,payday):shiftMonth(month,1)+'-01';
 return {start,endExclusive,endInclusive:previousDay(endExclusive),
  salaryDate:paydayOfMonth(shiftMonth(month,-1),payday)};
}
export const containsDate=(date:string,period:DatePeriod):boolean =>
 date>=period.start && date<period.endExclusive;
export function serviceMonthForDate(date:string,payday:number):string {
 const thisMonth=date.slice(0,7);
 return date>=paydayOfMonth(thisMonth,payday)?shiftMonth(thisMonth,1):thisMonth;
}
export function daysInPeriod(period:DatePeriod):string[] {
 const parse=(date:string)=>{
  const [y,m,d]=date.split('-').map(Number);
  return Date.UTC(y,m-1,d);
 };
 const days:string[]=[];
 for(let timestamp=parse(period.start);timestamp<parse(period.endExclusive);timestamp+=86400000){
   const date=new Date(timestamp);
   days.push(date.getUTCFullYear()+'-'+two(date.getUTCMonth()+1)+'-'+two(date.getUTCDate()));
 }
 return days;
}
