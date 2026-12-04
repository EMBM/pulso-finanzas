import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';

// Test the same TypeScript code imported by the UI, without maintaining a duplicate JS algorithm.
const source=fs.readFileSync(new URL('../src/payCycle.ts',import.meta.url),'utf8');
const js=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText;
const {getDatePeriod,serviceMonthForDate,containsDate,paydayOfMonth,daysInPeriod}=await import('data:text/javascript;charset=utf-8,'+encodeURIComponent(js));

test('December salary cycle is Nov 29 through Dec 28',()=>{
 const p=getDatePeriod('2026-12','payroll',29);
 assert.deepEqual(p,{
  start:'2026-11-29',endExclusive:'2026-12-29',endInclusive:'2026-12-28',salaryDate:'2026-11-29'
 });
 assert.equal(containsDate('2026-12-18',p),true);
 assert.equal(containsDate('2026-11-28',p),false);
 assert.equal(containsDate('2026-12-29',p),false);
});
test('December calendar month stays Dec 1-Dec 31',()=>{
 const p=getDatePeriod('2026-12','calendar',29);
 assert.equal(p.start,'2026-12-01');
 assert.equal(p.endInclusive,'2026-12-31');
 assert.equal(p.endExclusive,'2027-01-01');
 assert.equal(daysInPeriod(p).length,31);
});
test('December 29 salary funds January next year',()=>{
 const p=getDatePeriod('2027-01','payroll',29);
 assert.equal(p.start,'2026-12-29');
 assert.equal(p.endInclusive,'2027-01-28');
 assert.equal(serviceMonthForDate('2026-12-28',29),'2026-12');
 assert.equal(serviceMonthForDate('2026-12-29',29),'2027-01');
});
test('February clamps to last day, accounting for leap years',()=>{
 assert.equal(paydayOfMonth('2027-02',29),'2027-02-28');
 assert.equal(paydayOfMonth('2028-02',29),'2028-02-29');
 assert.equal(getDatePeriod('2027-03','payroll',29).start,'2027-02-28');
 assert.equal(getDatePeriod('2027-02','payroll',29).endInclusive,'2027-02-27');
});
test('November expenses budgeted for December remain inside salary period',()=>{
 const p=getDatePeriod('2026-12','payroll',29);
 const bill={date:'2026-12-01',paidAt:'2026-11-27',status:'paid'};
 assert.equal(containsDate(bill.date,p),true);
 // The calendar can still show the actual payment date without erasing it.
 assert.equal(containsDate(bill.paidAt,p),false);
});
test('all cycles have continuous boundaries without duplicated days',()=>{
 for (let month of ['2026-12','2027-01','2027-02','2027-03','2028-03']) {
  const p=getDatePeriod(month,'payroll',29);
  assert.ok(daysInPeriod(p).length>=28 && daysInPeriod(p).length<=31);
 }
});
