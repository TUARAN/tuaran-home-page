import test from 'node:test'
import assert from 'node:assert/strict'
import { historySeats, seatPosition, rankingWindow } from '../../lib/interaction/roundtable/history.js'
const day = (date, top, subject = 'tarsixseveneig1') => ({ date, subject, top })
test('history merges handles, isolates accounts and dates, and replaces duplicate days', () => {
 const days = [day('2026-12-01', [{handle:'Alice',count:2}]), day('2026-12-01', [{handle:'Alice',count:3}]), day('2026-12-02', [{handle:'alice',count:4}, {handle:'Bob',count:5}]), day('2026-12-02', [{handle:'Other',count:100}], 'TuaranX')]
 assert.deepEqual(historySeats(days,'tarsixseveneig1').map(p=>[p.handle,p.count,p.days]), [['Alice',7,2],['Bob',5,1]])
 assert.equal(historySeats(days,'tarsixseveneig1','2026-12-01')[0].count,3)
 assert.equal(historySeats(days,'tarsixseveneig1','2026-11-01').length,0)
})
test('only real positive interactions occupy up to 10 distinct seats', () => {
 const rows = Array.from({length:120},(_,i)=>({handle:`person${i}`,count:i+1}))
 rows.push({handle:'tarsixseveneig1',count:999},{handle:'empty',count:0})
 const people = historySeats([day('2026-12-01',rows)],'tarsixseveneig1')
 assert.equal(people.length,10)
 assert.equal(people[0].handle,'person119')
 assert.equal(new Set(people.map((_,i)=>JSON.stringify(seatPosition(i,people.length)))).size,10)
 for(let i=0;i<10;i++)for(const value of Object.values(seatPosition(i,100)))assert.ok(parseFloat(value)>=4 && parseFloat(value)<=96)
})

test('calendar windows use Monday weeks, natural months and reject invalid dates', () => {
 assert.deepEqual(rankingWindow('2027-01-01','week'), {start:'2026-12-28',end:'2027-01-03'})
 assert.deepEqual(rankingWindow('2028-02-10','month'), {start:'2028-02-01',end:'2028-02-29'})
 assert.equal(rankingWindow('2026-02-30'),null)
 const days = [day('2026-12-01',[{handle:'Alice',count:4}]),day('2026-12-07',[{handle:'Bob',count:7}])]
 assert.equal(historySeats(days,'tarsixseveneig1','2026-12-01','week').length,1)
 assert.equal(historySeats(days,'tarsixseveneig1','2026-12-01','month').length,2)
})
